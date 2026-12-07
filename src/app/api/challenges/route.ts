import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";
import { getOrCreateBingoBoard } from "@/lib/game-engine";
import { getDayKey, getWeekKey } from "@/lib/utils";
import { DEMO_CHALLENGES, isDemoModeAllowed } from "@/lib/demo-data";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get("demo") === "true" && isDemoModeAllowed()) {
    return NextResponse.json({
      challenges: DEMO_CHALLENGES,
      bingo: {
        id: "demo-bingo",
        weekKey: getWeekKey(),
        squares: [
          { index: 0, label: "Bus James", ruleType: "roaming_bus", completed: true, completedAt: new Date().toISOString() },
          { index: 1, label: "Bus Stop James", ruleType: "bus_stop_or_shelter", completed: true, completedAt: new Date().toISOString() },
          { index: 2, label: "Billboard James", ruleType: "billboard", completed: true, completedAt: new Date().toISOString() },
          { index: 3, label: "Digital James", ruleType: "digital_billboard", completed: false, completedAt: null },
          { index: 4, label: "Free James", ruleType: "free", completed: true, completedAt: new Date().toISOString() },
          { index: 5, label: "Rare+ James", ruleType: "rare_or_higher", completed: true, completedAt: new Date().toISOString() },
          { index: 6, label: "New James", ruleType: "new_discovery", completed: false, completedAt: null },
          { index: 7, label: "Uncollected Card", ruleType: "new_collectible", completed: false, completedAt: null },
          { index: 8, label: "Legendary+ James", ruleType: "legendary_or_higher", completed: false, completedAt: null },
        ],
        completedLines: [[0, 1, 2]],
        fullBoardCompletedAt: null,
      },
      events: [
        {
          id: "demo-ev-1",
          slug: "the_alberta_hunt_launch",
          name: "The Alberta Hunt",
          description: "Bonus +25% XP on all verified Alberta captures and Law Firm discoveries.",
          xpMultiplier: 1.25,
          coinMultiplier: 1.25,
          endsAt: new Date(Date.now() + 14 * 86400000).toISOString(),
        },
      ],
      isDemo: true,
    });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const sb = getAdminDb();
  const dayKey = getDayKey();
  const weekKey = getWeekKey();
  const nowIso = new Date().toISOString();

  const [chRes, progRes, bingo, evRes] = await Promise.all([
    sb
      .from("challenges")
      .select("*")
      .eq("active", true)
      .order("cadence", { ascending: true })
      .order("reward_xp", { ascending: true }),
    sb
      .from("player_challenge_progress")
      .select("*")
      .eq("user_id", user.id)
      .in("period_key", [dayKey, weekKey]),
    getOrCreateBingoBoard(user.id, weekKey),
    sb
      .from("special_events")
      .select("id, slug, name, description, xp_multiplier, coin_multiplier, ends_at")
      .eq("active", true)
      .gte("ends_at", nowIso)
      .order("starts_at", { ascending: false }),
  ]);

  const progMap = new Map(
    (progRes.data || []).map((p) => [`${p.challenge_id}:${p.period_key}`, p])
  );

  const challenges = (chRes.data || []).map((ch) => {
    const periodKey = ch.cadence === "daily" ? dayKey : weekKey;
    const prog = progMap.get(`${ch.id}:${periodKey}`);
    return {
      id: ch.id,
      slug: ch.slug,
      title: ch.title,
      description: ch.description,
      cadence: ch.cadence,
      goalType: ch.goal_type,
      goalTarget: ch.goal_target,
      rewardXp: ch.reward_xp,
      rewardCoins: ch.reward_coins,
      rewardAbilitySlug: ch.reward_ability_slug,
      progress: prog?.progress || 0,
      completed: Boolean(prog?.completed_at),
      completedAt: prog?.completed_at || null,
    };
  });

  const events = (evRes.data || []).map((e) => ({
    id: e.id,
    slug: e.slug,
    name: e.name,
    description: e.description,
    xpMultiplier: e.xp_multiplier,
    coinMultiplier: e.coin_multiplier,
    endsAt: e.ends_at,
  }));

  return NextResponse.json({ challenges, bingo, events, isDemo: false });
}
