import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";
import { DEMO_JAMESDEX, isDemoModeAllowed } from "@/lib/demo-data";
import type { CollectibleCard, Rarity } from "@/lib/types";

export interface EnhancedCollectibleCard extends CollectibleCard {
  uniquePlacementsCount: number;
  campaignsCollected: string[];
  placements: Array<{
    adId: string;
    title: string;
    city: string;
    campaignName: string | null;
    discoveredAt: string;
  }>;
}

const COLLECTION_MILESTONES = [
  { percent: 25, title: "Junior Clerk Set", rewardXp: 200 },
  { percent: 50, title: "Counsel Archive", rewardXp: 400 },
  { percent: 75, title: "Senior Litigator Vault", rewardXp: 700 },
  { percent: 100, title: "Supreme Jamesdex", rewardXp: 1000 },
];

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get("demo") === "true" && isDemoModeAllowed()) {
    const enhanced: EnhancedCollectibleCard[] = DEMO_JAMESDEX.map((c, idx) => ({
      ...c,
      uniquePlacementsCount: c.collected ? Math.max(1, (idx % 3) + 1) : 0,
      campaignsCollected: c.collected
        ? idx % 2 === 0
          ? ["The Heavy Hitters in Injury Law", "Alberta Transit Justice"]
          : ["Injury Law Team Edition"]
        : [],
      placements: c.collected
        ? [
            {
              adId: `demo-pl-${idx}-1`,
              title: `${c.name} — Calgary Sighting`,
              city: idx % 2 === 0 ? "Calgary" : "Edmonton",
              campaignName: idx % 2 === 0 ? "The Heavy Hitters in Injury Law" : "Injury Law Team Edition",
              discoveredAt: c.firstDiscoveredAt || new Date().toISOString(),
            },
            ...(idx % 3 === 0
              ? [
                  {
                    adId: `demo-pl-${idx}-2`,
                    title: `${c.name} — Red Deer Sighting`,
                    city: "Red Deer",
                    campaignName: "Alberta Transit Justice",
                    discoveredAt: c.lastCapturedAt || new Date().toISOString(),
                  },
                ]
              : []),
          ]
        : [],
    }));
    const collected = enhanced.filter((c) => c.collected).length;
    const pct = Math.round((collected / enhanced.length) * 100);
    const totalUniquePlacements = enhanced.reduce((s, c) => s + c.uniquePlacementsCount, 0);

    return NextResponse.json({
      cards: enhanced,
      summary: {
        total: enhanced.length,
        collected,
        completionPercent: pct,
        totalUniquePlacements,
        distinctCampaigns: 4,
      },
      milestones: COLLECTION_MILESTONES.map((m) => ({ ...m, reached: pct >= m.percent })),
      isDemo: true,
    });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const sb = getAdminDb();
  const [defsRes, colsRes, capsRes] = await Promise.all([
    sb.from("collectible_definitions").select("*").eq("active", true).order("sort_order", { ascending: true }),
    sb.from("player_collections").select("*").eq("user_id", user.id),
    sb
      .from("capture_submissions")
      .select(
        "advertisement_id, verified_at, advertisements(id, title, city, advertisement_categories(slug), advertisement_campaigns(name))"
      )
      .eq("user_id", user.id)
      .eq("verification_status", "verified")
      .not("advertisement_id", "is", null)
      .order("verified_at", { ascending: false }),
  ]);

  const colMap = new Map((colsRes.data || []).map((c) => [c.collectible_id as string, c]));

  // Deduplicate by advertisement_id to count unique placements
  const uniquePlacementMap = new Map<
    string,
    { adId: string; title: string; city: string; categorySlug: string; campaignName: string | null; discoveredAt: string }
  >();

  for (const row of (capsRes.data || []) as Array<Record<string, unknown>>) {
    const adObj = (Array.isArray(row.advertisements) ? row.advertisements[0] : row.advertisements) as Record<
      string,
      unknown
    > | null;
    if (!adObj?.id) continue;
    const adId = String(adObj.id);
    if (uniquePlacementMap.has(adId)) continue;
    const cat = (Array.isArray(adObj.advertisement_categories)
      ? adObj.advertisement_categories[0]
      : adObj.advertisement_categories) as { slug?: string } | null;
    const camp = (Array.isArray(adObj.advertisement_campaigns)
      ? adObj.advertisement_campaigns[0]
      : adObj.advertisement_campaigns) as { name?: string } | null;

    uniquePlacementMap.set(adId, {
      adId,
      title: String(adObj.title || "Advertisement"),
      city: String(adObj.city || "Alberta"),
      categorySlug: cat?.slug || "",
      campaignName: camp?.name ?? null,
      discoveredAt: String(row.verified_at || new Date().toISOString()),
    });
  }

  const placementsByCat = new Map<
    string,
    Array<{ adId: string; title: string; city: string; campaignName: string | null; discoveredAt: string }>
  >();
  const allCampaigns = new Set<string>();
  for (const p of uniquePlacementMap.values()) {
    const list = placementsByCat.get(p.categorySlug) || [];
    list.push({
      adId: p.adId,
      title: p.title,
      city: p.city,
      campaignName: p.campaignName,
      discoveredAt: p.discoveredAt,
    });
    placementsByCat.set(p.categorySlug, list);
    if (p.campaignName) allCampaigns.add(p.campaignName);
  }

  const cards: EnhancedCollectibleCard[] = (defsRes.data || []).map((r) => {
    const owned = colMap.get(r.id);
    const catPlacements = r.category_slug ? placementsByCat.get(r.category_slug) || [] : [];
    const campSet = new Set<string>();
    for (const pl of catPlacements) {
      if (pl.campaignName) campSet.add(pl.campaignName);
    }
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      subtitle: r.subtitle,
      categorySlug: r.category_slug,
      campaignSlug: r.campaign_slug,
      rarity: r.rarity as Rarity,
      flavorText: r.flavor_text,
      artMotif: r.art_motif,
      collected: Boolean(owned),
      captureCount: owned?.capture_count || 0,
      firstDiscoveredAt: owned?.first_discovered_at || null,
      lastCapturedAt: owned?.last_captured_at || null,
      uniquePlacementsCount: catPlacements.length,
      campaignsCollected: Array.from(campSet),
      placements: catPlacements.slice(0, 8),
    };
  });

  const collected = cards.filter((c) => c.collected).length;
  const pct = cards.length > 0 ? Math.round((collected / cards.length) * 100) : 0;

  return NextResponse.json({
    cards,
    summary: {
      total: cards.length,
      collected,
      completionPercent: pct,
      totalUniquePlacements: uniquePlacementMap.size,
      distinctCampaigns: allCampaigns.size,
    },
    milestones: COLLECTION_MILESTONES.map((m) => ({ ...m, reached: pct >= m.percent })),
    isDemo: false,
  });
}
