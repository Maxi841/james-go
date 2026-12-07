import type { Rarity, EncounterType } from "./types";

// ============================================================================
// Rarity Visual Tokens (Section 19)
// ============================================================================
export const RARITY_META: Record<
  Rarity,
  {
    label: string;
    colorHex: string;
    bgClass: string;
    textClass: string;
    borderClass: string;
    badgeClass: string;
    weight: number;
  }
> = {
  common: {
    label: "Common",
    colorHex: "#71717A",
    bgClass: "bg-zinc-600",
    textClass: "text-zinc-600 dark:text-zinc-300",
    borderClass: "border-zinc-400 dark:border-zinc-600",
    badgeClass: "bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-200",
    weight: 1,
  },
  uncommon: {
    label: "Uncommon",
    colorHex: "#27AE60",
    bgClass: "bg-emerald-600",
    textClass: "text-emerald-600 dark:text-emerald-400",
    borderClass: "border-emerald-500",
    badgeClass: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300",
    weight: 2,
  },
  rare: {
    label: "Rare",
    colorHex: "#2563EB",
    bgClass: "bg-blue-600",
    textClass: "text-blue-600 dark:text-blue-400",
    borderClass: "border-blue-500",
    badgeClass: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-300",
    weight: 3,
  },
  epic: {
    label: "Epic",
    colorHex: "#7C3AED",
    bgClass: "bg-violet-600",
    textClass: "text-violet-600 dark:text-violet-400",
    borderClass: "border-violet-500",
    badgeClass: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-300",
    weight: 4,
  },
  legendary: {
    label: "Legendary",
    colorHex: "#D97706",
    bgClass: "bg-amber-500",
    textClass: "text-amber-600 dark:text-amber-400",
    borderClass: "border-amber-500",
    badgeClass: "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-300",
    weight: 5,
  },
  mythical: {
    label: "Mythical",
    colorHex: "#DC2626",
    bgClass: "bg-red-600",
    textClass: "text-red-600 dark:text-red-400",
    borderClass: "border-red-600",
    badgeClass: "bg-red-100 text-red-950 dark:bg-red-950 dark:text-red-300",
    weight: 6,
  },
};

// ============================================================================
// Progression & Rank Curve (Section 13)
// ============================================================================
export const RANK_MILESTONES: Array<{ minLevel: number; rank: string }> = [
  { minLevel: 100, rank: "The Ultimate Heavy Hitter" },
  { minLevel: 75, rank: "Legendary Litigator" },
  { minLevel: 50, rank: "Supreme James" },
  { minLevel: 40, rank: "Managing Partner" },
  { minLevel: 30, rank: "Junior Partner" },
  { minLevel: 25, rank: "Senior Counsel" },
  { minLevel: 20, rank: "Attorney" },
  { minLevel: 15, rank: "Associate" },
  { minLevel: 10, rank: "Junior Associate" },
  { minLevel: 5, rank: "Paralegal" },
  { minLevel: 3, rank: "Legal Assistant" },
  { minLevel: 1, rank: "Legal Intern" },
];

/**
 * Total cumulative XP required to reach `level` (Level 1 = 0 XP).
 * Smoothly progressive quadratic-linear curve suitable for long-term play.
 */
export function xpRequiredForLevel(level: number): number {
  if (level <= 1) return 0;
  const n = level - 1;
  return Math.round(250 * n + 65 * n * n);
}

export function calculateLevelFromXp(lifetimeXp: number): {
  level: number;
  rankTitle: string;
  currentLevelFloorXp: number;
  nextLevelXp: number;
  progressPercent: number;
} {
  let level = 1;
  while (level < 120 && lifetimeXp >= xpRequiredForLevel(level + 1)) {
    level++;
  }
  const currentLevelFloorXp = xpRequiredForLevel(level);
  const nextLevelXp = xpRequiredForLevel(level + 1);
  const span = Math.max(1, nextLevelXp - currentLevelFloorXp);
  const progressPercent = Math.min(100, Math.max(0, Math.round(((lifetimeXp - currentLevelFloorXp) / span) * 100)));
  const rankTitle = getRankForLevel(level);
  return { level, rankTitle, currentLevelFloorXp, nextLevelXp, progressPercent };
}

export function getRankForLevel(level: number): string {
  for (const m of RANK_MILESTONES) {
    if (level >= m.minLevel) return m.rank;
  }
  return "Legal Intern";
}

// ============================================================================
// Alberta Communities Reference (Section 8)
// ============================================================================
export const ALBERTA_CITIES: Array<{
  name: string;
  lat: number;
  lng: number;
}> = [
  { name: "Calgary", lat: 51.0447, lng: -114.0719 },
  { name: "Edmonton", lat: 53.5461, lng: -113.4938 },
  { name: "Red Deer", lat: 52.2681, lng: -113.8112 },
  { name: "Lethbridge", lat: 49.6956, lng: -112.8451 },
  { name: "Medicine Hat", lat: 50.0405, lng: -110.6764 },
  { name: "Airdrie", lat: 51.2917, lng: -114.0144 },
  { name: "St. Albert", lat: 53.6305, lng: -113.6256 },
  { name: "Sherwood Park", lat: 53.5416, lng: -113.3187 },
  { name: "Grande Prairie", lat: 55.1707, lng: -118.7886 },
  { name: "Fort McMurray", lat: 56.7267, lng: -111.379 },
  { name: "Canmore", lat: 51.0884, lng: -115.3479 },
  { name: "Banff", lat: 51.1784, lng: -115.5708 },
];

export function resolveNearestAlbertaCity(lat: number | null, lng: number | null): string {
  if (lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) return "Alberta";
  // Rough Alberta bounds check
  if (lat < 48.8 || lat > 60.2 || lng < -120.2 || lng > -109.8) return "Outside Alberta";
  let best = "Alberta";
  let bestDist = Infinity;
  for (const city of ALBERTA_CITIES) {
    const d = Math.hypot(lat - city.lat, lng - city.lng);
    if (d < bestDist) {
      bestDist = d;
      best = city.name;
    }
  }
  return bestDist < 0.85 ? best : "Alberta";
}

// ============================================================================
// Seed Definitions (Written to Database & Configurable via Admin Dashboard)
// ============================================================================
export const DEFAULT_AD_CATEGORIES: Array<{
  slug: string;
  name: string;
  encounterType: EncounterType;
  rarity: Rarity;
  baseXp: number;
  baseCoins: number;
  description: string;
  sortOrder: number;
}> = [
  {
    slug: "bus_shelter",
    name: "Bus Shelter Advertisement",
    encounterType: "stationary",
    rarity: "common",
    baseXp: 100,
    baseCoins: 10,
    description: "Illuminated transit shelter panel spotted along Alberta commuter routes.",
    sortOrder: 1,
  },
  {
    slug: "bus_stop",
    name: "Bus Stop Advertisement",
    encounterType: "stationary",
    rarity: "common",
    baseXp: 100,
    baseCoins: 10,
    description: "Bench, poster, or pole-mounted sign at a local municipal bus stop.",
    sortOrder: 2,
  },
  {
    slug: "shopping_centre_ad",
    name: "Shopping Centre Advertisement",
    encounterType: "stationary",
    rarity: "common",
    baseXp: 120,
    baseCoins: 12,
    description: "Mall directory panel, atrium kiosk, or shopping centre concourse display.",
    sortOrder: 3,
  },
  {
    slug: "indoor_poster",
    name: "Indoor Poster",
    encounterType: "stationary",
    rarity: "common",
    baseXp: 100,
    baseCoins: 10,
    description: "Arena, recreation centre, or indoor walkway poster.",
    sortOrder: 4,
  },
  {
    slug: "bus_side",
    name: "Bus-Side Advertisement",
    encounterType: "roaming",
    rarity: "uncommon",
    baseXp: 200,
    baseCoins: 20,
    description: "King-size side banner cruising on Calgary Transit or ETS buses.",
    sortOrder: 5,
  },
  {
    slug: "bus_rear",
    name: "Bus-Rear Advertisement",
    encounterType: "roaming",
    rarity: "uncommon",
    baseXp: 200,
    baseCoins: 20,
    description: "Tail-end transit panel spotted while safely stationary.",
    sortOrder: 6,
  },
  {
    slug: "roadside_billboard",
    name: "Roadside Billboard",
    encounterType: "stationary",
    rarity: "rare",
    baseXp: 300,
    baseCoins: 30,
    description: "Classic highway or arterial roadside billboard across Alberta.",
    sortOrder: 7,
  },
  {
    slug: "building_ad",
    name: "Building Advertisement",
    encounterType: "stationary",
    rarity: "rare",
    baseXp: 350,
    baseCoins: 35,
    description: "Large-format exterior wall mural or building banner.",
    sortOrder: 8,
  },
  {
    slug: "train_lrt_ad",
    name: "Train / LRT Advertisement",
    encounterType: "roaming",
    rarity: "epic",
    baseXp: 425,
    baseCoins: 42,
    description: "Exterior panel or interior car card on Calgary CTrain or Edmonton LRT.",
    sortOrder: 9,
  },
  {
    slug: "digital_billboard",
    name: "Digital Billboard",
    encounterType: "stationary",
    rarity: "epic",
    baseXp: 450,
    baseCoins: 45,
    description: "High-brightness LED roadside or urban digital advertising screen.",
    sortOrder: 10,
  },
  {
    slug: "unusual_format",
    name: "Unusual Advertisement Format",
    encounterType: "stationary",
    rarity: "epic",
    baseXp: 500,
    baseCoins: 50,
    description: "Specialty placement such as rink boards, transit pillars, or unique signage.",
    sortOrder: 11,
  },
  {
    slug: "wrapped_bus",
    name: "Fully Wrapped Bus",
    encounterType: "roaming",
    rarity: "legendary",
    baseXp: 750,
    baseCoins: 75,
    description: "Full-body yellow-and-black transit wrap rolling through the city.",
    sortOrder: 12,
  },
  {
    slug: "wrapped_train",
    name: "Fully Wrapped Train",
    encounterType: "roaming",
    rarity: "mythical",
    baseXp: 1000,
    baseCoins: 100,
    description: "Mythical CTrain or Edmonton LRT car wrapped end-to-end.",
    sortOrder: 13,
  },
];

export const DEFAULT_CAMPAIGNS = [
  {
    slug: "heavy_hitters",
    name: "The Heavy Hitters in Injury Law",
    description: "Flagship bold yellow-and-black team billboard and transit campaign.",
  },
  {
    slug: "injury_law_team",
    name: "Injury Law Team Edition",
    description: "Full legal team portrait placement seen across Alberta corridors.",
  },
  {
    slug: "red_black_verdict",
    name: "Red & Black Verdict Edition",
    description: "Secondary red, white, and black high-contrast layout.",
  },
  {
    slug: "transit_justice",
    name: "Alberta Transit Justice",
    description: "Specialized municipal bus and LRT rail wrap campaign.",
  },
];

export const DEFAULT_COLLECTIBLES: Array<{
  slug: string;
  name: string;
  subtitle: string;
  categorySlug: string | null;
  campaignSlug: string | null;
  rarity: Rarity;
  flavorText: string;
  artMotif: string;
  sortOrder: number;
}> = [
  {
    slug: "the-original-james",
    name: "The Original James",
    subtitle: "Case File #001 • Classic Sighting",
    categorySlug: "bus_shelter",
    campaignSlug: "heavy_hitters",
    rarity: "common",
    flavorText: "Where every Alberta legend begins—spotted waiting safely at a prairie bus shelter.",
    artMotif: "scales",
    sortOrder: 1,
  },
  {
    slug: "bus-stop-james",
    name: "Bus Stop James",
    subtitle: "Case File #002 • Curbside Counsel",
    categorySlug: "bus_stop",
    campaignSlug: null,
    rarity: "common",
    flavorText: "Holding court on a municipal bench from Calgary to Grande Prairie.",
    artMotif: "bench",
    sortOrder: 2,
  },
  {
    slug: "concourse-james",
    name: "Concourse Counsel",
    subtitle: "Case File #003 • Indoor Edition",
    categorySlug: "indoor_poster",
    campaignSlug: null,
    rarity: "common",
    flavorText: "Indoor jurisdiction—spotted inside arenas, rec centres, and pedestrian walkways.",
    artMotif: "pillar",
    sortOrder: 3,
  },
  {
    slug: "mall-verdict-james",
    name: "Shopping Centre Counsel",
    subtitle: "Case File #004 • Atrium Display",
    categorySlug: "shopping_centre_ad",
    campaignSlug: "injury_law_team",
    rarity: "common",
    flavorText: "Holding court between the food court and the escalators at an Alberta mall.",
    artMotif: "pillar",
    sortOrder: 4,
  },
  {
    slug: "transit-james",
    name: "Transit James",
    subtitle: "Case File #005 • Roaming Cruiser",
    categorySlug: "bus_side",
    campaignSlug: "transit_justice",
    rarity: "uncommon",
    flavorText: "Forty feet of yellow-and-black authority rolling smoothly down 17th Ave or Jasper Ave.",
    artMotif: "bus",
    sortOrder: 5,
  },
  {
    slug: "tailgate-verdict",
    name: "Rear-View Verdict",
    subtitle: "Case File #006 • Bus-Rear Sighting",
    categorySlug: "bus_rear",
    campaignSlug: null,
    rarity: "uncommon",
    flavorText: "Caught safely from the sidewalk while the bus idled at a red light.",
    artMotif: "shield",
    sortOrder: 6,
  },
  {
    slug: "billboard-james",
    name: "Billboard James",
    subtitle: "Case File #007 • Arterial Authority",
    categorySlug: "roadside_billboard",
    campaignSlug: "heavy_hitters",
    rarity: "rare",
    flavorText: "Towering above Alberta traffic with unmistakable high-contrast typography.",
    artMotif: "billboard",
    sortOrder: 7,
  },
  {
    slug: "highway-james",
    name: "Highway James",
    subtitle: "Case File #008 • QEII Corridor",
    categorySlug: "building_ad",
    campaignSlug: "injury_law_team",
    rarity: "rare",
    flavorText: "Architectural scale litigation—impossible to miss across the city skyline.",
    artMotif: "building",
    sortOrder: 8,
  },
  {
    slug: "rail-counsel-james",
    name: "Rail Counsel James",
    subtitle: "Case File #009 • CTrain & LRT Panel",
    categorySlug: "train_lrt_ad",
    campaignSlug: "transit_justice",
    rarity: "epic",
    flavorText: "Gliding into the station platform along Calgary's Red/Blue Line or Edmonton's Capital Line.",
    artMotif: "train_crown",
    sortOrder: 9,
  },
  {
    slug: "digital-james",
    name: "Digital James",
    subtitle: "Case File #010 • LED Litigation",
    categorySlug: "digital_billboard",
    campaignSlug: null,
    rarity: "epic",
    flavorText: "Rotating on a 10-second LED loop—timing the shutter takes courtroom precision.",
    artMotif: "spark",
    sortOrder: 10,
  },
  {
    slug: "nighttime-james",
    name: "Nighttime James",
    subtitle: "Case File #011 • After-Hours Verdict",
    categorySlug: "unusual_format",
    campaignSlug: "red_black_verdict",
    rarity: "epic",
    flavorText: "Spotted in an unexpected venue or specialty display where nobody expected counsel.",
    artMotif: "moon_gavel",
    sortOrder: 11,
  },
  {
    slug: "legendary-bus-james",
    name: "Legendary Bus James",
    subtitle: "Case File #012 • Full-Body Wrap",
    categorySlug: "wrapped_bus",
    campaignSlug: "transit_justice",
    rarity: "legendary",
    flavorText: "Bumper-to-bumper heavy hitter energy. Every friend in the Law Firm will hear about this one.",
    artMotif: "crown_bus",
    sortOrder: 12,
  },
  {
    slug: "supreme-transit-james",
    name: "Supreme Transit James",
    subtitle: "Case File #013 • Mythical Rail Wrap",
    categorySlug: "wrapped_train",
    campaignSlug: "transit_justice",
    rarity: "mythical",
    flavorText: "The white whale of Alberta transit. A full-car CTrain or Edmonton LRT wrap.",
    artMotif: "train_crown",
    sortOrder: 13,
  },
  {
    slug: "the-golden-attorney",
    name: "The Golden Attorney",
    subtitle: "Case File #014 • Prestige Collectible",
    categorySlug: null,
    campaignSlug: null,
    rarity: "mythical",
    flavorText: "Awarded exclusively to collectors who capture at least 5 distinct advertisement categories.",
    artMotif: "golden_scales",
    sortOrder: 14,
  },
];

export const DEFAULT_ABILITIES = [
  {
    slug: "jamesd",
    name: "James'd",
    rarity: "common" as Rarity,
    effectType: "offense" as const,
    description: "Sends a playful virtual James notification to a consenting friend in your Law Firm.",
    cooldownMinutes: 5,
    coinCost: 25,
    active: true,
  },
  {
    slug: "objection",
    name: "Objection!",
    rarity: "common" as Rarity,
    effectType: "defense" as const,
    description: "Blocks an incoming virtual James notification before it scores.",
    cooldownMinutes: 5,
    coinCost: 25,
    active: true,
  },
  {
    slug: "counterclaim",
    name: "Counterclaim",
    rarity: "uncommon" as Rarity,
    effectType: "counter" as const,
    description: "Reverses an incoming virtual James straight back to the sender for bonus points.",
    cooldownMinutes: 15,
    coinCost: 50,
    active: true,
  },
  {
    slug: "double_damages",
    name: "Double Damages",
    rarity: "rare" as Rarity,
    effectType: "boost" as const,
    description: "Doubles the virtual James competitive score of your strike.",
    cooldownMinutes: 30,
    coinCost: 80,
    active: true,
  },
  {
    slug: "case_dismissed",
    name: "Case Dismissed",
    rarity: "rare" as Rarity,
    effectType: "cancel" as const,
    description: "Dismisses any incoming virtual effect cleanly with zero score conceded.",
    cooldownMinutes: 30,
    coinCost: 80,
    active: true,
  },
  {
    slug: "legal_immunity",
    name: "Legal Immunity",
    rarity: "epic" as Rarity,
    effectType: "shield" as const,
    description: "Grants temporary virtual immunity in your Law Firm for 6 hours.",
    cooldownMinutes: 180,
    coinCost: 140,
    active: true,
  },
  {
    slug: "class_action",
    name: "Class Action",
    rarity: "legendary" as Rarity,
    effectType: "aoe" as const,
    description: "Sends a virtual James simultaneously to all participating Law Firm members.",
    cooldownMinutes: 240,
    coinCost: 220,
    active: true,
  },
  {
    slug: "supreme_ruling",
    name: "Supreme Ruling",
    rarity: "mythical" as Rarity,
    effectType: "ultimate" as const,
    description: "Issues a landmark virtual verdict granting +50 competitive Virtual James score.",
    cooldownMinutes: 360,
    coinCost: 350,
    active: true,
  },
];

export const DEFAULT_ACHIEVEMENTS = [
  {
    slug: "first_offence",
    name: "First Offence",
    description: "Complete your first verified advertisement capture.",
    requirementType: "verified_captures",
    requirementTarget: 1,
    rarity: "common" as Rarity,
    rewardXp: 250,
    rewardCoins: 30,
    badgeIcon: "camera",
  },
  {
    slug: "public_transit_menace",
    name: "Public Transit Menace",
    description: "Collect 25 unique roaming transit advertisements.",
    requirementType: "roaming_captures",
    requirementTarget: 25,
    rarity: "epic" as Rarity,
    rewardXp: 750,
    rewardCoins: 100,
    badgeIcon: "bus",
  },
  {
    slug: "billboard_specialist",
    name: "Billboard Specialist",
    description: "Collect 10 unique roadside or digital billboards.",
    requirementType: "billboard_captures",
    requirementTarget: 10,
    rarity: "rare" as Rarity,
    rewardXp: 500,
    rewardCoins: 65,
    badgeIcon: "landmark",
  },
  {
    slug: "heavy_hitter",
    name: "Heavy Hitter",
    description: "Earn 10,000 lifetime XP.",
    requirementType: "lifetime_xp",
    requirementTarget: 10000,
    rarity: "epic" as Rarity,
    rewardXp: 500,
    rewardCoins: 100,
    badgeIcon: "zap",
  },
  {
    slug: "legal_legend",
    name: "Legal Legend",
    description: "Reach player level 50 (Supreme James).",
    requirementType: "level",
    requirementTarget: 50,
    rarity: "legendary" as Rarity,
    rewardXp: 1500,
    rewardCoins: 250,
    badgeIcon: "crown",
  },
  {
    slug: "objection_sustained",
    name: "Objection Sustained",
    description: "Successfully block 10 incoming virtual James interactions.",
    requirementType: "blocks_count",
    requirementTarget: 10,
    rarity: "rare" as Rarity,
    rewardXp: 400,
    rewardCoins: 60,
    badgeIcon: "shield",
  },
  {
    slug: "class_action",
    name: "Class Action",
    description: "Activate a Class Action ability in a Law Firm.",
    requirementType: "class_action_used",
    requirementTarget: 1,
    rarity: "legendary" as Rarity,
    rewardXp: 600,
    rewardCoins: 90,
    badgeIcon: "users",
  },
  {
    slug: "james_completionist",
    name: "James Completionist",
    description: "Unlock at least 10 unique Jamesdex collectibles.",
    requirementType: "collectibles_count",
    requirementTarget: 10,
    rarity: "legendary" as Rarity,
    rewardXp: 1000,
    rewardCoins: 200,
    badgeIcon: "book-open",
  },
  {
    slug: "founding_partner",
    name: "Founding Partner",
    description: "Found your own private Law Firm.",
    requirementType: "firms_created",
    requirementTarget: 1,
    rarity: "uncommon" as Rarity,
    rewardXp: 250,
    rewardCoins: 40,
    badgeIcon: "briefcase",
  },
  {
    slug: "alberta_explorer",
    name: "Alberta Explorer",
    description: "Verify captures across 3 or more Alberta communities.",
    requirementType: "distinct_cities",
    requirementTarget: 3,
    rarity: "rare" as Rarity,
    rewardXp: 500,
    rewardCoins: 75,
    badgeIcon: "map-pin",
  },
  {
    slug: "mythical_discovery",
    name: "Mythical Discovery",
    description: "Collect a Mythical Fully Wrapped Train advertisement.",
    requirementType: "mythical_captures",
    requirementTarget: 1,
    rarity: "mythical" as Rarity,
    rewardXp: 1000,
    rewardCoins: 150,
    badgeIcon: "sparkles",
  },
  {
    slug: "the_golden_james",
    name: "The Golden James",
    description: "Unlock The Golden Attorney prestige Jamesdex card.",
    requirementType: "golden_attorney",
    requirementTarget: 1,
    rarity: "mythical" as Rarity,
    rewardXp: 1000,
    rewardCoins: 200,
    badgeIcon: "award",
  },
  {
    slug: "repeat_customer",
    name: "Repeat Customer",
    description: "Collect 100 unique advertisements across Alberta.",
    requirementType: "unique_ads",
    requirementTarget: 100,
    rarity: "mythical" as Rarity,
    rewardXp: 2000,
    rewardCoins: 400,
    badgeIcon: "trophy",
  },
];

export const DEFAULT_CHALLENGES = [
  {
    slug: "daily_any_capture",
    title: "Daily Docket",
    description: "Capture any verified James advertisement while safely stationary.",
    cadence: "daily" as const,
    goalType: "verified_capture",
    goalTarget: 1,
    rewardXp: 150,
    rewardCoins: 20,
    rewardAbilitySlug: "jamesd",
  },
  {
    slug: "daily_use_ability",
    title: "Courtroom Banter",
    description: "Use a Virtual James or Objection! ability inside your Law Firm.",
    cadence: "daily" as const,
    goalType: "use_ability",
    goalTarget: 1,
    rewardXp: 100,
    rewardCoins: 15,
    rewardAbilitySlug: "objection",
  },
  {
    slug: "daily_new_category",
    title: "Fresh Precedent",
    description: "Collect a previously uncollected Jamesdex card or category.",
    cadence: "daily" as const,
    goalType: "new_collectible",
    goalTarget: 1,
    rewardXp: 200,
    rewardCoins: 30,
    rewardAbilitySlug: null,
  },
  {
    slug: "weekly_five_captures",
    title: "Heavy Hitter Week",
    description: "Capture 5 unique advertisements this week.",
    cadence: "weekly" as const,
    goalType: "verified_capture",
    goalTarget: 5,
    rewardXp: 600,
    rewardCoins: 80,
    rewardAbilitySlug: "double_damages",
  },
  {
    slug: "weekly_new_stationary",
    title: "Territory Scout",
    description: "Discover or reconfirm a stationary advertisement on the Alberta map.",
    cadence: "weekly" as const,
    goalType: "stationary_capture",
    goalTarget: 2,
    rewardXp: 400,
    rewardCoins: 55,
    rewardAbilitySlug: "counterclaim",
  },
  {
    slug: "weekly_xp_2000",
    title: "Billable Hours",
    description: "Earn 2,000 XP from verified hunts and milestones this week.",
    cadence: "weekly" as const,
    goalType: "xp_earned",
    goalTarget: 2000,
    rewardXp: 500,
    rewardCoins: 75,
    rewardAbilitySlug: "legal_immunity",
  },
];

export const DEFAULT_STORE_ITEMS: Array<{
  slug: string;
  name: string;
  category:
    | "ability"
    | "avatar"
    | "banner"
    | "card_frame"
    | "capture_effect"
    | "firm_emblem"
    | "title"
    | "map_marker";
  rarity: Rarity;
  priceCoins: number;
  description: string;
  metadata: Record<string, unknown>;
}> = [
  {
    slug: "ability_jamesd",
    name: "James'd Ability Pack",
    category: "ability",
    rarity: "common",
    priceCoins: 25,
    description: "Adds +1 James'd virtual ability to your courtroom inventory.",
    metadata: { abilitySlug: "jamesd", quantity: 1 },
  },
  {
    slug: "ability_objection",
    name: "Objection! Defense Card",
    category: "ability",
    rarity: "common",
    priceCoins: 25,
    description: "Adds +1 Objection! block ability to deflect an incoming James.",
    metadata: { abilitySlug: "objection", quantity: 1 },
  },
  {
    slug: "ability_counterclaim",
    name: "Counterclaim Filing",
    category: "ability",
    rarity: "uncommon",
    priceCoins: 50,
    description: "Adds +1 Counterclaim ability to reverse an incoming strike.",
    metadata: { abilitySlug: "counterclaim", quantity: 1 },
  },
  {
    slug: "ability_double_damages",
    name: "Double Damages Multiplier",
    category: "ability",
    rarity: "rare",
    priceCoins: 80,
    description: "Adds +1 Double Damages boost ability.",
    metadata: { abilitySlug: "double_damages", quantity: 1 },
  },
  {
    slug: "ability_legal_immunity",
    name: "Legal Immunity Writ",
    category: "ability",
    rarity: "epic",
    priceCoins: 140,
    description: "Adds +1 Legal Immunity shield for 6 hours of virtual protection.",
    metadata: { abilitySlug: "legal_immunity", quantity: 1 },
  },
  {
    slug: "ability_class_action",
    name: "Class Action Summons",
    category: "ability",
    rarity: "legendary",
    priceCoins: 220,
    description: "Adds +1 Legendary Class Action ability affecting the entire Law Firm.",
    metadata: { abilitySlug: "class_action", quantity: 1 },
  },
  {
    slug: "avatar_brass_scales",
    name: "Brass Scales Emblem",
    category: "avatar",
    rarity: "uncommon",
    priceCoins: 60,
    description: "Clean gold-on-obsidian scales profile emblem.",
    metadata: { avatarId: "brass_scales" },
  },
  {
    slug: "avatar_supreme_gavel",
    name: "Supreme Gavel Crest",
    category: "avatar",
    rarity: "epic",
    priceCoins: 150,
    description: "High-contrast verdict gavel avatar badge.",
    metadata: { avatarId: "supreme_gavel" },
  },
  {
    slug: "banner_qe2_sunset",
    name: "QEII Corridor Banner",
    category: "banner",
    rarity: "rare",
    priceCoins: 90,
    description: "Alberta highway horizon profile banner.",
    metadata: { bannerId: "qe2_sunset" },
  },
  {
    slug: "frame_verdict_gold",
    name: "Gold Verdict Card Frame",
    category: "card_frame",
    rarity: "legendary",
    priceCoins: 200,
    description: "Precision metallic gold border for your Jamesdex showcase.",
    metadata: { cardFrameId: "verdict_gold" },
  },
  {
    slug: "effect_gavel_slam",
    name: "Gavel Slam Reveal",
    category: "capture_effect",
    rarity: "rare",
    priceCoins: 110,
    description: "Kinetic gavel stamp celebration upon verified captures.",
    metadata: { captureEffectId: "gavel_slam" },
  },
  {
    slug: "emblem_heavy_shield",
    name: "Heavy Hitters Shield",
    category: "firm_emblem",
    rarity: "epic",
    priceCoins: 160,
    description: "Prestige Law Firm crest unlockable for your group.",
    metadata: { emblemId: "heavy_shield" },
  },
  {
    slug: "title_heavy_hitter",
    name: "Title: Certified Heavy Hitter",
    category: "title",
    rarity: "rare",
    priceCoins: 120,
    description: "Display 'Certified Heavy Hitter' beneath your name on Law Firm leaderboards.",
    metadata: { titleId: "certified_heavy_hitter" },
  },
  {
    slug: "marker_gold_pillar",
    name: "Courthouse Pillar Pin",
    category: "map_marker",
    rarity: "uncommon",
    priceCoins: 75,
    description: "Custom gold courthouse marker styling for your claimed territories.",
    metadata: { mapMarkerId: "gold_pillar" },
  },
];

export const BINGO_SQUARE_POOL: Array<{ label: string; ruleType: string }> = [
  { label: "Bus James", ruleType: "roaming_bus" },
  { label: "Bus Stop James", ruleType: "bus_stop_or_shelter" },
  { label: "Billboard James", ruleType: "billboard" },
  { label: "Digital James", ruleType: "digital_billboard" },
  { label: "Rare+ James", ruleType: "rare_or_higher" },
  { label: "New James", ruleType: "new_discovery" },
  { label: "Uncollected Card", ruleType: "new_collectible" },
  { label: "Stationary Spot", ruleType: "stationary" },
  { label: "Legendary+ James", ruleType: "legendary_or_higher" },
  { label: "Indoor / Specialty", ruleType: "indoor_or_unusual" },
];

export const BINGO_LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export const DEFAULT_SPECIAL_EVENTS = [
  {
    slug: "the_alberta_hunt_launch",
    name: "The Alberta Hunt",
    description: "Bonus +25% XP on all verified Alberta captures and new Law Firm discoveries.",
    xpMultiplier: 1.25,
    coinMultiplier: 1.25,
    active: true,
  },
];
