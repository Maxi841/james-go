import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireAuth } from "@/lib/auth";
import { getAdminDb, getSetting } from "@/lib/db";
import { evaluateAchievements, updateChallengeProgress } from "@/lib/game-engine";
import { DEMO_INTERACTIONS, DEMO_INVENTORY, isDemoModeAllowed } from "@/lib/demo-data";

const UseAbilitySchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("use"),
    firmId: z.string(),
    abilitySlug: z.enum(["jamesd", "double_damages", "legal_immunity", "class_action", "supreme_ruling"]),
    targetUserId: z.string().nullable().optional(),
    note: z.string().max(140).optional().default(""),
  }),
  z.object({
    mode: z.literal("defend"),
    interactionId: z.string(),
    abilitySlug: z.enum(["objection", "counterclaim", "case_dismissed"]),
  }),
]);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get("demo") === "true" && isDemoModeAllowed()) {
    return NextResponse.json({
      inventory: DEMO_INVENTORY,
      interactions: DEMO_INTERACTIONS,
      immunityExpiresAt: null,
      rivalryStats: [
        { rivalName: "Jordan Patel", sent: 4, received: 5, blocked: 2 },
        { rivalName: "Priya Grewal", sent: 3, received: 2, blocked: 1 },
      ],
      isDemo: true,
    });
  }

  try {
    const user = await requireAuth();
    const firmId = searchParams.get("firmId");
    const sb = getAdminDb();

    let activeFirmId = firmId;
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

    const nowIso = new Date().toISOString();
    const [defsRes, invRes, immRes, intRes, firmMembersRes] = await Promise.all([
      sb.from("ability_definitions").select("*").eq("active", true).order("coin_cost", { ascending: true }),
      sb.from("player_inventories").select("*").eq("user_id", user.id),
      sb
        .from("player_immunity")
        .select("expires_at")
        .eq("user_id", user.id)
        .gt("expires_at", nowIso)
        .maybeSingle(),
      activeFirmId
        ? sb
            .from("multiplayer_interactions")
            .select(
              "*, ability_definitions(name, rarity), actor:actor_id(display_name), target:target_id(display_name)"
            )
            .eq("firm_id", activeFirmId)
            .order("created_at", { ascending: false })
            .limit(30)
        : Promise.resolve({ data: [] }),
      activeFirmId
        ? sb
            .from("law_firm_memberships")
            .select("user_id, profiles(display_name)")
            .eq("firm_id", activeFirmId)
            .neq("user_id", user.id)
        : Promise.resolve({ data: [] }),
    ]);

    const invMap = new Map((invRes.data || []).map((i) => [i.ability_slug as string, i]));
    const inventory = (defsRes.data || []).map((ad) => {
      const owned = invMap.get(ad.slug);
      return {
        abilitySlug: ad.slug,
        quantity: owned?.quantity || 0,
        lastUsedAt: owned?.last_used_at || null,
        definition: {
          slug: ad.slug,
          name: ad.name,
          rarity: ad.rarity,
          effectType: ad.effect_type,
          description: ad.description,
          cooldownMinutes: ad.cooldown_minutes,
          coinCost: ad.coin_cost,
          active: Boolean(ad.active),
        },
      };
    });

    const interactions = ((intRes.data || []) as Array<Record<string, unknown>>).map((r) => {
      const ab = (Array.isArray(r.ability_definitions)
        ? r.ability_definitions[0]
        : r.ability_definitions) as { name?: string; rarity?: string } | null;
      const actor = (Array.isArray(r.actor) ? r.actor[0] : r.actor) as { display_name?: string } | null;
      const target = (Array.isArray(r.target) ? r.target[0] : r.target) as { display_name?: string } | null;
      return {
        id: r.id,
        firmId: r.firm_id,
        actorId: r.actor_id,
        actorName: actor?.display_name || "Player",
        targetId: r.target_id,
        targetName: target?.display_name || null,
        abilitySlug: r.ability_slug,
        abilityName: ab?.name || String(r.ability_slug),
        abilityRarity: ab?.rarity || "common",
        status: r.status,
        counterAbilitySlug: r.counter_ability_slug,
        pointsDelta: r.points_delta,
        message: r.message,
        createdAt: r.created_at,
        resolvedAt: r.resolved_at,
      };
    });

    const rivalryStats = ((firmMembersRes.data || []) as Array<Record<string, unknown>>).map((m) => {
      const p = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { display_name?: string } | null;
      const otherId = String(m.user_id);
      let sent = 0;
      let received = 0;
      let blocked = 0;
      for (const i of interactions) {
        if (i.actorId === user.id && i.targetId === otherId) sent++;
        if (i.actorId === otherId && i.targetId === user.id) {
          received++;
          if (["blocked", "countered", "dismissed"].includes(String(i.status))) blocked++;
        }
      }
      return { rivalName: p?.display_name || "Rival", sent, received, blocked };
    });

    return NextResponse.json({
      inventory,
      interactions,
      immunityExpiresAt: immRes.data?.expires_at || null,
      rivalryStats,
      isDemo: false,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load multiplayer interactions." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = UseAbilitySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid ability request." }, { status: 400 });
    }

    const sb = getAdminDb();
    const antiCheat = await getSetting("anti_cheat", { daily_interaction_limit: 15 });
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    if (parsed.data.mode === "use") {
      const { count: sentToday } = await sb
        .from("multiplayer_interactions")
        .select("id", { count: "exact", head: true })
        .eq("actor_id", user.id)
        .gte("created_at", startOfDay.toISOString());

      if ((sentToday || 0) >= (antiCheat.daily_interaction_limit || 15)) {
        return NextResponse.json(
          { error: "Daily Virtual James interaction limit reached. Play fair and try again tomorrow!" },
          { status: 429 }
        );
      }
    }

    const abilitySlug = parsed.data.abilitySlug;
    const { data: inv } = await sb
      .from("player_inventories")
      .select("id, quantity, last_used_at, ability_definitions(name, cooldown_minutes)")
      .eq("user_id", user.id)
      .eq("ability_slug", abilitySlug)
      .maybeSingle();

    const abDef = (Array.isArray(inv?.ability_definitions)
      ? inv?.ability_definitions[0]
      : inv?.ability_definitions) as { name?: string; cooldown_minutes?: number } | null;

    if (!inv || inv.quantity < 1) {
      return NextResponse.json(
        { error: "You don't have this ability in your inventory. Earn more from captures or visit The Legal Department store." },
        { status: 400 }
      );
    }

    if (inv.last_used_at) {
      const minsSince = (Date.now() - new Date(inv.last_used_at).getTime()) / 60000;
      const cd = abDef?.cooldown_minutes ?? 5;
      if (minsSince < cd) {
        return NextResponse.json(
          { error: `${abDef?.name || abilitySlug} is on cooldown. Ready again in ${Math.ceil(cd - minsSince)} min.` },
          { status: 429 }
        );
      }
    }

    const nowIso = new Date().toISOString();

    // Defensive response
    if (parsed.data.mode === "defend") {
      const { data: targetInt } = await sb
        .from("multiplayer_interactions")
        .select("id, firm_id, actor_id, points_delta")
        .eq("id", parsed.data.interactionId)
        .eq("target_id", user.id)
        .eq("status", "active")
        .maybeSingle();

      if (!targetInt) {
        return NextResponse.json({ error: "No active incoming interaction found to defend against." }, { status: 404 });
      }

      const newStatus =
        abilitySlug === "counterclaim"
          ? "countered"
          : abilitySlug === "case_dismissed"
          ? "dismissed"
          : "blocked";

      const resultMsg =
        abilitySlug === "counterclaim"
          ? `COUNTERCLAIM! ${user.displayName} reversed your Virtual James right back at you!`
          : abilitySlug === "case_dismissed"
          ? `CASE DISMISSED! ${user.displayName} cancelled the incoming Virtual James.`
          : `OBJECTION SUSTAINED! ${user.displayName} blocked your incoming Virtual James.`;

      await Promise.all([
        sb
          .from("player_inventories")
          .update({ quantity: inv.quantity - 1, last_used_at: nowIso, updated_at: nowIso })
          .eq("id", inv.id),
        sb
          .from("multiplayer_interactions")
          .update({ status: newStatus, counter_ability_slug: abilitySlug, message: resultMsg, resolved_at: nowIso })
          .eq("id", targetInt.id),
        sb.from("notifications").insert({
          user_id: targetInt.actor_id,
          type: "jamesd_defense",
          title: newStatus === "countered" ? "COUNTERCLAIMED!" : "CASE DISMISSED!",
          body: resultMsg,
          payload: { interactionId: targetInt.id },
        }),
      ]);

      await updateChallengeProgress(user.id, "use_ability", 1, targetInt.id);
      await evaluateAchievements(user.id);

      return NextResponse.json({ ok: true, status: newStatus, message: resultMsg });
    }

    // Offensive / Shield / AoE / Ultimate abilities
    const { firmId, targetUserId, note } = parsed.data;
    const { data: actorMem } = await sb
      .from("law_firm_memberships")
      .select("participate_virtual_james")
      .eq("firm_id", firmId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!actorMem) {
      return NextResponse.json({ error: "You must belong to this Law Firm to use abilities here." }, { status: 403 });
    }
    if (!actorMem.participate_virtual_james) {
      return NextResponse.json({ error: "Enable Virtual James participation in your Law Firm settings first." }, { status: 403 });
    }

    if (abilitySlug === "legal_immunity") {
      const expiresAt = new Date(Date.now() + 6 * 3600000).toISOString();
      await Promise.all([
        sb
          .from("player_inventories")
          .update({ quantity: inv.quantity - 1, last_used_at: nowIso, updated_at: nowIso })
          .eq("id", inv.id),
        sb.from("player_immunity").upsert({ user_id: user.id, expires_at: expiresAt }, { onConflict: "user_id" }),
        sb.from("multiplayer_interactions").insert({
          firm_id: firmId,
          actor_id: user.id,
          target_id: user.id,
          ability_slug: "legal_immunity",
          status: "resolved",
          points_delta: 0,
          message: `LEGAL IMMUNITY! ${user.displayName} invoked 6-hour virtual protection.`,
          resolved_at: nowIso,
        }),
      ]);
      await updateChallengeProgress(user.id, "use_ability", 1, firmId);
      return NextResponse.json({ ok: true, immunityExpiresAt: expiresAt, message: "Legal Immunity active for 6 hours!" });
    }

    if (abilitySlug === "supreme_ruling") {
      const msg = `SUPREME RULING! ${user.displayName} delivered a landmark verdict (+50 Virtual James Score).`;
      await Promise.all([
        sb
          .from("player_inventories")
          .update({ quantity: inv.quantity - 1, last_used_at: nowIso, updated_at: nowIso })
          .eq("id", inv.id),
        sb.from("multiplayer_interactions").insert({
          firm_id: firmId,
          actor_id: user.id,
          target_id: null,
          ability_slug: "supreme_ruling",
          status: "resolved",
          points_delta: 50,
          message: msg,
          resolved_at: nowIso,
        }),
      ]);
      await updateChallengeProgress(user.id, "use_ability", 1, firmId);
      return NextResponse.json({ ok: true, message: msg });
    }

    if (abilitySlug === "class_action") {
      const { data: candidates } = await sb
        .from("law_firm_memberships")
        .select("user_id, profiles(display_name)")
        .eq("firm_id", firmId)
        .eq("participate_virtual_james", true)
        .neq("user_id", user.id);

      const eligible: Array<{ user_id: string }> = [];
      for (const c of candidates || []) {
        const [{ data: pref }, { data: imm }, { data: blk }] = await Promise.all([
          sb.from("player_preferences").select("allow_virtual_james").eq("user_id", c.user_id).maybeSingle(),
          sb.from("player_immunity").select("expires_at").eq("user_id", c.user_id).gt("expires_at", nowIso).maybeSingle(),
          sb
            .from("friend_relationships")
            .select("id")
            .eq("user_id", c.user_id)
            .eq("friend_id", user.id)
            .eq("status", "blocked")
            .maybeSingle(),
        ]);
        if ((pref?.allow_virtual_james ?? true) && !imm && !blk) {
          eligible.push({ user_id: c.user_id });
        }
      }

      if (eligible.length === 0) {
        return NextResponse.json({ error: "No eligible Law Firm members available for Class Action right now." }, { status: 400 });
      }

      const msg = `CLASS ACTION! ${user.displayName} served a virtual James to ${eligible.length} firm member(s)!${note ? ` "${note}"` : ""}`;
      await sb
        .from("player_inventories")
        .update({ quantity: inv.quantity - 1, last_used_at: nowIso, updated_at: nowIso })
        .eq("id", inv.id);

      for (const t of eligible) {
        const { data: insertedInt } = await sb
          .from("multiplayer_interactions")
          .insert({
            firm_id: firmId,
            actor_id: user.id,
            target_id: t.user_id,
            ability_slug: "class_action",
            status: "active",
            points_delta: 15,
            message: msg,
          })
          .select("id")
          .single();

        await sb.from("notifications").insert({
          user_id: t.user_id,
          type: "jamesd",
          title: "CLASS ACTION SERVED!",
          body: msg,
          payload: { interactionId: insertedInt?.id },
        });
      }

      await updateChallengeProgress(user.id, "use_ability", 1, firmId);
      await evaluateAchievements(user.id);
      return NextResponse.json({ ok: true, affectedCount: eligible.length, message: msg });
    }

    // Targeted strikes: jamesd or double_damages
    if (!targetUserId || targetUserId === user.id) {
      return NextResponse.json({ error: "Select another member of your Law Firm to target." }, { status: 400 });
    }

    const [{ data: targetMem }, { data: targetPref }, { data: blocked }, { data: targetImmune }] =
      await Promise.all([
        sb
          .from("law_firm_memberships")
          .select("user_id, participate_virtual_james, profiles(display_name)")
          .eq("firm_id", firmId)
          .eq("user_id", targetUserId)
          .maybeSingle(),
        sb.from("player_preferences").select("allow_virtual_james").eq("user_id", targetUserId).maybeSingle(),
        sb
          .from("friend_relationships")
          .select("id")
          .eq("user_id", targetUserId)
          .eq("friend_id", user.id)
          .eq("status", "blocked")
          .maybeSingle(),
        sb
          .from("player_immunity")
          .select("expires_at")
          .eq("user_id", targetUserId)
          .gt("expires_at", nowIso)
          .maybeSingle(),
      ]);

    if (!targetMem) {
      return NextResponse.json({ error: "Selected player is not in this Law Firm." }, { status: 404 });
    }
    const targetProf = (Array.isArray(targetMem.profiles) ? targetMem.profiles[0] : targetMem.profiles) as {
      display_name?: string;
    } | null;
    const targetName = targetProf?.display_name || "Rival";

    if (!targetMem.participate_virtual_james || !(targetPref?.allow_virtual_james ?? true)) {
      return NextResponse.json({ error: `${targetName} has opted out of Virtual James interactions.` }, { status: 403 });
    }
    if (blocked) {
      return NextResponse.json({ error: "Cannot send a Virtual James interaction to this player." }, { status: 403 });
    }
    if (targetImmune) {
      return NextResponse.json({ error: `${targetName} is currently protected by Legal Immunity!` }, { status: 409 });
    }

    const points = abilitySlug === "double_damages" ? 30 : 15;
    const title = abilitySlug === "double_damages" ? "DOUBLE DAMAGES!" : "YOU'VE BEEN JAMES'D!";
    const message =
      abilitySlug === "double_damages"
        ? `DOUBLE DAMAGES! ${user.displayName} filed Double Damages against ${targetName}.${note ? ` "${note}"` : ""}`
        : `YOU'VE BEEN JAMES'D! ${user.displayName} called out a James sighting on ${targetName}.${note ? ` "${note}"` : ""}`;

    const { data: createdInt, error: intErr } = await sb
      .from("multiplayer_interactions")
      .insert({
        firm_id: firmId,
        actor_id: user.id,
        target_id: targetUserId,
        ability_slug: abilitySlug,
        status: "active",
        points_delta: points,
        message,
      })
      .select("id")
      .single();

    if (intErr || !createdInt) {
      return NextResponse.json({ error: "Failed to record interaction." }, { status: 500 });
    }

    await Promise.all([
      sb
        .from("player_inventories")
        .update({ quantity: inv.quantity - 1, last_used_at: nowIso, updated_at: nowIso })
        .eq("id", inv.id),
      sb.from("notifications").insert({
        user_id: targetUserId,
        type: "jamesd",
        title,
        body: message,
        payload: { interactionId: createdInt.id },
      }),
    ]);

    await updateChallengeProgress(user.id, "use_ability", 1, createdInt.id);
    await evaluateAchievements(user.id);

    return NextResponse.json({ ok: true, interactionId: createdInt.id, message }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[interactions POST]", err);
    return NextResponse.json({ error: "Failed to execute ability." }, { status: 500 });
  }
}
