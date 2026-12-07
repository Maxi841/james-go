import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, getUserPreferences, mapProfileRow, requireAuth, type ProfileRow } from "@/lib/auth";
import { getAdminDb, logAudit } from "@/lib/db";
import { createSupabaseServerAuthClient } from "@/lib/supabase";
import { deleteStoredPhotos } from "@/lib/image-processing";

const UpdateProfileSchema = z.object({
  displayName: z.string().min(2).max(40).optional(),
  acknowledgeSafety: z.boolean().optional(),
  acceptAiDisclosure: z.boolean().optional(),
  equip: z
    .object({
      avatarId: z.string().max(40).optional(),
      bannerId: z.string().max(40).optional(),
      cardFrameId: z.string().max(40).optional(),
      captureEffectId: z.string().max(40).optional(),
      mapMarkerId: z.string().max(40).optional(),
      titleId: z.string().max(40).optional(),
    })
    .optional(),
  preferences: z
    .object({
      theme: z.enum(["light", "dark", "system"]).optional(),
      locationSharingEnabled: z.boolean().optional(),
      hapticsEnabled: z.boolean().optional(),
      allowVirtualJames: z.boolean().optional(),
      allowPushNotifications: z.boolean().optional(),
      notifyJamesd: z.boolean().optional(),
      notifyGroupActivity: z.boolean().optional(),
      notifyTerritories: z.boolean().optional(),
    })
    .optional(),
});

export async function PATCH(request: Request) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = UpdateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid update payload." }, { status: 400 });
    }

    const sb = getAdminDb();
    const data = parsed.data;
    const nowIso = new Date().toISOString();

    const profileUpdates: Record<string, unknown> = { updated_at: nowIso };
    if (data.displayName) profileUpdates.display_name = data.displayName.trim();
    if (data.acknowledgeSafety) profileUpdates.safety_acknowledged_at = nowIso;
    if (data.equip) {
      if (data.equip.avatarId) profileUpdates.avatar_id = data.equip.avatarId;
      if (data.equip.bannerId) profileUpdates.banner_id = data.equip.bannerId;
      if (data.equip.cardFrameId) profileUpdates.card_frame_id = data.equip.cardFrameId;
      if (data.equip.captureEffectId) profileUpdates.capture_effect_id = data.equip.captureEffectId;
      if (data.equip.mapMarkerId) profileUpdates.map_marker_id = data.equip.mapMarkerId;
      if (data.equip.titleId) profileUpdates.title_id = data.equip.titleId;
    }

    if (Object.keys(profileUpdates).length > 1) {
      await sb.from("profiles").update(profileUpdates).eq("id", user.id);
    }

    if (data.preferences || data.acceptAiDisclosure) {
      const prefUpdates: Record<string, unknown> = { user_id: user.id, updated_at: nowIso };
      const p = data.preferences || {};
      if (p.theme !== undefined) prefUpdates.theme = p.theme;
      if (p.locationSharingEnabled !== undefined) prefUpdates.location_sharing_enabled = p.locationSharingEnabled;
      if (p.hapticsEnabled !== undefined) prefUpdates.haptics_enabled = p.hapticsEnabled;
      if (p.allowVirtualJames !== undefined) prefUpdates.allow_virtual_james = p.allowVirtualJames;
      if (p.allowPushNotifications !== undefined) prefUpdates.allow_push_notifications = p.allowPushNotifications;
      if (p.notifyJamesd !== undefined) prefUpdates.notify_jamesd = p.notifyJamesd;
      if (p.notifyGroupActivity !== undefined) prefUpdates.notify_group_activity = p.notifyGroupActivity;
      if (p.notifyTerritories !== undefined) prefUpdates.notify_territories = p.notifyTerritories;
      if (data.acceptAiDisclosure) prefUpdates.ai_disclosure_accepted_at = nowIso;

      await sb.from("player_preferences").upsert(prefUpdates, { onConflict: "user_id" });
    }

    const { data: updated } = await sb.from("profiles").select("*").eq("id", user.id).single();
    return NextResponse.json({
      user: mapProfileRow(updated as ProfileRow),
      preferences: await getUserPreferences(user.id),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update profile." }, { status: 500 });
  }
}

/**
 * Permanent Account & Photograph Deletion (Section 22):
 * Deletes all uploaded photos from Supabase Storage, transfers/removes owned Law Firms,
 * revokes Auth session, and deletes user from auth.users (cascades through PostgreSQL).
 */
export async function DELETE() {
  try {
    const user = await requireAuth();
    const sb = getAdminDb();

    const { data: photos } = await sb
      .from("capture_submissions")
      .select("photo_path, thumbnail_path")
      .eq("user_id", user.id);

    const toRemove: string[] = [];
    for (const p of photos || []) {
      if (p.photo_path) toRemove.push(p.photo_path);
      if (p.thumbnail_path) toRemove.push(p.thumbnail_path);
    }
    await deleteStoredPhotos(toRemove);

    const { data: ownedFirms } = await sb.from("law_firms").select("id").eq("created_by", user.id);
    for (const f of ownedFirms || []) {
      const { data: nextMember } = await sb
        .from("law_firm_memberships")
        .select("user_id")
        .eq("firm_id", f.id)
        .neq("user_id", user.id)
        .limit(1)
        .maybeSingle();

      if (nextMember) {
        await sb.from("law_firms").update({ created_by: nextMember.user_id }).eq("id", f.id);
        await sb
          .from("law_firm_memberships")
          .update({ role: "partner" })
          .eq("firm_id", f.id)
          .eq("user_id", nextMember.user_id);
      } else {
        await sb.from("law_firms").delete().eq("id", f.id);
      }
    }

    await logAudit(null, "account_deleted", "profile", user.id, { photosDeleted: toRemove.length });

    // Sign out session cookies first (security best practice: revoke before deleting user)
    try {
      const serverAuth = await createSupabaseServerAuthClient();
      await serverAuth.auth.signOut();
    } catch {
      // ignore
    }

    const { error: delErr } = await sb.auth.admin.deleteUser(user.id);
    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true, photosDeleted: toRemove.length });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to delete account." }, { status: 500 });
  }
}
