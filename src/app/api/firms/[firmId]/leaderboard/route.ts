import { NextResponse } from "next/server";
import { AuthError, requireAuth } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";
import { calculateLevelFromXp } from "@/lib/game-config";
import { DEMO_LEADERBOARD, isDemoModeAllowed } from "@/lib/demo-data";

const VALID_CATEGORIES = [
  "weekly_xp",
  "monthly_xp",
  "lifetime_xp",
  "unique_ads",
  "rare_ads",
  "legendary_ads",
  "mythical_ads",
  "virtual_james",
  "territory_score",
  "achievements",
  "jamesdex",
] as const;

type LeaderboardCategory = (typeof VALID_CATEGORIES)[number];

export async function GET(
  request: Request,
  context: { params: Promise<{ firmId: string }> }
) {
  try {
    const { firmId } = await context.params;
    const { searchParams } = new URL(request.url);
    const categoryRaw = (searchParams.get("category") || "weekly_xp") as LeaderboardCategory;
    const category = VALID_CATEGORIES.includes(categoryRaw) ? categoryRaw : "weekly_xp";

    if (firmId === "demo-firm-heavy-hitters" && isDemoModeAllowed()) {
      const sorted = [...DEMO_LEADERBOARD].sort((a, b) => {
        const map: Record<LeaderboardCategory, keyof typeof a> = {
          weekly_xp: "weeklyXp",
          monthly_xp: "monthlyXp",
          lifetime_xp: "lifetimeXp",
          unique_ads: "uniqueAds",
          rare_ads: "rareAds",
          legendary_ads: "legendaryAds",
          mythical_ads: "mythicalAds",
          virtual_james: "virtualJamesScore",
          territory_score: "territoryScore",
          achievements: "achievementsCount",
          jamesdex: "jamesdexPercent",
        };
        return Number(b[map[category]]) - Number(a[map[category]]);
      });
      return NextResponse.json({
        category,
        standings: sorted.map((row, idx) => ({ ...row, rank: idx + 1 })),
        isDemo: true,
      });
    }

    const user = await requireAuth();
    const sb = getAdminDb();

    const { data: memberCheck } = await sb
      .from("law_firm_memberships")
      .select("id")
      .eq("firm_id", firmId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!memberCheck && user.role !== "admin") {
      return NextResponse.json({ error: "Access denied to Law Firm leaderboard." }, { status: 403 });
    }

    const weekAgoIso = new Date(Date.now() - 7 * 86400000).toISOString();
    const monthAgoIso = new Date(Date.now() - 30 * 86400000).toISOString();

    const [totalColRes, seasonRes, membersRes, interactionsRes] = await Promise.all([
      sb.from("collectible_definitions").select("id", { count: "exact", head: true }).eq("active", true),
      sb
        .from("territory_seasons")
        .select("id")
        .eq("status", "active")
        .order("season_number", { ascending: false })
        .limit(1)
        .maybeSingle(),
      sb
        .from("law_firm_memberships")
        .select("user_id, profiles(id, display_name, username, avatar_id, lifetime_xp, deleted_at)")
        .eq("firm_id", firmId),
      sb
        .from("multiplayer_interactions")
        .select("actor_id, target_id, status, points_delta")
        .eq("firm_id", firmId),
    ]);

    const totalCollectibles = Math.max(1, totalColRes.count || 14);
    const activeSeasonId = seasonRes.data?.id || null;
    const allFirmInts = interactionsRes.data || [];

    const rows = [];
    for (const m of (membersRes.data || []) as Array<Record<string, unknown>>) {
      const p = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as Record<string, unknown> | null;
      if (!p || p.deleted_at) continue;
      const uid = String(p.id);
      const lifetimeXp = Number(p.lifetime_xp || 0);
      const calc = calculateLevelFromXp(lifetimeXp);

      const [xpTxRes, capsRes, territoryRes, achRes, colRes] = await Promise.all([
        sb
          .from("xp_transactions")
          .select("amount, created_at")
          .eq("user_id", uid)
          .gte("created_at", monthAgoIso),
        sb
          .from("capture_submissions")
          .select("advertisement_id, advertisements(advertisement_categories(rarity))")
          .eq("user_id", uid)
          .eq("verification_status", "verified"),
        activeSeasonId
          ? sb
              .from("territory_claims")
              .select("influence_value")
              .eq("firm_id", firmId)
              .eq("season_id", activeSeasonId)
              .eq("owner_user_id", uid)
              .eq("active", true)
          : Promise.resolve({ data: [] }),
        sb
          .from("player_achievements")
          .select("id", { count: "exact", head: true })
          .eq("user_id", uid)
          .not("unlocked_at", "is", null),
        sb.from("player_collections").select("id", { count: "exact", head: true }).eq("user_id", uid),
      ]);

      let weeklyXp = 0;
      let monthlyXp = 0;
      for (const tx of xpTxRes.data || []) {
        monthlyXp += Number(tx.amount || 0);
        if (String(tx.created_at) >= weekAgoIso) weeklyXp += Number(tx.amount || 0);
      }

      const uniqueAds = new Set<string>();
      const rareAds = new Set<string>();
      const legendaryAds = new Set<string>();
      const mythicalAds = new Set<string>();
      for (const c of (capsRes.data || []) as Array<Record<string, unknown>>) {
        const adId = c.advertisement_id as string | null;
        if (!adId) continue;
        uniqueAds.add(adId);
        const adObj = (Array.isArray(c.advertisements) ? c.advertisements[0] : c.advertisements) as {
          advertisement_categories?: { rarity?: string } | Array<{ rarity?: string }>;
        } | null;
        const cat = Array.isArray(adObj?.advertisement_categories)
          ? adObj?.advertisement_categories[0]
          : adObj?.advertisement_categories;
        if (cat?.rarity === "rare") rareAds.add(adId);
        if (cat?.rarity === "legendary") legendaryAds.add(adId);
        if (cat?.rarity === "mythical") mythicalAds.add(adId);
      }

      let virtualJamesScore = 0;
      for (const mi of allFirmInts) {
        if (mi.actor_id === uid && (mi.status === "active" || mi.status === "resolved")) {
          virtualJamesScore += Number(mi.points_delta || 0);
        } else if (mi.target_id === uid && mi.status === "countered") {
          virtualJamesScore += Number(mi.points_delta || 0);
        }
      }

      const territoryScore = (territoryRes.data || []).reduce(
        (sum, t) => sum + Number((t as { influence_value?: number }).influence_value || 0),
        0
      );

      rows.push({
        userId: uid,
        displayName: String(p.display_name),
        username: String(p.username),
        avatarId: String(p.avatar_id || "gavel_gold"),
        level: calc.level,
        rankTitle: calc.rankTitle,
        weeklyXp,
        monthlyXp,
        lifetimeXp,
        uniqueAds: uniqueAds.size,
        rareAds: rareAds.size,
        legendaryAds: legendaryAds.size,
        mythicalAds: mythicalAds.size,
        virtualJamesScore,
        territoryScore,
        achievementsCount: achRes.count || 0,
        jamesdexPercent: Math.round(((colRes.count || 0) / totalCollectibles) * 100),
      });
    }

    const metricKey: Record<LeaderboardCategory, keyof (typeof rows)[number]> = {
      weekly_xp: "weeklyXp",
      monthly_xp: "monthlyXp",
      lifetime_xp: "lifetimeXp",
      unique_ads: "uniqueAds",
      rare_ads: "rareAds",
      legendary_ads: "legendaryAds",
      mythical_ads: "mythicalAds",
      virtual_james: "virtualJamesScore",
      territory_score: "territoryScore",
      achievements: "achievementsCount",
      jamesdex: "jamesdexPercent",
    };

    rows.sort((a, b) => {
      const diff = Number(b[metricKey[category]]) - Number(a[metricKey[category]]);
      return diff !== 0 ? diff : b.lifetimeXp - a.lifetimeXp;
    });

    return NextResponse.json({
      category,
      standings: rows.map((r, idx) => ({ ...r, rank: idx + 1 })),
      isDemo: false,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load leaderboard." }, { status: 500 });
  }
}
