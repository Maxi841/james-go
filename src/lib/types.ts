export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythical";
export type EncounterType = "stationary" | "roaming";
export type VerificationStatus = "pending" | "verified" | "manual_review" | "rejected";
export type DuplicateClassification =
  | "global_first"
  | "firm_first"
  | "personal_first"
  | "repeat_encounter"
  | "blocked_duplicate";

export type UserRole = "player" | "admin";

export interface UserProfile {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarId: string;
  bannerId: string;
  cardFrameId: string;
  captureEffectId: string;
  mapMarkerId: string;
  titleId: string;
  role: UserRole;
  level: number;
  rankTitle: string;
  lifetimeXp: number;
  nextLevelXp: number;
  currentLevelFloorXp: number;
  jamesCoins: number;
  safetyAcknowledgedAt: string | null;
  isDemo: boolean;
  createdAt: string;
}

export interface PlayerPreferences {
  userId: string;
  theme: "light" | "dark" | "system";
  locationSharingEnabled: boolean;
  hapticsEnabled: boolean;
  allowVirtualJames: boolean;
  allowPushNotifications: boolean;
  notifyJamesd: boolean;
  notifyGroupActivity: boolean;
  notifyTerritories: boolean;
  aiDisclosureAcceptedAt: string | null;
}

export interface AdCategory {
  id: string;
  slug: string;
  name: string;
  encounterType: EncounterType;
  rarity: Rarity;
  baseXp: number;
  baseCoins: number;
  description: string;
  active: boolean;
  sortOrder: number;
}

export interface AdCampaign {
  id: string;
  slug: string;
  name: string;
  description: string;
  active: boolean;
}

export interface AdvertisementRecord {
  id: string;
  categorySlug: string;
  categoryName: string;
  rarity: Rarity;
  campaignSlug: string | null;
  campaignName: string | null;
  encounterType: EncounterType;
  title: string;
  city: string;
  approxLat: number | null;
  approxLng: number | null;
  firstDiscoveredBy: string | null;
  firstDiscoveredByName?: string | null;
  firstDiscoveredFirmId: string | null;
  firstDiscoveredAt: string;
  lastConfirmedAt: string;
  confirmationCount: number;
  removalReportsCount: number;
  status: "active" | "stale" | "removed";
  thumbnailUrl: string | null;
  isDemo: boolean;
  territoryOwnerId?: string | null;
  territoryOwnerName?: string | null;
  territoryClaimedAt?: string | null;
  territoryExpiresAt?: string | null;
  territoryInfluence?: number | null;
  collectedByUser?: boolean;
}

export interface CollectibleCard {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  categorySlug: string | null;
  campaignSlug: string | null;
  rarity: Rarity;
  flavorText: string;
  artMotif: string;
  collected: boolean;
  captureCount: number;
  firstDiscoveredAt: string | null;
  lastCapturedAt: string | null;
}

export interface AbilityDefinition {
  slug: string;
  name: string;
  rarity: Rarity;
  effectType: "offense" | "defense" | "counter" | "boost" | "cancel" | "shield" | "aoe" | "ultimate";
  description: string;
  cooldownMinutes: number;
  coinCost: number;
  active: boolean;
}

export interface InventoryItem {
  abilitySlug: string;
  quantity: number;
  lastUsedAt: string | null;
  definition: AbilityDefinition;
}

export interface LawFirm {
  id: string;
  name: string;
  description: string;
  emblemId: string;
  createdBy: string;
  territoryEnabled: boolean;
  isDemo: boolean;
  createdAt: string;
  memberRole?: "partner" | "member";
  memberCount?: number;
  inviteCode?: string | null;
}

export interface LawFirmMember {
  userId: string;
  username: string;
  displayName: string;
  avatarId: string;
  titleId: string;
  role: "partner" | "member";
  level: number;
  rankTitle: string;
  lifetimeXp: number;
  muted: boolean;
  participateVirtualJames: boolean;
  joinedAt: string;
}

export interface MultiplayerInteraction {
  id: string;
  firmId: string;
  actorId: string;
  actorName: string;
  targetId: string | null;
  targetName: string | null;
  abilitySlug: string;
  abilityName: string;
  abilityRarity: Rarity;
  status: "active" | "blocked" | "countered" | "dismissed" | "resolved";
  counterAbilitySlug: string | null;
  pointsDelta: number;
  message: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface CaptureOutcome {
  captureId: string;
  verificationStatus: VerificationStatus;
  provider: "gemini" | "manual";
  confidence: number;
  reason: string;
  advertisementType: string | null;
  advertisementName: string | null;
  encounterType: EncounterType | null;
  rarity: Rarity | null;
  campaignVariant: string | null;
  duplicateClassification: DuplicateClassification;
  xpAwarded: number;
  xpBreakdown: Array<{ label: string; amount: number }>;
  coinsAwarded: number;
  abilityAwarded: AbilityDefinition | null;
  unlockedCollectible: CollectibleCard | null;
  isNewCollectible: boolean;
  leveledUp: boolean;
  newLevel: number;
  newRankTitle: string;
  territoryClaimed: boolean;
  unlockedAchievements: Array<{ slug: string; name: string; rewardXp: number; rewardCoins: number }>;
  completedChallenges: Array<{ slug: string; title: string; rewardXp: number; rewardCoins: number }>;
  bingoLinesCompleted: number;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface StoreItem {
  id: string;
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
  owned: boolean;
}

export interface BingoSquare {
  index: number;
  label: string;
  ruleType: string;
  completed: boolean;
  completedAt: string | null;
}

export interface BingoBoard {
  id: string;
  weekKey: string;
  squares: BingoSquare[];
  completedLines: number[][];
  fullBoardCompletedAt: string | null;
}
