import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";
import { buildPhotoApiUrl } from "@/lib/image-processing";

export async function GET() {
  try {
    await requireAdmin();
    const sb = getAdminDb();

    const [
      pendingRes,
      catsRes,
      campsRes,
      settingsRes,
      reportsRes,
      eventsRes,
      seasonsRes,
      auditRes,
      playersCountRes,
      firmsCountRes,
      verifiedCountRes,
      activeAdsCountRes,
      staleAdsCountRes,
    ] = await Promise.all([
      sb
        .from("capture_submissions")
        .select(
          "id, user_id, photo_path, thumbnail_path, submitted_category_slug, city, notes, created_at, sha256_hash, profiles:user_id(display_name, username), verification_results(provider, confidence, advertisement_type, campaign_variant, reason)"
        )
        .eq("verification_status", "manual_review")
        .order("created_at", { ascending: true })
        .limit(50),
      sb.from("advertisement_categories").select("*").order("sort_order", { ascending: true }),
      sb.from("advertisement_campaigns").select("*").order("name", { ascending: true }),
      sb.from("application_settings").select("*"),
      sb
        .from("moderation_reports")
        .select("*, profiles:reporter_id(username)")
        .order("created_at", { ascending: false })
        .limit(40),
      sb.from("special_events").select("*").order("starts_at", { ascending: false }).limit(20),
      sb.from("territory_seasons").select("*").order("season_number", { ascending: false }).limit(10),
      sb.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(30),
      sb.from("profiles").select("id", { count: "exact", head: true }).is("deleted_at", null),
      sb.from("law_firms").select("id", { count: "exact", head: true }),
      sb
        .from("capture_submissions")
        .select("id", { count: "exact", head: true })
        .eq("verification_status", "verified"),
      sb.from("advertisements").select("id", { count: "exact", head: true }).eq("status", "active"),
      sb.from("advertisements").select("id", { count: "exact", head: true }).eq("status", "stale"),
    ]);

    const pendingReviews = ((pendingRes.data || []) as Array<Record<string, unknown>>).map((r) => {
      const prof = (Array.isArray(r.profiles) ? r.profiles[0] : r.profiles) as {
        display_name?: string;
        username?: string;
      } | null;
      const vr = (Array.isArray(r.verification_results)
        ? r.verification_results[0]
        : r.verification_results) as Record<string, unknown> | null;

      return {
        id: r.id,
        playerName: prof?.display_name || "Player",
        username: prof?.username || "player",
        photoUrl: buildPhotoApiUrl(r.photo_path as string | null),
        thumbnailUrl: buildPhotoApiUrl(r.thumbnail_path as string | null),
        submittedCategorySlug: r.submitted_category_slug || vr?.advertisement_type || "bus_shelter",
        campaignVariant: vr?.campaign_variant || "heavy_hitters",
        city: r.city,
        notes: r.notes,
        provider: vr?.provider || "manual",
        confidence: vr?.confidence || 0,
        reason: vr?.reason || "",
        createdAt: r.created_at,
      };
    });

    const reports = ((reportsRes.data || []) as Array<Record<string, unknown>>)
      .map((r) => {
        const rep = (Array.isArray(r.profiles) ? r.profiles[0] : r.profiles) as { username?: string } | null;
        return {
          ...r,
          status: String(r.status || "open"),
          reporter_username: rep?.username || "player",
        };
      })
      .sort((a, b) => Number(b.status === "open") - Number(a.status === "open"));

    return NextResponse.json({
      stats: {
        totalPlayers: playersCountRes.count || 0,
        totalFirms: firmsCountRes.count || 0,
        totalVerifiedCaptures: verifiedCountRes.count || 0,
        pendingManualReviews: pendingReviews.length,
        activeAdvertisements: activeAdsCountRes.count || 0,
        staleAdvertisements: staleAdsCountRes.count || 0,
      },
      pendingReviews,
      categories: catsRes.data || [],
      campaigns: campsRes.data || [],
      settings: (settingsRes.data || []).map((s) => ({
        key: s.key,
        value: s.value,
        description: s.description,
        updatedAt: s.updated_at,
      })),
      reports,
      events: eventsRes.data || [],
      seasons: seasonsRes.data || [],
      auditLogs: auditRes.data || [],
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load admin overview." }, { status: 500 });
  }
}
