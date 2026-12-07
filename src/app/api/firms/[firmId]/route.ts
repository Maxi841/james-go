import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireAuth } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";
import { calculateLevelFromXp } from "@/lib/game-config";
import { generateInviteCode } from "@/lib/utils";

const FirmActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("regenerate_invite") }),
  z.object({ action: z.literal("remove_member"), targetUserId: z.string() }),
  z.object({
    action: z.literal("update_settings"),
    name: z.string().min(3).max(48).optional(),
    description: z.string().max(200).optional(),
    territoryEnabled: z.boolean().optional(),
  }),
  z.object({ action: z.literal("toggle_participation"), participateVirtualJames: z.boolean() }),
  z.object({
    action: z.literal("block_or_mute"),
    targetUserId: z.string(),
    status: z.enum(["accepted", "blocked"]),
    muted: z.boolean(),
  }),
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ firmId: string }> }
) {
  try {
    const user = await requireAuth();
    const { firmId } = await context.params;
    const sb = getAdminDb();

    const { data: membership } = await sb
      .from("law_firm_memberships")
      .select("role, participate_virtual_james")
      .eq("firm_id", firmId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!membership && user.role !== "admin") {
      return NextResponse.json({ error: "Access denied to this private Law Firm." }, { status: 403 });
    }

    const { data: firm } = await sb.from("law_firms").select("*").eq("id", firmId).maybeSingle();
    if (!firm) {
      return NextResponse.json({ error: "Law Firm not found." }, { status: 404 });
    }

    const [inviteRes, membersRes, friendsRes, activityRes, seasonsRes, verifiedFirmRes, totalCatsRes] =
      await Promise.all([
        membership?.role === "partner" || user.role === "admin"
          ? sb
              .from("invitation_codes")
              .select("code")
              .eq("firm_id", firmId)
              .is("revoked_at", null)
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        sb
          .from("law_firm_memberships")
          .select("user_id, role, muted, participate_virtual_james, joined_at, profiles(*)")
          .eq("firm_id", firmId),
        sb.from("friend_relationships").select("friend_id, status, muted").eq("user_id", user.id),
        sb
          .from("capture_submissions")
          .select(
            "id, created_at, verified_at, city, xp_awarded, duplicate_classification, profiles:user_id(display_name, username), advertisements(advertisement_categories(name, rarity, encounter_type))"
          )
          .eq("firm_id", firmId)
          .eq("verification_status", "verified")
          .order("verified_at", { ascending: false })
          .limit(20),
        sb.from("territory_seasons").select("*").order("season_number", { ascending: false }).limit(5),
        sb
          .from("capture_submissions")
          .select("advertisement_id, city, xp_awarded, advertisements(category_id)")
          .eq("firm_id", firmId)
          .eq("verification_status", "verified"),
        sb.from("advertisement_categories").select("id", { count: "exact", head: true }).eq("active", true),
      ]);

    const friendMap = new Map((friendsRes.data || []).map((f) => [f.friend_id as string, f]));
    const members = [];

    for (const m of (membersRes.data || []) as Array<Record<string, unknown>>) {
      const p = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as Record<string, unknown> | null;
      if (!p || p.deleted_at) continue;
      const uid = String(m.user_id);
      const calc = calculateLevelFromXp(Number(p.lifetime_xp || 0));

      const [{ data: uAds }, { count: jCount }] = await Promise.all([
        sb
          .from("capture_submissions")
          .select("advertisement_id")
          .eq("user_id", uid)
          .eq("verification_status", "verified")
          .not("advertisement_id", "is", null),
        sb.from("player_collections").select("id", { count: "exact", head: true }).eq("user_id", uid),
      ]);

      const uniqueAds = new Set((uAds || []).map((x) => x.advertisement_id as string)).size;
      const fr = friendMap.get(uid);
      members.push({
        userId: uid,
        username: String(p.username),
        displayName: String(p.display_name),
        avatarId: String(p.avatar_id || "gavel_gold"),
        titleId: String(p.title_id || "legal_intern"),
        role: m.role as "partner" | "member",
        level: calc.level,
        rankTitle: calc.rankTitle,
        lifetimeXp: Number(p.lifetime_xp || 0),
        uniqueAds,
        jamesdexCount: jCount || 0,
        muted: Boolean(fr?.muted),
        blocked: fr?.status === "blocked",
        participateVirtualJames: Boolean(m.participate_virtual_james),
        joinedAt: String(m.joined_at),
      });
    }
    members.sort((a, b) => b.lifetimeXp - a.lifetimeXp);

    const activity = ((activityRes.data || []) as Array<Record<string, unknown>>).map((row) => {
      const prof = (Array.isArray(row.profiles) ? row.profiles[0] : row.profiles) as {
        display_name?: string;
        username?: string;
      } | null;
      const adObj = (Array.isArray(row.advertisements) ? row.advertisements[0] : row.advertisements) as {
        advertisement_categories?: { name?: string; rarity?: string; encounter_type?: string } | Array<{ name?: string; rarity?: string; encounter_type?: string }>;
      } | null;
      const cat = Array.isArray(adObj?.advertisement_categories)
        ? adObj?.advertisement_categories[0]
        : adObj?.advertisement_categories;
      return {
        id: row.id,
        created_at: row.created_at,
        verified_at: row.verified_at,
        city: row.city,
        xp_awarded: row.xp_awarded,
        duplicate_classification: row.duplicate_classification,
        display_name: prof?.display_name || "Player",
        username: prof?.username || "player",
        category_name: cat?.name || "Advertisement",
        rarity: cat?.rarity || "common",
        encounter_type: cat?.encounter_type || "stationary",
      };
    });

    const pastSeasons = seasonsRes.data || [];
    const activeSeason = pastSeasons.find((s) => s.status === "active") || null;

    let territories: Array<Record<string, unknown>> = [];
    if (activeSeason) {
      const { data: tRows } = await sb
        .from("territory_claims")
        .select(
          "*, advertisements(title, city, advertisement_categories(name, rarity)), profiles:owner_user_id(display_name)"
        )
        .eq("firm_id", firmId)
        .eq("season_id", activeSeason.id)
        .eq("active", true)
        .order("influence_value", { ascending: false });

      territories = ((tRows || []) as Array<Record<string, unknown>>).map((t) => {
        const adObj = (Array.isArray(t.advertisements) ? t.advertisements[0] : t.advertisements) as {
          title?: string;
          city?: string;
          advertisement_categories?: { name?: string; rarity?: string } | Array<{ name?: string; rarity?: string }>;
        } | null;
        const cat = Array.isArray(adObj?.advertisement_categories)
          ? adObj?.advertisement_categories[0]
          : adObj?.advertisement_categories;
        const owner = (Array.isArray(t.profiles) ? t.profiles[0] : t.profiles) as { display_name?: string } | null;
        return {
          ...t,
          ad_title: adObj?.title || "Stationary Ad",
          city: adObj?.city || "Alberta",
          category_name: cat?.name || "Advertisement",
          rarity: cat?.rarity || "common",
          owner_name: owner?.display_name || "Member",
        };
      });
    }

    const verifiedFirm = (verifiedFirmRes.data || []) as Array<Record<string, unknown>>;
    const uniqueAdSet = new Set<string>();
    const citySet = new Set<string>();
    const catSet = new Set<string>();
    let totalXp = 0;

    for (const v of verifiedFirm) {
      if (v.advertisement_id) uniqueAdSet.add(String(v.advertisement_id));
      if (v.city && v.city !== "Alberta") citySet.add(String(v.city));
      totalXp += Number(v.xp_awarded || 0);
      const adObj = (Array.isArray(v.advertisements) ? v.advertisements[0] : v.advertisements) as {
        category_id?: string;
      } | null;
      if (adObj?.category_id) catSet.add(adObj.category_id);
    }

    const totalActiveCategories = Math.max(1, totalCatsRes.count || 13);
    const halfCats = Math.ceil(totalActiveCategories / 2);

    const groupMilestones = [
      {
        slug: "firm_first_case",
        title: "First Firm Exhibit",
        description: "Verify 1 advertisement inside this Law Firm.",
        progress: Math.min(1, verifiedFirm.length),
        target: 1,
        unlocked: verifiedFirm.length >= 1,
      },
      {
        slug: "firm_ten_captures",
        title: "Full Docket",
        description: "Collect 10 verified captures as a Law Firm.",
        progress: Math.min(10, verifiedFirm.length),
        target: 10,
        unlocked: verifiedFirm.length >= 10,
      },
      {
        slug: "firm_alberta_trio",
        title: "Alberta Jurisdiction",
        description: "Log verified sightings across 3 Alberta communities.",
        progress: Math.min(3, citySet.size),
        target: 3,
        unlocked: citySet.size >= 3,
      },
      {
        slug: "firm_shared_dex",
        title: "Shared Exhibit Vault",
        description: `Collect half of all advertisement categories collectively (${halfCats} categories).`,
        progress: Math.min(halfCats, catSet.size),
        target: halfCats,
        unlocked: catSet.size >= halfCats,
      },
    ];

    return NextResponse.json({
      firm: {
        id: firm.id,
        name: firm.name,
        description: firm.description,
        emblemId: firm.emblem_id,
        createdBy: firm.created_by,
        territoryEnabled: Boolean(firm.territory_enabled),
        createdAt: firm.created_at,
        memberRole: membership?.role || "member",
        participateVirtualJames: Boolean(membership?.participate_virtual_james ?? true),
        inviteCode: inviteRes.data?.code ?? null,
      },
      members,
      activity,
      season: activeSeason,
      pastSeasons,
      territories,
      firmStats: {
        total_captures: verifiedFirm.length,
        unique_ads: uniqueAdSet.size,
        distinct_cities: citySet.size,
        total_xp: totalXp,
      },
      groupMilestones,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[firm GET]", err);
    return NextResponse.json({ error: "Failed to load Law Firm." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ firmId: string }> }
) {
  try {
    const user = await requireAuth();
    const { firmId } = await context.params;
    const body = await request.json();
    const parsed = FirmActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid firm action." }, { status: 400 });
    }

    const sb = getAdminDb();
    const { data: membership } = await sb
      .from("law_firm_memberships")
      .select("role")
      .eq("firm_id", firmId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!membership && user.role !== "admin") {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    const action = parsed.data;
    if (action.action === "toggle_participation") {
      await sb
        .from("law_firm_memberships")
        .update({ participate_virtual_james: action.participateVirtualJames })
        .eq("firm_id", firmId)
        .eq("user_id", user.id);
      return NextResponse.json({ ok: true });
    }

    if (action.action === "block_or_mute") {
      await sb.from("friend_relationships").upsert(
        {
          user_id: user.id,
          friend_id: action.targetUserId,
          status: action.status,
          muted: action.muted,
        },
        { onConflict: "user_id,friend_id" }
      );
      return NextResponse.json({ ok: true });
    }

    if (membership?.role !== "partner" && user.role !== "admin") {
      return NextResponse.json({ error: "Only Law Firm Partners can perform this action." }, { status: 403 });
    }

    if (action.action === "regenerate_invite") {
      const nextCode = generateInviteCode();
      await sb
        .from("invitation_codes")
        .update({ revoked_at: new Date().toISOString() })
        .eq("firm_id", firmId)
        .is("revoked_at", null);
      await sb.from("invitation_codes").insert({
        firm_id: firmId,
        code: nextCode,
        created_by: user.id,
      });
      return NextResponse.json({ inviteCode: nextCode });
    }

    if (action.action === "remove_member") {
      if (action.targetUserId === user.id) {
        return NextResponse.json({ error: "Partners cannot remove themselves." }, { status: 400 });
      }
      await sb
        .from("law_firm_memberships")
        .delete()
        .eq("firm_id", firmId)
        .eq("user_id", action.targetUserId);
      return NextResponse.json({ ok: true });
    }

    if (action.action === "update_settings") {
      const updates: Record<string, unknown> = {};
      if (action.name) updates.name = action.name.trim();
      if (action.description !== undefined) updates.description = action.description.trim();
      if (action.territoryEnabled !== undefined) updates.territory_enabled = action.territoryEnabled;
      if (Object.keys(updates).length > 0) {
        await sb.from("law_firms").update(updates).eq("id", firmId);
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Firm update failed." }, { status: 500 });
  }
}
