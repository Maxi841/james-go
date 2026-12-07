import { createSupabaseServerAuthClient, getSupabaseAdminClient } from "./supabase";
import { calculateLevelFromXp } from "./game-config";
import type { UserProfile, PlayerPreferences } from "./types";

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export interface ProfileRow {
  id: string;
  email: string;
  username: string;
  display_name: string;
  avatar_id: string;
  banner_id: string;
  card_frame_id: string;
  capture_effect_id: string;
  map_marker_id: string;
  title_id: string;
  role: string;
  level: number;
  lifetime_xp: number;
  james_coins: number;
  safety_acknowledged_at: string | null;
  is_demo: boolean;
  deleted_at: string | null;
  created_at: string;
}

export function mapProfileRow(row: ProfileRow): UserProfile {
  const calc = calculateLevelFromXp(row.lifetime_xp);
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    displayName: row.display_name,
    avatarId: row.avatar_id,
    bannerId: row.banner_id,
    cardFrameId: row.card_frame_id,
    captureEffectId: row.capture_effect_id,
    mapMarkerId: row.map_marker_id,
    titleId: row.title_id,
    role: row.role === "admin" ? "admin" : "player",
    level: calc.level,
    rankTitle: calc.rankTitle,
    lifetimeXp: row.lifetime_xp,
    nextLevelXp: calc.nextLevelXp,
    currentLevelFloorXp: calc.currentLevelFloorXp,
    jamesCoins: row.james_coins,
    safetyAcknowledgedAt: row.safety_acknowledged_at,
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at,
  };
}

/**
 * Verifies the user's Supabase Auth JWT server-side via supabase.auth.getUser()
 * (never trusts unverified client cookies or getSession()) and loads their profile.
 */
export async function getSessionUser(): Promise<UserProfile | null> {
  try {
    const authClient = await createSupabaseServerAuthClient();
    const {
      data: { user },
      error,
    } = await authClient.auth.getUser();
    if (error || !user) return null;

    const admin = getSupabaseAdminClient();
    const { data: row } = await admin
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!row) return null;
    return mapProfileRow(row as ProfileRow);
  } catch {
    return null;
  }
}

export async function requireAuth(): Promise<UserProfile> {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthError("Authentication required", 401);
  }
  return user;
}

export async function requireAdmin(): Promise<UserProfile> {
  const user = await requireAuth();
  if (user.role !== "admin") {
    throw new AuthError("Administrator privileges required", 403);
  }
  return user;
}

export async function getUserPreferences(userId: string): Promise<PlayerPreferences> {
  const admin = getSupabaseAdminClient();
  const { data: row } = await admin
    .from("player_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (!row) {
    await admin.from("player_preferences").upsert({ user_id: userId }, { onConflict: "user_id" });
    return {
      userId,
      theme: "dark",
      locationSharingEnabled: false,
      hapticsEnabled: true,
      allowVirtualJames: true,
      allowPushNotifications: false,
      notifyJamesd: true,
      notifyGroupActivity: true,
      notifyTerritories: true,
      aiDisclosureAcceptedAt: null,
    };
  }

  return {
    userId: row.user_id,
    theme: row.theme === "light" || row.theme === "dark" ? row.theme : "system",
    locationSharingEnabled: Boolean(row.location_sharing_enabled),
    hapticsEnabled: Boolean(row.haptics_enabled),
    allowVirtualJames: Boolean(row.allow_virtual_james),
    allowPushNotifications: Boolean(row.allow_push_notifications),
    notifyJamesd: Boolean(row.notify_jamesd),
    notifyGroupActivity: Boolean(row.notify_group_activity),
    notifyTerritories: Boolean(row.notify_territories),
    aiDisclosureAcceptedAt: row.ai_disclosure_accepted_at,
  };
}
