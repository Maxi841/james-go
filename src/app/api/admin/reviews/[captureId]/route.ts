import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireAdmin } from "@/lib/auth";
import { getAdminDb, logAudit } from "@/lib/db";
import { settleVerifiedCapture } from "@/lib/game-engine";

const ReviewActionSchema = z.discriminatedUnion("decision", [
  z.object({
    decision: z.literal("approve"),
    categorySlug: z.string().min(1),
    campaignSlug: z.string().nullable().optional().default("heavy_hitters"),
    fleetNumber: z.string().max(32).nullable().optional().default(null),
    reason: z.string().max(300).optional().default("Verified by Administrator via Manual Review Queue."),
  }),
  z.object({
    decision: z.literal("reject"),
    reason: z.string().min(4).max(300),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ captureId: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { captureId } = await context.params;
    const body = await request.json();
    const parsed = ReviewActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid review payload." },
        { status: 400 }
      );
    }

    const sb = getAdminDb();
    const { data: capture } = await sb
      .from("capture_submissions")
      .select("id, user_id, verification_status")
      .eq("id", captureId)
      .maybeSingle();

    if (!capture) {
      return NextResponse.json({ error: "Capture not found." }, { status: 404 });
    }
    if (capture.verification_status === "verified") {
      return NextResponse.json({ error: "Capture is already verified." }, { status: 409 });
    }

    if (parsed.data.decision === "approve") {
      const outcome = await settleVerifiedCapture({
        captureId,
        categorySlug: parsed.data.categorySlug,
        campaignSlug: parsed.data.campaignSlug,
        fleetNumber: parsed.data.fleetNumber,
        provider: "manual",
        confidence: 1.0,
        reason: parsed.data.reason,
        reviewedBy: admin.id,
      });

      await sb.from("notifications").insert({
        user_id: capture.user_id,
        type: "review_approved",
        title: `CAPTURE VERIFIED: ${outcome.advertisementName}!`,
        body: `Your manual review capture was approved for +${outcome.xpAwarded} XP and +${outcome.coinsAwarded} James Coins!`,
        payload: { captureId, xpAwarded: outcome.xpAwarded, coinsAwarded: outcome.coinsAwarded },
      });

      return NextResponse.json({ ok: true, outcome });
    }

    const nowIso = new Date().toISOString();
    await Promise.all([
      sb.from("capture_submissions").update({ verification_status: "rejected" }).eq("id", captureId),
      sb
        .from("verification_results")
        .update({
          verification_status: "rejected",
          review_required: false,
          reason: parsed.data.reason,
          reviewed_by: admin.id,
          reviewed_at: nowIso,
        })
        .eq("capture_id", captureId),
      sb.from("notifications").insert({
        user_id: capture.user_id,
        type: "review_rejected",
        title: "CAPTURE NOT VERIFIED",
        body: parsed.data.reason,
        payload: { captureId },
      }),
    ]);

    await logAudit(admin.id, "capture_rejected", "capture_submission", captureId, { reason: parsed.data.reason });
    return NextResponse.json({ ok: true, decision: "rejected" });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[admin review]", err);
    return NextResponse.json({ error: "Review action failed." }, { status: 500 });
  }
}
