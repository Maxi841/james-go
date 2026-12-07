import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireAdmin } from "@/lib/auth";
import { getAdminDb, logAudit } from "@/lib/db";

const AdminConfigSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_category"),
    slug: z.string(),
    baseXp: z.number().int().min(0).max(10000),
    baseCoins: z.number().int().min(0).max(5000),
    rarity: z.enum(["common", "uncommon", "rare", "epic", "legendary", "mythical"]),
  }),
  z.object({
    action: z.literal("update_setting"),
    key: z.string().min(1),
    value: z.unknown(),
  }),
  z.object({
    action: z.literal("resolve_report"),
    reportId: z.string(),
    status: z.enum(["resolved", "dismissed"]),
    markAdRemoved: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("create_event"),
    name: z.string().min(3).max(60),
    description: z.string().min(5).max(200),
    xpMultiplier: z.number().min(1).max(5),
    coinMultiplier: z.number().min(1).max(5),
    durationDays: z.number().int().min(1).max(60),
  }),
  z.object({
    action: z.literal("rotate_season"),
    name: z.string().min(3).max(60),
    resetOwnership: z.boolean().default(true),
  }),
]);

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdmin();
    const body = await request.json();
    const parsed = AdminConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid configuration change." },
        { status: 400 }
      );
    }

    const sb = getAdminDb();
    const data = parsed.data;
    const nowIso = new Date().toISOString();

    if (data.action === "update_category") {
      await sb
        .from("advertisement_categories")
        .update({ base_xp: data.baseXp, base_coins: data.baseCoins, rarity: data.rarity })
        .eq("slug", data.slug);
      await logAudit(admin.id, "update_category", "advertisement_category", data.slug, data);
      return NextResponse.json({ ok: true });
    }

    if (data.action === "update_setting") {
      await sb.from("application_settings").upsert(
        { key: data.key, value: data.value, updated_by: admin.id, updated_at: nowIso },
        { onConflict: "key" }
      );
      await logAudit(admin.id, "update_setting", "application_setting", data.key, { value: data.value });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "resolve_report") {
      const { data: rep } = await sb
        .from("moderation_reports")
        .select("target_type, target_id")
        .eq("id", data.reportId)
        .maybeSingle();
      if (!rep) return NextResponse.json({ error: "Report not found." }, { status: 404 });

      await sb
        .from("moderation_reports")
        .update({ status: data.status, resolved_by: admin.id, resolved_at: nowIso })
        .eq("id", data.reportId);

      if (data.markAdRemoved && rep.target_type === "advertisement") {
        await sb.from("advertisements").update({ status: "removed" }).eq("id", rep.target_id);
      }
      await logAudit(admin.id, "resolve_report", "moderation_report", data.reportId, data);
      return NextResponse.json({ ok: true });
    }

    if (data.action === "create_event") {
      const ends = new Date(Date.now() + data.durationDays * 86400000).toISOString();
      const slug = `${data.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_${Date.now().toString(36)}`;
      await sb.from("special_events").insert({
        slug,
        name: data.name,
        description: data.description,
        xp_multiplier: data.xpMultiplier,
        coin_multiplier: data.coinMultiplier,
        starts_at: nowIso,
        ends_at: ends,
        active: true,
      });
      await logAudit(admin.id, "create_event", "special_event", slug, data);
      return NextResponse.json({ ok: true });
    }

    if (data.action === "rotate_season") {
      const { data: latest } = await sb
        .from("territory_seasons")
        .select("season_number")
        .order("season_number", { ascending: false })
        .limit(1)
        .maybeSingle();
      const nextNum = (latest?.season_number || 0) + 1;
      const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString();

      await sb.from("territory_seasons").update({ status: "completed" }).eq("status", "active");
      if (data.resetOwnership) {
        await sb.from("territory_claims").update({ active: false }).eq("active", true);
      }
      await sb.from("territory_seasons").insert({
        name: data.name,
        season_number: nextNum,
        starts_at: nowIso,
        ends_at: nextWeek,
        status: "active",
        reset_ownership_on_end: data.resetOwnership,
      });
      await logAudit(admin.id, "rotate_season", "territory_season", String(nextNum), data);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Admin configuration update failed." }, { status: 500 });
  }
}
