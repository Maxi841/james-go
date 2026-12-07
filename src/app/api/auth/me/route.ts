import { NextResponse } from "next/server";
import { getSessionUser, getUserPreferences } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";
import { getActiveVisionProvider } from "@/lib/ai-vision";
import { isDemoModeAllowed } from "@/lib/demo-data";

export async function GET() {
  const sb = getAdminDb();
  const nowIso = new Date().toISOString();

  const [user, activeEventRes, categoriesRes] = await Promise.all([
    getSessionUser(),
    sb
      .from("special_events")
      .select("id, slug, name, description, xp_multiplier, coin_multiplier, ends_at")
      .eq("active", true)
      .lte("starts_at", nowIso)
      .gte("ends_at", nowIso)
      .order("xp_multiplier", { ascending: false })
      .limit(1)
      .maybeSingle(),
    sb
      .from("advertisement_categories")
      .select("*")
      .eq("active", true)
      .order("sort_order", { ascending: true }),
  ]);

  const activeEvent = activeEventRes.data || null;
  const categories = categoriesRes.data || [];

  if (!user) {
    return NextResponse.json({
      user: null,
      preferences: null,
      firms: [],
      unreadNotifications: 0,
      activeEvent,
      visionProvider: getActiveVisionProvider(),
      demoModeAllowed: isDemoModeAllowed(),
      categories,
    });
  }

  const [preferences, memRes, unreadRes, pendingRes] = await Promise.all([
    getUserPreferences(user.id),
    sb
      .from("law_firm_memberships")
      .select("role, law_firms(*)")
      .eq("user_id", user.id),
    sb
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .is("read_at", null),
    user.role === "admin"
      ? sb
          .from("capture_submissions")
          .select("id", { count: "exact", head: true })
          .eq("verification_status", "manual_review")
      : Promise.resolve({ count: 0 }),
  ]);

  const firmsList = [];
  for (const m of (memRes.data || []) as Array<Record<string, unknown>>) {
    const lf = (Array.isArray(m.law_firms) ? m.law_firms[0] : m.law_firms) as Record<string, unknown> | null;
    if (!lf) continue;
    const firmId = String(lf.id);
    const [{ count: memberCount }, inviteRes] = await Promise.all([
      sb.from("law_firm_memberships").select("id", { count: "exact", head: true }).eq("firm_id", firmId),
      m.role === "partner"
        ? sb
            .from("invitation_codes")
            .select("code")
            .eq("firm_id", firmId)
            .is("revoked_at", null)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    firmsList.push({
      id: firmId,
      name: String(lf.name),
      description: String(lf.description || ""),
      emblemId: String(lf.emblem_id || "scales_gold"),
      createdBy: String(lf.created_by),
      territoryEnabled: Boolean(lf.territory_enabled),
      isDemo: Boolean(lf.is_demo),
      createdAt: String(lf.created_at),
      memberRole: m.role as "partner" | "member",
      memberCount: memberCount || 1,
      inviteCode: inviteRes.data?.code ?? null,
    });
  }

  return NextResponse.json({
    user,
    preferences,
    firms: firmsList,
    unreadNotifications: unreadRes.count || 0,
    pendingReviews: pendingRes.count || 0,
    activeEvent,
    visionProvider: getActiveVisionProvider(),
    demoModeAllowed: isDemoModeAllowed(),
    categories,
  });
}
