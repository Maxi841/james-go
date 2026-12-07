import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireAuth } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";

const ReportSchema = z.object({
  reason: z.enum(["removed", "damaged", "duplicate", "inaccurate_location"]).default("removed"),
  details: z.string().max(300).optional().default(""),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ adId: string }> }
) {
  try {
    const user = await requireAuth();
    const { adId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = ReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid report details." }, { status: 400 });
    }

    const sb = getAdminDb();
    const { data: ad } = await sb
      .from("advertisements")
      .select("id, removal_reports_count, status")
      .eq("id", adId)
      .maybeSingle();

    if (!ad) {
      return NextResponse.json({ error: "Advertisement not found." }, { status: 404 });
    }

    await sb.from("moderation_reports").insert({
      reporter_id: user.id,
      target_type: "advertisement",
      target_id: adId,
      reason: parsed.data.reason,
      details: parsed.data.details,
    });

    if (parsed.data.reason === "removed") {
      const nextCount = (ad.removal_reports_count || 0) + 1;
      await sb
        .from("advertisements")
        .update({
          removal_reports_count: nextCount,
          status: nextCount >= 2 ? "stale" : ad.status,
        })
        .eq("id", adId);
    }

    return NextResponse.json({
      ok: true,
      message: "Report submitted for review. Thank you for keeping Alberta map data accurate.",
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to submit report." }, { status: 500 });
  }
}
