import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getAdminDb, getSetting } from "@/lib/db";
import { ALBERTA_CITIES } from "@/lib/game-config";
import { buildPhotoApiUrl } from "@/lib/image-processing";
import { DEMO_MAP_ADS, isDemoModeAllowed } from "@/lib/demo-data";
import type { AdvertisementRecord, EncounterType, Rarity } from "@/lib/types";

function buildCityStats(list: AdvertisementRecord[]) {
  const map = new Map<string, { city: string; stationary: number; roaming: number; total: number }>();
  for (const ad of list) {
    const entry = map.get(ad.city) || { city: ad.city, stationary: 0, roaming: 0, total: 0 };
    if (ad.encounterType === "roaming") entry.roaming++;
    else entry.stationary++;
    entry.total++;
    map.set(ad.city, entry);
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const demoRequested = searchParams.get("demo") === "true" && isDemoModeAllowed();
  const categoryFilter = searchParams.get("category") || "all";
  const rarityFilter = searchParams.get("rarity") || "all";
  const collectionFilter = searchParams.get("collection") || "all";
  const firmIdFilter = searchParams.get("firmId") || null;

  if (demoRequested) {
    const cityStats = buildCityStats(DEMO_MAP_ADS);
    let items = [...DEMO_MAP_ADS];
    if (categoryFilter !== "all") items = items.filter((a) => a.categorySlug === categoryFilter);
    if (rarityFilter !== "all") items = items.filter((a) => a.rarity === rarityFilter);
    if (collectionFilter === "collected") items = items.filter((a) => a.collectedByUser);
    if (collectionFilter === "uncollected") items = items.filter((a) => !a.collectedByUser);
    return NextResponse.json({ ads: items, cityStats, isDemo: true });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const sb = getAdminDb();
  const antiCheat = await getSetting("anti_cheat", { stale_ad_days: 45 });
  const staleCutoffMs = Date.now() - (antiCheat.stale_ad_days || 45) * 86400000;

  let activeFirmId = firmIdFilter;
  if (!activeFirmId) {
    const { data: f } = await sb
      .from("law_firm_memberships")
      .select("firm_id")
      .eq("user_id", user.id)
      .order("joined_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    activeFirmId = f?.firm_id ?? null;
  }

  const [seasonRes, adsRes, userCapturesRes] = await Promise.all([
    sb
      .from("territory_seasons")
      .select("id")
      .eq("status", "active")
      .order("season_number", { ascending: false })
      .limit(1)
      .maybeSingle(),
    sb
      .from("advertisements")
      .select(
        "*, advertisement_categories(slug, name, rarity), advertisement_campaigns(slug, name), profiles:first_discovered_by(display_name)"
      )
      .neq("status", "removed")
      .order("last_confirmed_at", { ascending: false })
      .limit(300),
    sb
      .from("capture_submissions")
      .select("advertisement_id")
      .eq("user_id", user.id)
      .eq("verification_status", "verified")
      .not("advertisement_id", "is", null),
  ]);

  const collectedAdIds = new Set((userCapturesRes.data || []).map((c) => c.advertisement_id as string));

  const claimsByAd = new Map<
    string,
    { ownerId: string; ownerName: string; claimedAt: string; expiresAt: string; influence: number }
  >();

  if (activeFirmId && seasonRes.data?.id) {
    const { data: claims } = await sb
      .from("territory_claims")
      .select("advertisement_id, owner_user_id, claimed_at, expires_at, influence_value, profiles:owner_user_id(display_name)")
      .eq("firm_id", activeFirmId)
      .eq("season_id", seasonRes.data.id)
      .eq("active", true);

    for (const c of (claims || []) as Array<Record<string, unknown>>) {
      const ownerObj = Array.isArray(c.profiles) ? c.profiles[0] : c.profiles;
      claimsByAd.set(String(c.advertisement_id), {
        ownerId: String(c.owner_user_id),
        ownerName: String((ownerObj as { display_name?: string } | null)?.display_name || "Member"),
        claimedAt: String(c.claimed_at),
        expiresAt: String(c.expires_at),
        influence: Number(c.influence_value || 100),
      });
    }
  }

  let ads: AdvertisementRecord[] = ((adsRes.data || []) as Array<Record<string, unknown>>).map((r) => {
    const cat = (Array.isArray(r.advertisement_categories)
      ? r.advertisement_categories[0]
      : r.advertisement_categories) as { slug: string; name: string; rarity: Rarity } | null;
    const camp = (Array.isArray(r.advertisement_campaigns)
      ? r.advertisement_campaigns[0]
      : r.advertisement_campaigns) as { slug: string; name: string } | null;
    const disc = (Array.isArray(r.profiles) ? r.profiles[0] : r.profiles) as { display_name?: string } | null;

    let lat = r.approx_lat as number | null;
    let lng = r.approx_lng as number | null;
    if (r.encounter_type === "roaming") {
      const cityCenter = ALBERTA_CITIES.find((c) => c.name === r.city) || ALBERTA_CITIES[0];
      lat = cityCenter.lat;
      lng = cityCenter.lng;
    }

    const lastConfMs = new Date(String(r.last_confirmed_at)).getTime();
    const computedStatus =
      r.status === "stale" || lastConfMs < staleCutoffMs || Number(r.removal_reports_count || 0) >= 3
        ? "stale"
        : "active";

    const claim = r.encounter_type === "stationary" ? claimsByAd.get(String(r.id)) : undefined;
    return {
      id: String(r.id),
      categorySlug: cat?.slug || "unusual_format",
      categoryName: cat?.name || "Advertisement",
      rarity: cat?.rarity || "common",
      campaignSlug: camp?.slug ?? null,
      campaignName: camp?.name ?? null,
      encounterType: r.encounter_type as EncounterType,
      title: String(r.title),
      city: String(r.city),
      approxLat: lat,
      approxLng: lng,
      firstDiscoveredBy: (r.first_discovered_by as string | null) ?? null,
      firstDiscoveredByName: disc?.display_name ?? null,
      firstDiscoveredFirmId: (r.first_discovered_firm_id as string | null) ?? null,
      firstDiscoveredAt: String(r.first_discovered_at),
      lastConfirmedAt: String(r.last_confirmed_at),
      confirmationCount: Number(r.confirmation_count || 1),
      removalReportsCount: Number(r.removal_reports_count || 0),
      status: computedStatus,
      thumbnailUrl: buildPhotoApiUrl(r.thumbnail_path as string | null),
      isDemo: Boolean(r.is_demo),
      territoryOwnerId: claim?.ownerId ?? null,
      territoryOwnerName: claim?.ownerName ?? null,
      territoryClaimedAt: claim?.claimedAt ?? null,
      territoryExpiresAt: claim?.expiresAt ?? null,
      territoryInfluence: claim?.influence ?? null,
      collectedByUser: collectedAdIds.has(String(r.id)),
    };
  });

  const cityStats = buildCityStats(ads);

  if (categoryFilter !== "all") ads = ads.filter((a) => a.categorySlug === categoryFilter);
  if (rarityFilter !== "all") ads = ads.filter((a) => a.rarity === rarityFilter);
  if (collectionFilter === "collected") ads = ads.filter((a) => a.collectedByUser);
  if (collectionFilter === "uncollected") ads = ads.filter((a) => !a.collectedByUser);

  return NextResponse.json({ ads, cityStats, isDemo: false });
}
