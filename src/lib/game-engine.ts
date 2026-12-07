import crypto from "crypto";
import { getAdminDb, getSetting, logAudit } from "./db";
import { BINGO_LINES, BINGO_SQUARE_POOL, calculateLevelFromXp, RARITY_META } from "./game-config";
import { fuzzCoordinate, getDayKey, getWeekKey, hammingDistanceHex, haversineMeters } from "./utils";
import type {
  AbilityDefinition,
  BingoBoard,
  BingoSquare,
  CaptureOutcome,
  CollectibleCard,
  DuplicateClassification,
  EncounterType,
  Rarity,
} from "./types";

// ============================================================================
// Atomic & Idempotent XP / Coin / Ability Grants via PostgreSQL Server RPCs
// ============================================================================
export async function grantXp(
  userId: string,
  amount: number,
  sourceType: string,
  sourceId: string | null,
  idempotencyKey: string,
  description: string
): Promise<{ granted: boolean; newLevel: number; leveledUp: boolean; newRankTitle: string }> {
  const sb = getAdminDb();
  const { data: before } = await sb
    .from("profiles")
    .select("level, lifetime_xp")
    .eq("id", userId)
    .single();
  if (!before) throw new Error("Player profile not found");
  const prevCalc = calculateLevelFromXp(before.lifetime_xp);

  const { data: rpcRows, error } = await sb.rpc("server_grant_xp", {
    p_user_id: userId,
    p_amount: amount,
    p_source_type: sourceType,
    p_source_id: sourceId,
    p_idempotency_key: idempotencyKey,
    p_description: description,
  });
  if (error) throw new Error(`XP grant failed: ${error.message}`);

  const row = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
  const granted = Boolean(row?.granted);
  const newLifetimeXp = Number(row?.new_lifetime_xp ?? before.lifetime_xp);
  const nextCalc = calculateLevelFromXp(newLifetimeXp);
  const leveledUp = granted && nextCalc.level > prevCalc.level;

  if (nextCalc.level !== before.level) {
    await sb.from("profiles").update({ level: nextCalc.level }).eq("id", userId);
  }

  if (leveledUp) {
    await sb.from("notifications").insert({
      user_id: userId,
      type: "level_up",
      title: `PROMOTED TO LEVEL ${nextCalc.level}!`,
      body: `You attained the rank of ${nextCalc.rankTitle}. Justice is everywhere.`,
      payload: { level: nextCalc.level, rankTitle: nextCalc.rankTitle },
    });
  }

  return {
    granted,
    newLevel: nextCalc.level,
    leveledUp,
    newRankTitle: nextCalc.rankTitle,
  };
}

export async function grantCoins(
  userId: string,
  amount: number,
  sourceType: string,
  sourceId: string | null,
  idempotencyKey: string,
  description: string
): Promise<{ granted: boolean; newBalance: number }> {
  const sb = getAdminDb();
  const { data: rpcRows, error } = await sb.rpc("server_grant_coins", {
    p_user_id: userId,
    p_amount: amount,
    p_source_type: sourceType,
    p_source_id: sourceId,
    p_idempotency_key: idempotencyKey,
    p_description: description,
  });
  if (error) throw new Error(error.message);
  const row = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
  return {
    granted: Boolean(row?.granted),
    newBalance: Number(row?.new_balance ?? 0),
  };
}

export async function grantAbility(userId: string, abilitySlug: string, qty = 1): Promise<void> {
  const sb = getAdminDb();
  const { error } = await sb.rpc("server_grant_ability", {
    p_user_id: userId,
    p_ability_slug: abilitySlug,
    p_qty: qty,
  });
  if (error) throw new Error(`Ability grant failed: ${error.message}`);
}

// ============================================================================
// Bingo Board Generation & Progress
// ============================================================================
export async function getOrCreateBingoBoard(userId: string, weekKey = getWeekKey()): Promise<BingoBoard> {
  const sb = getAdminDb();
  const { data: existing } = await sb
    .from("bingo_boards")
    .select("*")
    .eq("user_id", userId)
    .eq("week_key", weekKey)
    .maybeSingle();

  if (existing) {
    return {
      id: existing.id,
      weekKey: existing.week_key,
      squares: existing.squares as BingoSquare[],
      completedLines: (existing.completed_lines || []) as number[][],
      fullBoardCompletedAt: existing.full_board_completed_at,
    };
  }

  const seedHex = crypto.createHash("sha256").update(`${userId}:${weekKey}`).digest("hex");
  const pool = [...BINGO_SQUARE_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const byte = parseInt(seedHex.slice((i * 2) % 60, (i * 2) % 60 + 2), 16);
    const j = byte % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const picked = pool.slice(0, 8);
  const squares: BingoSquare[] = [];
  let p = 0;
  for (let idx = 0; idx < 9; idx++) {
    if (idx === 4) {
      squares.push({
        index: 4,
        label: "Free James",
        ruleType: "free",
        completed: true,
        completedAt: new Date().toISOString(),
      });
    } else {
      const tpl = picked[p++];
      squares.push({
        index: idx,
        label: tpl.label,
        ruleType: tpl.ruleType,
        completed: false,
        completedAt: null,
      });
    }
  }

  const { data: created, error } = await sb
    .from("bingo_boards")
    .upsert(
      {
        user_id: userId,
        week_key: weekKey,
        squares,
        completed_lines: [],
      },
      { onConflict: "user_id,week_key" }
    )
    .select("*")
    .single();

  if (error || !created) throw new Error(error?.message || "Failed to initialize Bingo board");

  return {
    id: created.id,
    weekKey: created.week_key,
    squares: created.squares as BingoSquare[],
    completedLines: (created.completed_lines || []) as number[][],
    fullBoardCompletedAt: created.full_board_completed_at,
  };
}

async function evaluateBingoCapture(
  userId: string,
  captureId: string,
  ctx: {
    categorySlug: string;
    encounterType: EncounterType;
    rarity: Rarity;
    isNewDiscovery: boolean;
    isNewCollectible: boolean;
  }
): Promise<number> {
  const sb = getAdminDb();
  const board = await getOrCreateBingoBoard(userId);
  const nowIso = new Date().toISOString();
  let changed = false;

  for (const sq of board.squares) {
    if (sq.completed) continue;
    let matched = false;
    switch (sq.ruleType) {
      case "roaming_bus":
        matched = ["bus_side", "bus_rear", "wrapped_bus"].includes(ctx.categorySlug);
        break;
      case "bus_stop_or_shelter":
        matched = ["bus_stop", "bus_shelter"].includes(ctx.categorySlug);
        break;
      case "billboard":
        matched = ["roadside_billboard", "digital_billboard"].includes(ctx.categorySlug);
        break;
      case "digital_billboard":
        matched = ctx.categorySlug === "digital_billboard";
        break;
      case "rare_or_higher":
        matched = RARITY_META[ctx.rarity].weight >= RARITY_META.rare.weight;
        break;
      case "legendary_or_higher":
        matched = RARITY_META[ctx.rarity].weight >= RARITY_META.legendary.weight;
        break;
      case "new_discovery":
        matched = ctx.isNewDiscovery;
        break;
      case "new_collectible":
        matched = ctx.isNewCollectible;
        break;
      case "stationary":
        matched = ctx.encounterType === "stationary";
        break;
      case "indoor_or_unusual":
        matched = ["indoor_poster", "shopping_centre_ad", "unusual_format", "building_ad"].includes(ctx.categorySlug);
        break;
    }
    if (matched) {
      sq.completed = true;
      sq.completedAt = nowIso;
      changed = true;
    }
  }

  if (!changed) return 0;

  const existingKeys = new Set(board.completedLines.map((l) => l.join(",")));
  let newLinesCount = 0;
  for (const line of BINGO_LINES) {
    const key = line.join(",");
    if (existingKeys.has(key)) continue;
    if (line.every((idx) => board.squares[idx]?.completed)) {
      board.completedLines.push(line);
      newLinesCount++;
      await grantXp(userId, 250, "bingo_line", captureId, `bingo_line:${board.id}:${key}`, `James Bingo line (${board.weekKey})`);
      await grantCoins(userId, 35, "bingo_line", captureId, `bingo_line_coins:${board.id}:${key}`, "James Bingo line reward");
    }
  }

  let fullCompletedAt = board.fullBoardCompletedAt;
  if (!fullCompletedAt && board.squares.every((s) => s.completed)) {
    fullCompletedAt = nowIso;
    await grantXp(userId, 750, "bingo_full", captureId, `bingo_full:${board.id}`, "Full 3×3 James Bingo board completed!");
    await grantCoins(userId, 120, "bingo_full", captureId, `bingo_full_coins:${board.id}`, "Full James Bingo board reward");
  }

  await sb
    .from("bingo_boards")
    .update({
      squares: board.squares,
      completed_lines: board.completedLines,
      full_board_completed_at: fullCompletedAt,
    })
    .eq("id", board.id);

  return newLinesCount;
}

// ============================================================================
// Duplicate Detection & Anti-Cheat
// ============================================================================
export async function checkImageDuplicates(
  userId: string,
  sha256Hash: string,
  perceptualHash: string
): Promise<{ blocked: boolean; reason?: string }> {
  const sb = getAdminDb();
  const antiCheat = await getSetting("anti_cheat", {
    repeat_cooldown_hours: 24,
    stale_ad_days: 45,
    daily_interaction_limit: 15,
    max_captures_per_hour: 12,
    stationary_match_meters: 120,
    perceptual_hash_threshold: 8,
  });

  // 1. Exact SHA-256 hash check
  const { data: exact } = await sb
    .from("capture_submissions")
    .select("id, user_id")
    .eq("sha256_hash", sha256Hash)
    .in("verification_status", ["verified", "manual_review"])
    .limit(1)
    .maybeSingle();

  if (exact) {
    return {
      blocked: true,
      reason:
        exact.user_id === userId
          ? "Duplicate photograph detected: you already submitted this exact image."
          : "Duplicate photograph detected: this exact image file was already submitted.",
    };
  }

  // 2. Perceptual dHash comparison against recent submissions
  const { data: recent } = await sb
    .from("capture_submissions")
    .select("id, perceptual_hash")
    .in("verification_status", ["verified", "manual_review"])
    .order("created_at", { ascending: false })
    .limit(300);

  for (const row of recent || []) {
    if (!row.perceptual_hash) continue;
    const dist = hammingDistanceHex(perceptualHash, row.perceptual_hash);
    if (dist <= antiCheat.perceptual_hash_threshold) {
      return {
        blocked: true,
        reason:
          "Perceptually identical photo detected. Please capture a fresh real-world photograph rather than re-uploading or cropping an earlier image.",
      };
    }
  }

  // 3. Hourly submission velocity limit
  const hourAgo = new Date(Date.now() - 3600000).toISOString();
  const { count } = await sb
    .from("capture_submissions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", hourAgo);

  if ((count || 0) >= antiCheat.max_captures_per_hour) {
    return {
      blocked: true,
      reason: `Hourly capture submission limit (${antiCheat.max_captures_per_hour}/hr) reached. Please wait before submitting more captures.`,
    };
  }

  return { blocked: false };
}

function pickRewardAbilitySlug(rarity: Rarity, seed: string): string {
  const hashByte = parseInt(crypto.createHash("sha256").update(seed).digest("hex").slice(0, 2), 16);
  const pools: Record<Rarity, string[]> = {
    common: ["jamesd", "objection"],
    uncommon: ["jamesd", "objection", "counterclaim"],
    rare: ["counterclaim", "double_damages", "case_dismissed"],
    epic: ["double_damages", "case_dismissed", "legal_immunity"],
    legendary: ["legal_immunity", "class_action", "double_damages"],
    mythical: ["class_action", "supreme_ruling"],
  };
  const pool = pools[rarity];
  return pool[hashByte % pool.length];
}

// ============================================================================
// Challenge & Achievement Evaluators
// ============================================================================
export async function updateChallengeProgress(
  userId: string,
  goalType: string,
  delta: number,
  sourceId: string
): Promise<Array<{ slug: string; title: string; rewardXp: number; rewardCoins: number }>> {
  const sb = getAdminDb();
  const completed: Array<{ slug: string; title: string; rewardXp: number; rewardCoins: number }> = [];

  const { data: challenges } = await sb
    .from("challenges")
    .select("*")
    .eq("active", true)
    .eq("goal_type", goalType);

  const dayKey = getDayKey();
  const weekKey = getWeekKey();

  for (const ch of challenges || []) {
    const periodKey = ch.cadence === "daily" ? dayKey : weekKey;
    const { data: row } = await sb
      .from("player_challenge_progress")
      .select("id, progress, completed_at")
      .eq("user_id", userId)
      .eq("challenge_id", ch.id)
      .eq("period_key", periodKey)
      .maybeSingle();

    if (row?.completed_at) continue;

    const nextProgress = Math.min(ch.goal_target, (row?.progress || 0) + delta);
    const isNowComplete = nextProgress >= ch.goal_target;
    const completedAt = isNowComplete ? new Date().toISOString() : null;

    await sb.from("player_challenge_progress").upsert(
      {
        user_id: userId,
        challenge_id: ch.id,
        period_key: periodKey,
        progress: nextProgress,
        completed_at: completedAt,
        claimed_at: completedAt,
      },
      { onConflict: "user_id,challenge_id,period_key" }
    );

    if (isNowComplete) {
      await grantXp(
        userId,
        ch.reward_xp,
        "challenge",
        sourceId,
        `challenge_xp:${userId}:${ch.id}:${periodKey}`,
        `Challenge completed: ${ch.title}`
      );
      await grantCoins(
        userId,
        ch.reward_coins,
        "challenge",
        sourceId,
        `challenge_coins:${userId}:${ch.id}:${periodKey}`,
        `Challenge completed: ${ch.title}`
      );
      if (ch.reward_ability_slug) {
        await grantAbility(userId, ch.reward_ability_slug, 1);
      }
      completed.push({
        slug: ch.slug,
        title: ch.title,
        rewardXp: ch.reward_xp,
        rewardCoins: ch.reward_coins,
      });
    }
  }

  return completed;
}

export async function evaluateAchievements(
  userId: string
): Promise<Array<{ slug: string; name: string; rewardXp: number; rewardCoins: number }>> {
  const sb = getAdminDb();
  const unlockedNow: Array<{ slug: string; name: string; rewardXp: number; rewardCoins: number }> = [];

  const { data: profile } = await sb
    .from("profiles")
    .select("level, lifetime_xp")
    .eq("id", userId)
    .maybeSingle();
  if (!profile) return unlockedNow;

  const [
    verifiedRes,
    collectionsRes,
    firmsRes,
    blocksRes,
    classActionRes,
    allAchRes,
    existingAchRes,
  ] = await Promise.all([
    sb
      .from("capture_submissions")
      .select("advertisement_id, city, advertisements(encounter_type, advertisement_categories(slug, rarity))")
      .eq("user_id", userId)
      .eq("verification_status", "verified"),
    sb
      .from("player_collections")
      .select("collectible_id, collectible_definitions(slug)")
      .eq("user_id", userId),
    sb.from("law_firms").select("id", { count: "exact", head: true }).eq("created_by", userId),
    sb
      .from("multiplayer_interactions")
      .select("id", { count: "exact", head: true })
      .eq("target_id", userId)
      .in("status", ["blocked", "countered", "dismissed"]),
    sb
      .from("multiplayer_interactions")
      .select("id", { count: "exact", head: true })
      .eq("actor_id", userId)
      .eq("ability_slug", "class_action"),
    sb.from("achievements").select("*").eq("active", true),
    sb.from("player_achievements").select("achievement_id, unlocked_at").eq("user_id", userId),
  ]);

  const verifiedList = verifiedRes.data || [];
  const uniqueAdIds = new Set<string>();
  const roamingAdIds = new Set<string>();
  const billboardAdIds = new Set<string>();
  const distinctCities = new Set<string>();
  let mythicalCaptures = 0;

  for (const row of verifiedList as Array<Record<string, unknown>>) {
    const adId = row.advertisement_id as string | null;
    if (adId) uniqueAdIds.add(adId);
    const city = String(row.city || "");
    if (city && city !== "Alberta") distinctCities.add(city);

    const adObj = Array.isArray(row.advertisements) ? row.advertisements[0] : row.advertisements;
    const adRec = adObj as { encounter_type?: string; advertisement_categories?: { slug?: string; rarity?: string } | Array<{ slug?: string; rarity?: string }> } | null;
    const catObj = Array.isArray(adRec?.advertisement_categories)
      ? adRec?.advertisement_categories[0]
      : adRec?.advertisement_categories;

    if (adId && adRec?.encounter_type === "roaming") roamingAdIds.add(adId);
    if (adId && catObj?.slug && ["roadside_billboard", "digital_billboard"].includes(catObj.slug)) {
      billboardAdIds.add(adId);
    }
    if (catObj?.rarity === "mythical") mythicalCaptures++;
  }

  const colList = (collectionsRes.data || []) as Array<Record<string, unknown>>;
  const hasGolden = colList.some((c) => {
    const def = Array.isArray(c.collectible_definitions) ? c.collectible_definitions[0] : c.collectible_definitions;
    return (def as { slug?: string } | null)?.slug === "the-golden-attorney";
  });

  const stats: Record<string, number> = {
    verified_captures: verifiedList.length,
    roaming_captures: roamingAdIds.size,
    billboard_captures: billboardAdIds.size,
    lifetime_xp: profile.lifetime_xp,
    level: calculateLevelFromXp(profile.lifetime_xp).level,
    blocks_count: blocksRes.count || 0,
    class_action_used: classActionRes.count || 0,
    collectibles_count: colList.length,
    firms_created: firmsRes.count || 0,
    distinct_cities: distinctCities.size,
    mythical_captures: mythicalCaptures,
    golden_attorney: hasGolden ? 1 : 0,
    unique_ads: uniqueAdIds.size,
  };

  const unlockedMap = new Map<string, string | null>();
  for (const e of existingAchRes.data || []) {
    unlockedMap.set(e.achievement_id, e.unlocked_at);
  }

  for (const ach of allAchRes.data || []) {
    if (unlockedMap.get(ach.id)) continue;
    const val = stats[ach.requirement_type] ?? 0;
    const clamped = Math.min(ach.requirement_target, val);
    const unlocked = val >= ach.requirement_target;
    const unlockedAt = unlocked ? new Date().toISOString() : null;

    await sb.from("player_achievements").upsert(
      {
        user_id: userId,
        achievement_id: ach.id,
        progress: clamped,
        unlocked_at: unlockedAt,
      },
      { onConflict: "user_id,achievement_id" }
    );

    if (unlocked) {
      await grantXp(
        userId,
        ach.reward_xp,
        "achievement",
        ach.id,
        `ach_xp:${userId}:${ach.id}`,
        `Achievement unlocked: ${ach.name}`
      );
      await grantCoins(
        userId,
        ach.reward_coins,
        "achievement",
        ach.id,
        `ach_coins:${userId}:${ach.id}`,
        `Achievement unlocked: ${ach.name}`
      );
      await sb.from("notifications").insert({
        user_id: userId,
        type: "achievement",
        title: `ACHIEVEMENT UNLOCKED: ${ach.name}`,
        body: `Earned +${ach.reward_xp} XP and +${ach.reward_coins} James Coins.`,
        payload: { slug: ach.slug },
      });
      unlockedNow.push({
        slug: ach.slug,
        name: ach.name,
        rewardXp: ach.reward_xp,
        rewardCoins: ach.reward_coins,
      });
    }
  }

  return unlockedNow;
}

// ============================================================================
// Settle Verified Capture (Gemini Auto-Verify OR Admin Manual Review Approval)
// ============================================================================
export async function settleVerifiedCapture(params: {
  captureId: string;
  categorySlug: string;
  campaignSlug: string | null;
  fleetNumber: string | null;
  provider: "gemini" | "manual";
  confidence: number;
  reason: string;
  reviewedBy?: string | null;
}): Promise<CaptureOutcome> {
  const sb = getAdminDb();

  const { data: capture } = await sb
    .from("capture_submissions")
    .select("*")
    .eq("id", params.captureId)
    .maybeSingle();

  if (!capture) throw new Error("Capture submission not found");
  if (capture.verification_status === "verified") {
    throw new Error("Capture has already been verified and settled");
  }

  const { data: cat } = await sb
    .from("advertisement_categories")
    .select("*")
    .eq("slug", params.categorySlug)
    .maybeSingle();

  if (!cat) throw new Error(`Unknown advertisement category: ${params.categorySlug}`);

  const campaign = params.campaignSlug
    ? (
        await sb
          .from("advertisement_campaigns")
          .select("id, slug")
          .eq("slug", params.campaignSlug)
          .maybeSingle()
      ).data
    : null;

  const [antiCheat, bonusXp] = await Promise.all([
    getSetting("anti_cheat", {
      repeat_cooldown_hours: 24,
      stale_ad_days: 45,
      daily_interaction_limit: 15,
      max_captures_per_hour: 12,
      stationary_match_meters: 120,
      perceptual_hash_threshold: 8,
    }),
    getSetting("bonus_xp", {
      first_verified_capture: 250,
      first_firm_discovery: 500,
      first_category_capture: 200,
      collection_complete: 1000,
    }),
  ]);

  const nowIso = new Date().toISOString();
  const { data: activeEvent } = await sb
    .from("special_events")
    .select("xp_multiplier, coin_multiplier")
    .eq("active", true)
    .lte("starts_at", nowIso)
    .gte("ends_at", nowIso)
    .order("xp_multiplier", { ascending: false })
    .limit(1)
    .maybeSingle();

  const xpMult = activeEvent?.xp_multiplier || 1.0;
  const coinMult = activeEvent?.coin_multiplier || 1.0;

  // Resolve or create Advertisement record
  let adId: string | null = null;
  let duplicateClassification: DuplicateClassification = "global_first";
  let isRepeatCooldownActive = false;

  const fuzzedLat = capture.approx_lat != null ? fuzzCoordinate(capture.approx_lat) : null;
  const fuzzedLng = capture.approx_lng != null ? fuzzCoordinate(capture.approx_lng) : null;
  const fleetHash = params.fleetNumber
    ? crypto.createHash("sha256").update(params.fleetNumber.trim().toUpperCase()).digest("hex").slice(0, 16)
    : null;

  if (cat.encounter_type === "stationary" && fuzzedLat != null && fuzzedLng != null) {
    const { data: candidates } = await sb
      .from("advertisements")
      .select("id, approx_lat, approx_lng")
      .eq("category_id", cat.id)
      .eq("encounter_type", "stationary")
      .neq("status", "removed")
      .not("approx_lat", "is", null);

    for (const cand of candidates || []) {
      const dist = haversineMeters(fuzzedLat, fuzzedLng, cand.approx_lat, cand.approx_lng);
      if (dist <= antiCheat.stationary_match_meters) {
        adId = cand.id;
        break;
      }
    }
  } else if (cat.encounter_type === "roaming" && fleetHash) {
    const { data: existingFleet } = await sb
      .from("advertisements")
      .select("id")
      .eq("category_id", cat.id)
      .eq("encounter_type", "roaming")
      .eq("fleet_number_hash", fleetHash)
      .limit(1)
      .maybeSingle();
    if (existingFleet) adId = existingFleet.id;
  }

  if (adId) {
    const { data: prevByUser } = await sb
      .from("capture_submissions")
      .select("created_at")
      .eq("user_id", capture.user_id)
      .eq("advertisement_id", adId)
      .eq("verification_status", "verified")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const prevByFirm = capture.firm_id
      ? (
          await sb
            .from("capture_submissions")
            .select("id")
            .eq("firm_id", capture.firm_id)
            .eq("advertisement_id", adId)
            .eq("verification_status", "verified")
            .limit(1)
            .maybeSingle()
        ).data
      : null;

    if (prevByUser) {
      duplicateClassification = "repeat_encounter";
      const hoursSince = (Date.now() - new Date(prevByUser.created_at).getTime()) / 3600000;
      isRepeatCooldownActive = hoursSince < antiCheat.repeat_cooldown_hours;
    } else if (capture.firm_id && !prevByFirm) {
      duplicateClassification = "firm_first";
    } else {
      duplicateClassification = "personal_first";
    }

    const { data: curAd } = await sb
      .from("advertisements")
      .select("confirmation_count, thumbnail_path")
      .eq("id", adId)
      .single();

    await sb
      .from("advertisements")
      .update({
        last_confirmed_at: nowIso,
        confirmation_count: (curAd?.confirmation_count || 1) + 1,
        status: "active",
        thumbnail_path: curAd?.thumbnail_path || capture.thumbnail_path,
      })
      .eq("id", adId);
  } else {
    duplicateClassification = "global_first";
    const title =
      cat.encounter_type === "stationary"
        ? `${cat.name} — ${capture.city}`
        : `${cat.name} (${capture.city} Transit)`;

    const { data: createdAd, error: adErr } = await sb
      .from("advertisements")
      .insert({
        category_id: cat.id,
        campaign_id: campaign?.id ?? null,
        encounter_type: cat.encounter_type,
        title,
        city: capture.city,
        approx_lat: cat.encounter_type === "stationary" ? fuzzedLat : null,
        approx_lng: cat.encounter_type === "stationary" ? fuzzedLng : null,
        fleet_number_hash: fleetHash,
        campaign_fingerprint: `${cat.slug}:${campaign?.slug || "standard"}`,
        first_discovered_by: capture.user_id,
        first_discovered_firm_id: capture.firm_id,
        thumbnail_path: capture.thumbnail_path,
      })
      .select("id")
      .single();

    if (adErr || !createdAd) throw new Error(adErr?.message || "Failed to record advertisement discovery");
    adId = createdAd.id;
  }

  // Generalized sighting record
  await sb.from("advertisement_sightings").insert({
    advertisement_id: adId,
    capture_id: capture.id,
    user_id: capture.user_id,
    firm_id: capture.firm_id,
    city: capture.city,
    approx_lat: cat.encounter_type === "stationary" ? fuzzedLat : null,
    approx_lng: cat.encounter_type === "stationary" ? fuzzedLng : null,
    sighting_date: getDayKey(),
    is_delayed_roaming: cat.encounter_type === "roaming",
  });

  // XP & Coin breakdown
  const xpBreakdown: Array<{ label: string; amount: number }> = [];
  let baseXp = Math.round(cat.base_xp * xpMult);
  let baseCoins = Math.round(cat.base_coins * coinMult);

  if (duplicateClassification === "repeat_encounter") {
    if (isRepeatCooldownActive) {
      baseXp = Math.round(cat.base_xp * 0.15);
      baseCoins = Math.max(2, Math.round(cat.base_coins * 0.15));
      xpBreakdown.push({ label: "Repeat Sighting (Cooldown Reduced)", amount: baseXp });
    } else {
      baseXp = Math.round(cat.base_xp * 0.4);
      baseCoins = Math.max(4, Math.round(cat.base_coins * 0.4));
      xpBreakdown.push({ label: "Repeat Sighting Reconfirmation", amount: baseXp });
    }
  } else {
    xpBreakdown.push({
      label: xpMult > 1 ? `${cat.name} (${xpMult}× Event)` : cat.name,
      amount: baseXp,
    });
  }

  const { count: priorVerifiedCount } = await sb
    .from("capture_submissions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", capture.user_id)
    .eq("verification_status", "verified");

  if ((priorVerifiedCount || 0) === 0) {
    xpBreakdown.push({ label: "First Verified Capture Bonus", amount: bonusXp.first_verified_capture });
  }

  if (capture.firm_id && (duplicateClassification === "global_first" || duplicateClassification === "firm_first")) {
    xpBreakdown.push({ label: "Law Firm First Discovery", amount: bonusXp.first_firm_discovery });
  }

  const { data: priorCatCaptures } = await sb
    .from("capture_submissions")
    .select("id, advertisements!inner(category_id)")
    .eq("user_id", capture.user_id)
    .eq("verification_status", "verified")
    .eq("advertisements.category_id", cat.id)
    .limit(1);

  if (!priorCatCaptures || priorCatCaptures.length === 0) {
    xpBreakdown.push({ label: "First Category Capture Bonus", amount: bonusXp.first_category_capture });
  }

  // Unlock Jamesdex Collectible
  const { data: collectibleRow } = await sb
    .from("collectible_definitions")
    .select("*")
    .eq("category_slug", cat.slug)
    .eq("active", true)
    .order("sort_order", { ascending: true })
    .limit(1)
    .maybeSingle();

  let unlockedCollectible: CollectibleCard | null = null;
  let isNewCollectible = false;

  if (collectibleRow) {
    const { data: existingCol } = await sb
      .from("player_collections")
      .select("id, capture_count, first_discovered_at")
      .eq("user_id", capture.user_id)
      .eq("collectible_id", collectibleRow.id)
      .maybeSingle();

    if (!existingCol) {
      isNewCollectible = true;
      await sb.from("player_collections").insert({
        user_id: capture.user_id,
        collectible_id: collectibleRow.id,
        first_capture_id: capture.id,
        capture_count: 1,
        first_discovered_at: nowIso,
        last_captured_at: nowIso,
      });
    } else {
      await sb
        .from("player_collections")
        .update({ capture_count: existingCol.capture_count + 1, last_captured_at: nowIso })
        .eq("id", existingCol.id);
    }

    unlockedCollectible = {
      id: collectibleRow.id,
      slug: collectibleRow.slug,
      name: collectibleRow.name,
      subtitle: collectibleRow.subtitle,
      categorySlug: collectibleRow.category_slug,
      campaignSlug: collectibleRow.campaign_slug,
      rarity: collectibleRow.rarity as Rarity,
      flavorText: collectibleRow.flavor_text,
      artMotif: collectibleRow.art_motif,
      collected: true,
      captureCount: (existingCol?.capture_count || 0) + 1,
      firstDiscoveredAt: existingCol?.first_discovered_at || nowIso,
      lastCapturedAt: nowIso,
    };

    // Prestige "The Golden Attorney" unlock (>= 5 unique cards collected)
    const { count: uniqueCardsCount } = await sb
      .from("player_collections")
      .select("id", { count: "exact", head: true })
      .eq("user_id", capture.user_id);

    if ((uniqueCardsCount || 0) >= 5) {
      const { data: golden } = await sb
        .from("collectible_definitions")
        .select("id")
        .eq("slug", "the-golden-attorney")
        .maybeSingle();
      if (golden) {
        await sb
          .from("player_collections")
          .upsert(
            {
              user_id: capture.user_id,
              collectible_id: golden.id,
              first_capture_id: capture.id,
              capture_count: 1,
            },
            { onConflict: "user_id,collectible_id", ignoreDuplicates: true }
          );
      }
    }

    const [{ count: totalCards }, { count: ownedAfter }] = await Promise.all([
      sb.from("collectible_definitions").select("id", { count: "exact", head: true }).eq("active", true),
      sb.from("player_collections").select("id", { count: "exact", head: true }).eq("user_id", capture.user_id),
    ]);
    if (isNewCollectible && totalCards && ownedAfter === totalCards) {
      xpBreakdown.push({ label: "Complete Jamesdex Collection Bonus", amount: bonusXp.collection_complete });
    }
  }

  const totalXp = xpBreakdown.reduce((sum, item) => sum + item.amount, 0);

  // Grant Ability card on non-cooldown captures
  let abilityAwarded: AbilityDefinition | null = null;
  if (!isRepeatCooldownActive) {
    const abilitySlug = pickRewardAbilitySlug(cat.rarity as Rarity, `${capture.id}:${cat.slug}`);
    await grantAbility(capture.user_id, abilitySlug, 1);
    const { data: abRow } = await sb
      .from("ability_definitions")
      .select("*")
      .eq("slug", abilitySlug)
      .maybeSingle();
    if (abRow) {
      abilityAwarded = {
        slug: abRow.slug,
        name: abRow.name,
        rarity: abRow.rarity as Rarity,
        effectType: abRow.effect_type as AbilityDefinition["effectType"],
        description: abRow.description,
        cooldownMinutes: abRow.cooldown_minutes,
        coinCost: abRow.coin_cost,
        active: Boolean(abRow.active),
      };
    }
  }

  // Update capture submission & verification record before challenge/achievement evaluation
  await Promise.all([
    sb
      .from("capture_submissions")
      .update({
        verification_status: "verified",
        duplicate_classification: duplicateClassification,
        advertisement_id: adId,
        xp_awarded: totalXp,
        coins_awarded: baseCoins,
        ability_awarded_slug: abilityAwarded?.slug ?? null,
        verified_at: nowIso,
      })
      .eq("id", capture.id),
    sb
      .from("verification_results")
      .update({
        verification_status: "verified",
        is_james_advertisement: true,
        advertisement_type: cat.slug,
        encounter_type: cat.encounter_type,
        ...(params.campaignSlug ? { campaign_variant: params.campaignSlug } : {}),
        review_required: false,
        reason: params.reason,
        ...(params.reviewedBy ? { reviewed_by: params.reviewedBy, reviewed_at: nowIso } : {}),
      })
      .eq("capture_id", capture.id),
  ]);

  // Atomic idempotent XP + Coin grants
  const xpRes = await grantXp(
    capture.user_id,
    totalXp,
    "capture",
    capture.id,
    `capture_xp:${capture.id}`,
    `Verified ${cat.name} capture`
  );
  await grantCoins(
    capture.user_id,
    baseCoins,
    "capture",
    capture.id,
    `capture_coins:${capture.id}`,
    `Verified ${cat.name} capture`
  );

  // Stationary Territory Conquest (NEVER Roaming)
  let territoryClaimed = false;
  if (cat.encounter_type === "stationary" && capture.firm_id && !isRepeatCooldownActive) {
    const [{ data: firm }, { data: season }] = await Promise.all([
      sb.from("law_firms").select("territory_enabled").eq("id", capture.firm_id).maybeSingle(),
      sb
        .from("territory_seasons")
        .select("id, ends_at")
        .eq("status", "active")
        .order("season_number", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (firm?.territory_enabled && season) {
      const { data: existingClaim } = await sb
        .from("territory_claims")
        .select("id, owner_user_id, claimed_at, claim_count, eligible_captures_count")
        .eq("advertisement_id", adId)
        .eq("firm_id", capture.firm_id)
        .eq("season_id", season.id)
        .maybeSingle();

      const influence = RARITY_META[cat.rarity as Rarity].weight * 100;
      if (!existingClaim) {
        await sb.from("territory_claims").insert({
          advertisement_id: adId,
          firm_id: capture.firm_id,
          season_id: season.id,
          owner_user_id: capture.user_id,
          expires_at: season.ends_at,
          influence_value: influence,
        });
        territoryClaimed = true;
      } else if (existingClaim.owner_user_id !== capture.user_id) {
        const hoursHeld = (Date.now() - new Date(existingClaim.claimed_at).getTime()) / 3600000;
        if (hoursHeld >= 6) {
          await sb
            .from("territory_claims")
            .update({
              owner_user_id: capture.user_id,
              claimed_at: nowIso,
              claim_count: existingClaim.claim_count + 1,
              eligible_captures_count: existingClaim.eligible_captures_count + 1,
            })
            .eq("id", existingClaim.id);
          territoryClaimed = true;
        } else {
          await sb
            .from("territory_claims")
            .update({ eligible_captures_count: existingClaim.eligible_captures_count + 1 })
            .eq("id", existingClaim.id);
        }
      } else {
        await sb
          .from("territory_claims")
          .update({ eligible_captures_count: existingClaim.eligible_captures_count + 1 })
          .eq("id", existingClaim.id);
      }
    }
  }

  // Update Challenges, Bingo, and Achievements
  const completedChallenges = [
    ...(await updateChallengeProgress(capture.user_id, "verified_capture", 1, capture.id)),
    ...(cat.encounter_type === "stationary"
      ? await updateChallengeProgress(capture.user_id, "stationary_capture", 1, capture.id)
      : []),
    ...(isNewCollectible ? await updateChallengeProgress(capture.user_id, "new_collectible", 1, capture.id) : []),
    ...(await updateChallengeProgress(capture.user_id, "xp_earned", totalXp, capture.id)),
  ];

  const bingoLinesCompleted = await evaluateBingoCapture(capture.user_id, capture.id, {
    categorySlug: cat.slug,
    encounterType: cat.encounter_type as EncounterType,
    rarity: cat.rarity as Rarity,
    isNewDiscovery: duplicateClassification === "global_first" || duplicateClassification === "firm_first",
    isNewCollectible,
  });

  const unlockedAchievements = await evaluateAchievements(capture.user_id);

  const { data: finalProfile } = await sb
    .from("profiles")
    .select("level, lifetime_xp")
    .eq("id", capture.user_id)
    .single();
  const finalCalc = calculateLevelFromXp(finalProfile?.lifetime_xp || 0);

  await logAudit(capture.user_id, "capture_verified", "capture_submission", params.captureId, {
    category: params.categorySlug,
    xp: totalXp,
    coins: baseCoins,
    provider: params.provider,
  });

  return {
    captureId: capture.id,
    verificationStatus: "verified",
    provider: params.provider,
    confidence: params.confidence,
    reason: params.reason,
    advertisementType: cat.slug,
    advertisementName: cat.name,
    encounterType: cat.encounter_type as EncounterType,
    rarity: cat.rarity as Rarity,
    campaignVariant: params.campaignSlug,
    duplicateClassification,
    xpAwarded: totalXp,
    xpBreakdown,
    coinsAwarded: baseCoins,
    abilityAwarded,
    unlockedCollectible,
    isNewCollectible,
    leveledUp: xpRes.leveledUp || finalCalc.level > xpRes.newLevel,
    newLevel: finalCalc.level,
    newRankTitle: finalCalc.rankTitle,
    territoryClaimed,
    unlockedAchievements,
    completedChallenges,
    bingoLinesCompleted,
  };
}
