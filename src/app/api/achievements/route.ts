import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";
import { DEMO_ACHIEVEMENTS, isDemoModeAllowed } from "@/lib/demo-data";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get("demo") === "true" && isDemoModeAllowed()) {
    return NextResponse.json({ achievements: DEMO_ACHIEVEMENTS, isDemo: true });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const sb = getAdminDb();
  const [totalPlayersRes, allAchRes, mineRes, globalUnlocksRes] = await Promise.all([
    sb.from("profiles").select("id", { count: "exact", head: true }).is("deleted_at", null),
    sb.from("achievements").select("*").eq("active", true).order("reward_xp", { ascending: true }),
    sb.from("player_achievements").select("*").eq("user_id", user.id),
    sb.from("player_achievements").select("achievement_id").not("unlocked_at", "is", null),
  ]);

  const totalPlayers = Math.max(1, totalPlayersRes.count || 1);
  const mineMap = new Map((mineRes.data || []).map((m) => [m.achievement_id as string, m]));
  const globalCounts = new Map<string, number>();
  for (const g of globalUnlocksRes.data || []) {
    globalCounts.set(g.achievement_id, (globalCounts.get(g.achievement_id) || 0) + 1);
  }

  const list = (allAchRes.data || [])
    .map((r) => {
      const m = mineMap.get(r.id);
      const unlocks = globalCounts.get(r.id) || 0;
      return {
        id: r.id,
        slug: r.slug,
        name: r.name,
        description: r.description,
        requirementType: r.requirement_type,
        requirementTarget: r.requirement_target,
        rarity: r.rarity,
        rewardXp: r.reward_xp,
        rewardCoins: r.reward_coins,
        badgeIcon: r.badge_icon,
        progress: m?.progress || 0,
        unlocked: Boolean(m?.unlocked_at),
        unlockedAt: m?.unlocked_at || null,
        unlockRatePercent: Math.round((unlocks / totalPlayers) * 100),
      };
    })
    .sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || a.rewardXp - b.rewardXp);

  return NextResponse.json({ achievements: list, isDemo: false });
}
