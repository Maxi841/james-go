import { NextResponse } from "next/server";
import { AuthError, requireAuth } from "@/lib/auth";
import { getAdminDb, newId } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  buildPhotoApiUrl,
  deleteStoredPhotos,
  processImageInMemory,
  uploadProcessedPhotoToStorage,
} from "@/lib/image-processing";
import { analyzeAdvertisementPhoto } from "@/lib/ai-vision";
import { checkImageDuplicates, settleVerifiedCapture } from "@/lib/game-engine";
import { resolveNearestAlbertaCity } from "@/lib/game-config";
import { fuzzCoordinate } from "@/lib/utils";

export async function GET() {
  try {
    const user = await requireAuth();
    const sb = getAdminDb();
    const { data: rows } = await sb
      .from("capture_submissions")
      .select("*, verification_results(*)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    const { data: cats } = await sb.from("advertisement_categories").select("slug, name, rarity");
    const catMap = new Map((cats || []).map((c) => [c.slug, c]));

    return NextResponse.json({
      captures: (rows || []).map((r: Record<string, unknown>) => {
        const vr = (Array.isArray(r.verification_results)
          ? r.verification_results[0]
          : r.verification_results) as Record<string, unknown> | null;
        const catSlug = String(vr?.advertisement_type || r.submitted_category_slug || "");
        const cat = catMap.get(catSlug);
        return {
          id: r.id,
          thumbnailUrl: buildPhotoApiUrl(r.thumbnail_path as string | null),
          city: r.city,
          verificationStatus: r.verification_status,
          duplicateClassification: r.duplicate_classification,
          provider: vr?.provider || "manual",
          confidence: vr?.confidence || 0,
          categorySlug: catSlug || null,
          categoryName: cat?.name || "Pending Classification",
          rarity: cat?.rarity || "common",
          encounterType: vr?.encounter_type || null,
          reason: vr?.reason || "",
          xpAwarded: r.xp_awarded,
          coinsAwarded: r.coins_awarded,
          createdAt: r.created_at,
          verifiedAt: r.verified_at,
        };
      }),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load captures." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const rl = checkRateLimit(`capture:${user.id}`, 15, 60 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please wait before submitting more captures." },
        { status: 429 }
      );
    }

    const formData = await request.formData();
    const photo = formData.get("photo");
    if (!(photo instanceof File)) {
      return NextResponse.json({ error: "Please attach or capture a photograph." }, { status: 400 });
    }

    const submittedCategorySlug = String(formData.get("categorySlug") || "").trim() || null;
    const firmIdRaw = String(formData.get("firmId") || "").trim() || null;
    const cityOverride = String(formData.get("city") || "").trim() || null;
    const notes = String(formData.get("notes") || "").trim().slice(0, 240);
    const idempotencyKey = String(formData.get("idempotencyKey") || newId()).slice(0, 80);
    const latRaw = formData.get("lat");
    const lngRaw = formData.get("lng");
    const locationShared = formData.get("locationShared") === "true";

    const sb = getAdminDb();

    // Idempotency guard
    const { data: existingIdem } = await sb
      .from("capture_submissions")
      .select("id")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (existingIdem) {
      return NextResponse.json(
        { error: "This capture submission was already processed.", captureId: existingIdem.id },
        { status: 409 }
      );
    }

    // Verify firm membership
    let firmId: string | null = null;
    if (firmIdRaw) {
      const { data: mem } = await sb
        .from("law_firm_memberships")
        .select("firm_id")
        .eq("firm_id", firmIdRaw)
        .eq("user_id", user.id)
        .maybeSingle();
      if (mem) firmId = firmIdRaw;
    } else {
      const { data: firstFirm } = await sb
        .from("law_firm_memberships")
        .select("firm_id")
        .eq("user_id", user.id)
        .order("joined_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      firmId = firstFirm?.firm_id ?? null;
    }

    // Fuzz optional coordinates
    let approxLat: number | null = null;
    let approxLng: number | null = null;
    if (locationShared && latRaw != null && lngRaw != null) {
      const parsedLat = Number(latRaw);
      const parsedLng = Number(lngRaw);
      if (
        !Number.isNaN(parsedLat) &&
        !Number.isNaN(parsedLng) &&
        Math.abs(parsedLat) <= 90 &&
        Math.abs(parsedLng) <= 180
      ) {
        approxLat = fuzzCoordinate(parsedLat);
        approxLng = fuzzCoordinate(parsedLng);
      }
    }

    const city = cityOverride || resolveNearestAlbertaCity(approxLat, approxLng);
    const captureId = newId();
    const rawBuffer = Buffer.from(await photo.arrayBuffer());

    // 1. Validate, strip EXIF, compute SHA-256 + dHash + sharpness quality in memory
    let processed;
    try {
      processed = await processImageInMemory(rawBuffer, user.id, captureId);
    } catch (imgErr) {
      return NextResponse.json(
        { error: imgErr instanceof Error ? imgErr.message : "Invalid image upload." },
        { status: 400 }
      );
    }

    // 2. Duplicate check BEFORE storing in Supabase Storage
    const dupCheck = await checkImageDuplicates(user.id, processed.sha256Hash, processed.perceptualHash);
    if (dupCheck.blocked) {
      return NextResponse.json({ error: dupCheck.reason, duplicateBlocked: true }, { status: 409 });
    }

    // 3. Quality gate + Vision pipeline
    const vision = await analyzeAdvertisementPhoto(processed.cleanedJpegBuffer, submittedCategorySlug, {
      quality: processed.quality,
    });

    // Upload to private Supabase Storage only when passing initial quality gate (or store for audit if verified/review)
    let storedPhotoPath = "";
    let storedThumbPath: string | null = null;
    if (vision.parsed.verificationStatus !== "rejected") {
      await uploadProcessedPhotoToStorage(processed);
      storedPhotoPath = processed.photoStoragePath;
      storedThumbPath = processed.thumbnailStoragePath;
    }

    // Persist submission + verification record
    const { error: subErr } = await sb.from("capture_submissions").insert({
      id: captureId,
      user_id: user.id,
      firm_id: firmId,
      idempotency_key: idempotencyKey,
      photo_path: storedPhotoPath,
      thumbnail_path: storedThumbPath,
      sha256_hash: processed.sha256Hash,
      perceptual_hash: processed.perceptualHash,
      submitted_category_slug: submittedCategorySlug,
      approx_lat: approxLat,
      approx_lng: approxLng,
      city,
      location_shared: locationShared,
      notes,
      verification_status:
        vision.parsed.verificationStatus === "verified" ? "pending" : vision.parsed.verificationStatus,
    });

    if (subErr) {
      await deleteStoredPhotos([storedPhotoPath, storedThumbPath]);
      throw new Error(subErr.message);
    }

    await sb.from("verification_results").insert({
      capture_id: captureId,
      provider: vision.provider,
      model_name: vision.modelName,
      is_james_advertisement: vision.parsed.isJamesAdvertisement,
      confidence: vision.parsed.confidence,
      advertisement_type: vision.parsed.advertisementType,
      encounter_type: vision.parsed.encounterType,
      campaign_variant: vision.parsed.campaignVariant,
      visible_text: vision.parsed.visibleText,
      fleet_number: vision.parsed.fleetNumber,
      verification_status: vision.parsed.verificationStatus,
      review_required: vision.parsed.reviewRequired,
      reason: vision.parsed.reason,
      raw_response: vision.rawJson,
    });

    // 4. Settle rewards atomically if auto-verified
    if (vision.parsed.verificationStatus === "verified" && vision.parsed.advertisementType) {
      const outcome = await settleVerifiedCapture({
        captureId,
        categorySlug: vision.parsed.advertisementType,
        campaignSlug: vision.parsed.campaignVariant,
        fleetNumber: vision.parsed.fleetNumber,
        provider: vision.provider,
        confidence: vision.parsed.confidence,
        reason: vision.parsed.reason,
      });
      return NextResponse.json({ outcome }, { status: 201 });
    }

    // 5. Honest Manual Review or Rejected response (0 XP awarded)
    return NextResponse.json(
      {
        outcome: {
          captureId,
          verificationStatus: vision.parsed.verificationStatus,
          provider: vision.provider,
          confidence: vision.parsed.confidence,
          reason: vision.parsed.reason,
          advertisementType: vision.parsed.advertisementType,
          advertisementName: null,
          encounterType: vision.parsed.encounterType,
          rarity: null,
          campaignVariant: vision.parsed.campaignVariant,
          duplicateClassification: "personal_first",
          xpAwarded: 0,
          xpBreakdown: [],
          coinsAwarded: 0,
          abilityAwarded: null,
          unlockedCollectible: null,
          isNewCollectible: false,
          leveledUp: false,
          newLevel: user.level,
          newRankTitle: user.rankTitle,
          territoryClaimed: false,
          unlockedAchievements: [],
          completedChallenges: [],
          bingoLinesCompleted: 0,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[captures POST]", err);
    return NextResponse.json({ error: "Capture upload failed." }, { status: 500 });
  }
}
