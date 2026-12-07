-- ============================================================================
-- JAMES GO: THE ALBERTA HUNT — Complete Supabase PostgreSQL Setup Script
-- Idempotent Schema, Hardened RLS, Atomic Server RPCs, Realtime, & Seed Data
-- ============================================================================
-- Run this entire file once in your Supabase Dashboard -> SQL Editor -> Run.
-- Safe to re-run: all DDL, policies, publications, and seed inserts are idempotent.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE SCHEMA IF NOT EXISTS private;

-- ============================================================================
-- PART 1: NORMALIZED TABLES (35 Entities)
-- ============================================================================

-- 1. User Profiles (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  avatar_id TEXT NOT NULL DEFAULT 'gavel_gold',
  banner_id TEXT NOT NULL DEFAULT 'alberta_highway',
  card_frame_id TEXT NOT NULL DEFAULT 'standard_brass',
  capture_effect_id TEXT NOT NULL DEFAULT 'verdict_flash',
  map_marker_id TEXT NOT NULL DEFAULT 'standard_pin',
  title_id TEXT NOT NULL DEFAULT 'legal_intern',
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  lifetime_xp INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_xp >= 0),
  james_coins INTEGER NOT NULL DEFAULT 75 CHECK (james_coins >= 0),
  safety_acknowledged_at TIMESTAMPTZ,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Player Preferences
CREATE TABLE IF NOT EXISTS public.player_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('light', 'dark', 'system')),
  location_sharing_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  haptics_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  allow_virtual_james BOOLEAN NOT NULL DEFAULT TRUE,
  allow_push_notifications BOOLEAN NOT NULL DEFAULT FALSE,
  notify_jamesd BOOLEAN NOT NULL DEFAULT TRUE,
  notify_group_activity BOOLEAN NOT NULL DEFAULT TRUE,
  notify_territories BOOLEAN NOT NULL DEFAULT TRUE,
  ai_disclosure_accepted_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Law Firms (Private Multiplayer Groups)
CREATE TABLE IF NOT EXISTS public.law_firms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  emblem_id TEXT NOT NULL DEFAULT 'scales_gold',
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  territory_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Law Firm Memberships
CREATE TABLE IF NOT EXISTS public.law_firm_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id UUID NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('partner', 'member')),
  muted BOOLEAN NOT NULL DEFAULT FALSE,
  participate_virtual_james BOOLEAN NOT NULL DEFAULT TRUE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (firm_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_firm_memberships_user ON public.law_firm_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_firm_memberships_firm ON public.law_firm_memberships(firm_id);

-- 5. Invitation Codes
CREATE TABLE IF NOT EXISTS public.invitation_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id UUID NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  uses_count INTEGER NOT NULL DEFAULT 0,
  max_uses INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_invitation_codes_firm ON public.invitation_codes(firm_id);

-- 6. Friend Relationships (Blocking / Muting)
CREATE TABLE IF NOT EXISTS public.friend_relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  friend_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'accepted' CHECK (status IN ('pending', 'accepted', 'blocked')),
  muted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, friend_id),
  CHECK (user_id <> friend_id)
);

-- 7. Advertisement Categories (Configurable Rarity & Rewards)
CREATE TABLE IF NOT EXISTS public.advertisement_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  encounter_type TEXT NOT NULL CHECK (encounter_type IN ('stationary', 'roaming')),
  rarity TEXT NOT NULL CHECK (rarity IN ('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical')),
  base_xp INTEGER NOT NULL CHECK (base_xp >= 0),
  base_coins INTEGER NOT NULL CHECK (base_coins >= 0),
  description TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- 8. Advertisement Campaigns
CREATE TABLE IF NOT EXISTS public.advertisement_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Advertisements (Organic World Discoveries)
CREATE TABLE IF NOT EXISTS public.advertisements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.advertisement_categories(id),
  campaign_id UUID REFERENCES public.advertisement_campaigns(id),
  encounter_type TEXT NOT NULL CHECK (encounter_type IN ('stationary', 'roaming')),
  title TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Alberta',
  approx_lat DOUBLE PRECISION,
  approx_lng DOUBLE PRECISION,
  fleet_number_hash TEXT,
  campaign_fingerprint TEXT,
  first_discovered_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  first_discovered_firm_id UUID REFERENCES public.law_firms(id) ON DELETE SET NULL,
  first_discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmation_count INTEGER NOT NULL DEFAULT 1,
  removal_reports_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'stale', 'removed')),
  thumbnail_path TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ads_encounter_status ON public.advertisements(encounter_type, status);
CREATE INDEX IF NOT EXISTS idx_ads_category_status ON public.advertisements(category_id, status);
CREATE INDEX IF NOT EXISTS idx_ads_city ON public.advertisements(city);

-- 10. Capture Submissions
CREATE TABLE IF NOT EXISTS public.capture_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  firm_id UUID REFERENCES public.law_firms(id) ON DELETE SET NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  photo_path TEXT NOT NULL,
  thumbnail_path TEXT,
  sha256_hash TEXT NOT NULL,
  perceptual_hash TEXT NOT NULL,
  submitted_category_slug TEXT,
  approx_lat DOUBLE PRECISION,
  approx_lng DOUBLE PRECISION,
  city TEXT NOT NULL DEFAULT 'Alberta',
  location_shared BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'manual_review', 'rejected')),
  duplicate_classification TEXT NOT NULL DEFAULT 'personal_first'
    CHECK (duplicate_classification IN ('global_first', 'firm_first', 'personal_first', 'repeat_encounter', 'blocked_duplicate')),
  advertisement_id UUID REFERENCES public.advertisements(id) ON DELETE SET NULL,
  xp_awarded INTEGER NOT NULL DEFAULT 0,
  coins_awarded INTEGER NOT NULL DEFAULT 0,
  ability_awarded_slug TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_captures_user_created ON public.capture_submissions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_captures_firm_status ON public.capture_submissions(firm_id, verification_status, verified_at DESC);
CREATE INDEX IF NOT EXISTS idx_captures_sha256 ON public.capture_submissions(sha256_hash);
CREATE INDEX IF NOT EXISTS idx_captures_status ON public.capture_submissions(verification_status);

-- 11. Verification Results
CREATE TABLE IF NOT EXISTS public.verification_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  capture_id UUID NOT NULL UNIQUE REFERENCES public.capture_submissions(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('gemini', 'manual')),
  model_name TEXT,
  is_james_advertisement BOOLEAN NOT NULL DEFAULT FALSE,
  confidence DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (confidence >= 0 AND confidence <= 1),
  advertisement_type TEXT,
  encounter_type TEXT CHECK (encounter_type IN ('stationary', 'roaming')),
  campaign_variant TEXT,
  visible_text JSONB NOT NULL DEFAULT '[]'::jsonb,
  fleet_number TEXT,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('verified', 'manual_review', 'rejected')),
  review_required BOOLEAN NOT NULL DEFAULT FALSE,
  reason TEXT NOT NULL DEFAULT '',
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  raw_response JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Advertisement Sightings
CREATE TABLE IF NOT EXISTS public.advertisement_sightings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  advertisement_id UUID NOT NULL REFERENCES public.advertisements(id) ON DELETE CASCADE,
  capture_id UUID NOT NULL REFERENCES public.capture_submissions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  firm_id UUID REFERENCES public.law_firms(id) ON DELETE SET NULL,
  city TEXT NOT NULL DEFAULT 'Alberta',
  approx_lat DOUBLE PRECISION,
  approx_lng DOUBLE PRECISION,
  sighting_date DATE NOT NULL DEFAULT CURRENT_DATE,
  is_delayed_roaming BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Collectible Definitions (Jamesdex Cards)
CREATE TABLE IF NOT EXISTS public.collectible_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  category_slug TEXT,
  campaign_slug TEXT,
  rarity TEXT NOT NULL CHECK (rarity IN ('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical')),
  flavor_text TEXT NOT NULL DEFAULT '',
  art_motif TEXT NOT NULL DEFAULT 'scales',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- 14. Player Collections
CREATE TABLE IF NOT EXISTS public.player_collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  collectible_id UUID NOT NULL REFERENCES public.collectible_definitions(id) ON DELETE CASCADE,
  first_capture_id UUID REFERENCES public.capture_submissions(id) ON DELETE SET NULL,
  capture_count INTEGER NOT NULL DEFAULT 1,
  first_discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, collectible_id)
);
CREATE INDEX IF NOT EXISTS idx_player_collections_user ON public.player_collections(user_id);

-- 15. XP Transactions (Atomic, Idempotent Ledger)
CREATE TABLE IF NOT EXISTS public.xp_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_xp_tx_user_created ON public.xp_transactions(user_id, created_at DESC);

-- 16. Coin Transactions (Atomic, Idempotent Ledger)
CREATE TABLE IF NOT EXISTS public.coin_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_coin_tx_user_created ON public.coin_transactions(user_id, created_at DESC);

-- 17. Ability Definitions
CREATE TABLE IF NOT EXISTS public.ability_definitions (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK (rarity IN ('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical')),
  effect_type TEXT NOT NULL,
  description TEXT NOT NULL,
  cooldown_minutes INTEGER NOT NULL DEFAULT 15,
  coin_cost INTEGER NOT NULL DEFAULT 50,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 18. Player Inventories
CREATE TABLE IF NOT EXISTS public.player_inventories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ability_slug TEXT NOT NULL REFERENCES public.ability_definitions(slug),
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  last_used_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, ability_slug)
);

-- 19. Player Temporary Immunity Shields
CREATE TABLE IF NOT EXISTS public.player_immunity (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

-- 20. Multiplayer Interactions (Virtual James'd)
CREATE TABLE IF NOT EXISTS public.multiplayer_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id UUID NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  ability_slug TEXT NOT NULL REFERENCES public.ability_definitions(slug),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked', 'countered', 'dismissed', 'resolved')),
  counter_ability_slug TEXT,
  points_delta INTEGER NOT NULL DEFAULT 15,
  trigger_capture_id UUID REFERENCES public.capture_submissions(id) ON DELETE SET NULL,
  message TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_interactions_firm ON public.multiplayer_interactions(firm_id, created_at DESC);

-- 21. Territory Seasons
CREATE TABLE IF NOT EXISTS public.territory_seasons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  season_number INTEGER NOT NULL UNIQUE,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
  reset_ownership_on_end BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 22. Territory Claims (Stationary Ads Only)
CREATE TABLE IF NOT EXISTS public.territory_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  advertisement_id UUID NOT NULL REFERENCES public.advertisements(id) ON DELETE CASCADE,
  firm_id UUID NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  season_id UUID NOT NULL REFERENCES public.territory_seasons(id) ON DELETE CASCADE,
  owner_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  claim_count INTEGER NOT NULL DEFAULT 1,
  eligible_captures_count INTEGER NOT NULL DEFAULT 1,
  influence_value INTEGER NOT NULL DEFAULT 100,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (advertisement_id, firm_id, season_id)
);

-- 23. Challenges
CREATE TABLE IF NOT EXISTS public.challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  cadence TEXT NOT NULL CHECK (cadence IN ('daily', 'weekly', 'event')),
  goal_type TEXT NOT NULL,
  goal_target INTEGER NOT NULL DEFAULT 1,
  reward_xp INTEGER NOT NULL DEFAULT 150,
  reward_coins INTEGER NOT NULL DEFAULT 25,
  reward_ability_slug TEXT,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 24. Player Challenge Progress
CREATE TABLE IF NOT EXISTS public.player_challenge_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  challenge_id UUID NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  progress INTEGER NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ,
  claimed_at TIMESTAMPTZ,
  UNIQUE (user_id, challenge_id, period_key)
);

-- 25. Achievements
CREATE TABLE IF NOT EXISTS public.achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  requirement_type TEXT NOT NULL,
  requirement_target INTEGER NOT NULL DEFAULT 1,
  rarity TEXT NOT NULL CHECK (rarity IN ('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical')),
  reward_xp INTEGER NOT NULL DEFAULT 250,
  reward_coins INTEGER NOT NULL DEFAULT 50,
  badge_icon TEXT NOT NULL DEFAULT 'award',
  active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 26. Player Achievements
CREATE TABLE IF NOT EXISTS public.player_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  progress INTEGER NOT NULL DEFAULT 0,
  unlocked_at TIMESTAMPTZ,
  UNIQUE (user_id, achievement_id)
);

-- 27. James Bingo Boards (3x3)
CREATE TABLE IF NOT EXISTS public.bingo_boards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  week_key TEXT NOT NULL,
  squares JSONB NOT NULL,
  completed_lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  full_board_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, week_key)
);

-- 28. Leaderboard Snapshots
CREATE TABLE IF NOT EXISTS public.leaderboard_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id UUID NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  period_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  category TEXT NOT NULL,
  standings JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 29. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications(user_id, created_at DESC);

-- 30. Store Items (Fictional James Coins Only)
CREATE TABLE IF NOT EXISTS public.store_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('ability', 'avatar', 'banner', 'card_frame', 'capture_effect', 'firm_emblem', 'title', 'map_marker')),
  rarity TEXT NOT NULL CHECK (rarity IN ('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical')),
  price_coins INTEGER NOT NULL CHECK (price_coins >= 0),
  description TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 31. Store Purchases
CREATE TABLE IF NOT EXISTS public.store_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  store_item_id UUID NOT NULL REFERENCES public.store_items(id) ON DELETE RESTRICT,
  price_paid INTEGER NOT NULL CHECK (price_paid >= 0),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 32. Moderation Reports
CREATE TABLE IF NOT EXISTS public.moderation_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 33. Application Settings
CREATE TABLE IF NOT EXISTS public.application_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 34. Special Events
CREATE TABLE IF NOT EXISTS public.special_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  xp_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  coin_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 35. Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- ============================================================================
-- PART 2: PRIVATE SECURITY HELPERS & ATOMIC SERVER-ONLY LEDGER RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION private.is_admin() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND role = 'admin' AND deleted_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION private.is_firm_member(target_firm_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.law_firm_memberships
    WHERE firm_id = target_firm_id AND user_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;
REVOKE ALL ON FUNCTION private.is_firm_member(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_firm_member(UUID) TO authenticated;

-- Server-only atomic idempotent XP grant (callable ONLY with SUPABASE_SECRET_KEY / service_role)
CREATE OR REPLACE FUNCTION public.server_grant_xp(
  p_user_id UUID,
  p_amount INTEGER,
  p_source_type TEXT,
  p_source_id TEXT,
  p_idempotency_key TEXT,
  p_description TEXT
) RETURNS TABLE (granted BOOLEAN, new_lifetime_xp INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_inserted INTEGER;
  v_xp INTEGER;
BEGIN
  IF p_amount = 0 THEN
    SELECT lifetime_xp INTO v_xp FROM public.profiles WHERE id = p_user_id;
    RETURN QUERY SELECT FALSE, COALESCE(v_xp, 0);
    RETURN;
  END IF;

  INSERT INTO public.xp_transactions (user_id, amount, source_type, source_id, idempotency_key, description)
  VALUES (p_user_id, p_amount, p_source_type, p_source_id, p_idempotency_key, p_description)
  ON CONFLICT (idempotency_key) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  IF v_inserted > 0 THEN
    UPDATE public.profiles
    SET lifetime_xp = GREATEST(0, lifetime_xp + p_amount), updated_at = NOW()
    WHERE id = p_user_id
    RETURNING lifetime_xp INTO v_xp;
    RETURN QUERY SELECT TRUE, COALESCE(v_xp, 0);
  ELSE
    SELECT lifetime_xp INTO v_xp FROM public.profiles WHERE id = p_user_id;
    RETURN QUERY SELECT FALSE, COALESCE(v_xp, 0);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.server_grant_xp(UUID, INTEGER, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_grant_xp(UUID, INTEGER, TEXT, TEXT, TEXT, TEXT) TO service_role;

-- Server-only atomic idempotent Coin credit/debit
CREATE OR REPLACE FUNCTION public.server_grant_coins(
  p_user_id UUID,
  p_amount INTEGER,
  p_source_type TEXT,
  p_source_id TEXT,
  p_idempotency_key TEXT,
  p_description TEXT
) RETURNS TABLE (granted BOOLEAN, new_balance INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_current INTEGER;
  v_inserted INTEGER;
  v_balance INTEGER;
BEGIN
  SELECT james_coins INTO v_current FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF v_current IS NULL THEN
    RAISE EXCEPTION 'Player profile not found';
  END IF;

  IF p_amount < 0 AND (v_current + p_amount) < 0 THEN
    RAISE EXCEPTION 'Insufficient James Coins';
  END IF;

  IF p_amount = 0 THEN
    RETURN QUERY SELECT FALSE, v_current;
    RETURN;
  END IF;

  INSERT INTO public.coin_transactions (user_id, amount, source_type, source_id, idempotency_key, description)
  VALUES (p_user_id, p_amount, p_source_type, p_source_id, p_idempotency_key, p_description)
  ON CONFLICT (idempotency_key) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  IF v_inserted > 0 THEN
    UPDATE public.profiles
    SET james_coins = james_coins + p_amount, updated_at = NOW()
    WHERE id = p_user_id
    RETURNING james_coins INTO v_balance;
    RETURN QUERY SELECT TRUE, v_balance;
  ELSE
    RETURN QUERY SELECT FALSE, v_current;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.server_grant_coins(UUID, INTEGER, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_grant_coins(UUID, INTEGER, TEXT, TEXT, TEXT, TEXT) TO service_role;

-- Server-only atomic Ability Inventory increment
CREATE OR REPLACE FUNCTION public.server_grant_ability(
  p_user_id UUID,
  p_ability_slug TEXT,
  p_qty INTEGER
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.player_inventories (user_id, ability_slug, quantity, updated_at)
  VALUES (p_user_id, p_ability_slug, GREATEST(0, p_qty), NOW())
  ON CONFLICT (user_id, ability_slug) DO UPDATE
  SET quantity = GREATEST(0, public.player_inventories.quantity + EXCLUDED.quantity),
      updated_at = NOW();
END;
$$;

REVOKE ALL ON FUNCTION public.server_grant_ability(UUID, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_grant_ability(UUID, TEXT, INTEGER) TO service_role;

-- ============================================================================
-- PART 3: HARDENED ROW LEVEL SECURITY ON ALL PUBLIC TABLES
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
  END LOOP;
END $$;

-- Read-only catalog tables for authenticated users (and anon for public categories/events)
DROP POLICY IF EXISTS "ref_categories_read" ON public.advertisement_categories;
CREATE POLICY "ref_categories_read" ON public.advertisement_categories FOR SELECT TO anon, authenticated USING (active = TRUE);

DROP POLICY IF EXISTS "ref_campaigns_read" ON public.advertisement_campaigns;
CREATE POLICY "ref_campaigns_read" ON public.advertisement_campaigns FOR SELECT TO authenticated USING (active = TRUE);

DROP POLICY IF EXISTS "ref_collectibles_read" ON public.collectible_definitions;
CREATE POLICY "ref_collectibles_read" ON public.collectible_definitions FOR SELECT TO authenticated USING (active = TRUE);

DROP POLICY IF EXISTS "ref_abilities_read" ON public.ability_definitions;
CREATE POLICY "ref_abilities_read" ON public.ability_definitions FOR SELECT TO authenticated USING (active = TRUE);

DROP POLICY IF EXISTS "ref_challenges_read" ON public.challenges;
CREATE POLICY "ref_challenges_read" ON public.challenges FOR SELECT TO authenticated USING (active = TRUE);

DROP POLICY IF EXISTS "ref_achievements_read" ON public.achievements;
CREATE POLICY "ref_achievements_read" ON public.achievements FOR SELECT TO authenticated USING (active = TRUE);

DROP POLICY IF EXISTS "ref_store_read" ON public.store_items;
CREATE POLICY "ref_store_read" ON public.store_items FOR SELECT TO authenticated USING (active = TRUE);

DROP POLICY IF EXISTS "ref_seasons_read" ON public.territory_seasons;
CREATE POLICY "ref_seasons_read" ON public.territory_seasons FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "ref_events_read" ON public.special_events;
CREATE POLICY "ref_events_read" ON public.special_events FOR SELECT TO anon, authenticated USING (active = TRUE);

DROP POLICY IF EXISTS "ref_settings_admin_read" ON public.application_settings;
CREATE POLICY "ref_settings_admin_read" ON public.application_settings FOR SELECT TO authenticated USING (private.is_admin());

-- Profiles: read self, shared Law Firm peers, or admin (NEVER allow direct client XP/coin/role updates!)
DROP POLICY IF EXISTS "profiles_select_self_or_firm" ON public.profiles;
CREATE POLICY "profiles_select_self_or_firm" ON public.profiles FOR SELECT TO authenticated
USING (
  id = (SELECT auth.uid())
  OR private.is_admin()
  OR EXISTS (
    SELECT 1 FROM public.law_firm_memberships m1
    JOIN public.law_firm_memberships m2 ON m1.firm_id = m2.firm_id
    WHERE m1.user_id = (SELECT auth.uid()) AND m2.user_id = profiles.id
  )
);

-- Preferences: owner read/update only
DROP POLICY IF EXISTS "preferences_owner_select" ON public.player_preferences;
CREATE POLICY "preferences_owner_select" ON public.player_preferences FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "preferences_owner_update" ON public.player_preferences;
CREATE POLICY "preferences_owner_update" ON public.player_preferences FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

-- Law Firms & Memberships: strictly private to members & admins
DROP POLICY IF EXISTS "firms_member_select" ON public.law_firms;
CREATE POLICY "firms_member_select" ON public.law_firms FOR SELECT TO authenticated
USING (private.is_firm_member(id) OR private.is_admin());

DROP POLICY IF EXISTS "memberships_firm_select" ON public.law_firm_memberships;
CREATE POLICY "memberships_firm_select" ON public.law_firm_memberships FOR SELECT TO authenticated
USING (private.is_firm_member(firm_id) OR private.is_admin());

DROP POLICY IF EXISTS "invites_partner_select" ON public.invitation_codes;
CREATE POLICY "invites_partner_select" ON public.invitation_codes FOR SELECT TO authenticated
USING (
  private.is_admin() OR EXISTS (
    SELECT 1 FROM public.law_firm_memberships
    WHERE firm_id = invitation_codes.firm_id AND user_id = (SELECT auth.uid()) AND role = 'partner'
  )
);

DROP POLICY IF EXISTS "friends_owner_select" ON public.friend_relationships;
CREATE POLICY "friends_owner_select" ON public.friend_relationships FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

-- Captures & Verifications: private to owner, firm peers (for Realtime capture alerts), or admin
DROP POLICY IF EXISTS "captures_owner_or_firm_select" ON public.capture_submissions;
CREATE POLICY "captures_owner_or_firm_select" ON public.capture_submissions FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR private.is_admin()
  OR (firm_id IS NOT NULL AND verification_status = 'verified' AND private.is_firm_member(firm_id))
);

DROP POLICY IF EXISTS "verifications_owner_or_admin" ON public.verification_results;
CREATE POLICY "verifications_owner_or_admin" ON public.verification_results FOR SELECT TO authenticated
USING (
  private.is_admin() OR EXISTS (
    SELECT 1 FROM public.capture_submissions c
    WHERE c.id = verification_results.capture_id AND c.user_id = (SELECT auth.uid())
  )
);

-- Advertisements & Sightings
DROP POLICY IF EXISTS "ads_authenticated_select" ON public.advertisements;
CREATE POLICY "ads_authenticated_select" ON public.advertisements FOR SELECT TO authenticated
USING (status <> 'removed' OR private.is_admin());

DROP POLICY IF EXISTS "sightings_owner_or_firm" ON public.advertisement_sightings;
CREATE POLICY "sightings_owner_or_firm" ON public.advertisement_sightings FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR (firm_id IS NOT NULL AND private.is_firm_member(firm_id)) OR private.is_admin());

-- Read-only player ledgers & progression (all writes happen server-side via SUPABASE_SECRET_KEY)
DROP POLICY IF EXISTS "collections_owner_select" ON public.player_collections;
CREATE POLICY "collections_owner_select" ON public.player_collections FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR private.is_admin());

DROP POLICY IF EXISTS "xp_tx_owner_select" ON public.xp_transactions;
CREATE POLICY "xp_tx_owner_select" ON public.xp_transactions FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR private.is_admin());

DROP POLICY IF EXISTS "coin_tx_owner_select" ON public.coin_transactions;
CREATE POLICY "coin_tx_owner_select" ON public.coin_transactions FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR private.is_admin());

DROP POLICY IF EXISTS "inventories_owner_select" ON public.player_inventories;
CREATE POLICY "inventories_owner_select" ON public.player_inventories FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR private.is_admin());

DROP POLICY IF EXISTS "immunity_owner_select" ON public.player_immunity;
CREATE POLICY "immunity_owner_select" ON public.player_immunity FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR private.is_admin());

DROP POLICY IF EXISTS "interactions_firm_select" ON public.multiplayer_interactions;
CREATE POLICY "interactions_firm_select" ON public.multiplayer_interactions FOR SELECT TO authenticated
USING (private.is_firm_member(firm_id) OR private.is_admin());

DROP POLICY IF EXISTS "territories_firm_select" ON public.territory_claims;
CREATE POLICY "territories_firm_select" ON public.territory_claims FOR SELECT TO authenticated
USING (private.is_firm_member(firm_id) OR private.is_admin());

DROP POLICY IF EXISTS "challenge_prog_owner_select" ON public.player_challenge_progress;
CREATE POLICY "challenge_prog_owner_select" ON public.player_challenge_progress FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR private.is_admin());

DROP POLICY IF EXISTS "achievements_owner_select" ON public.player_achievements;
CREATE POLICY "achievements_owner_select" ON public.player_achievements FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR private.is_admin());

DROP POLICY IF EXISTS "bingo_owner_select" ON public.bingo_boards;
CREATE POLICY "bingo_owner_select" ON public.bingo_boards FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR private.is_admin());

DROP POLICY IF EXISTS "snapshots_firm_select" ON public.leaderboard_snapshots;
CREATE POLICY "snapshots_firm_select" ON public.leaderboard_snapshots FOR SELECT TO authenticated
USING (private.is_firm_member(firm_id) OR private.is_admin());

DROP POLICY IF EXISTS "notifications_owner_select" ON public.notifications;
CREATE POLICY "notifications_owner_select" ON public.notifications FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "notifications_owner_update" ON public.notifications;
CREATE POLICY "notifications_owner_update" ON public.notifications FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "store_purchases_owner_select" ON public.store_purchases;
CREATE POLICY "store_purchases_owner_select" ON public.store_purchases FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR private.is_admin());

DROP POLICY IF EXISTS "reports_reporter_or_admin" ON public.moderation_reports;
CREATE POLICY "reports_reporter_or_admin" ON public.moderation_reports FOR SELECT TO authenticated
USING (reporter_id = (SELECT auth.uid()) OR private.is_admin());

DROP POLICY IF EXISTS "audit_logs_admin_select" ON public.audit_logs;
CREATE POLICY "audit_logs_admin_select" ON public.audit_logs FOR SELECT TO authenticated
USING (private.is_admin());

-- Private Storage Bucket Policies (capture-photos)
DROP POLICY IF EXISTS "capture_photos_owner_read" ON storage.objects;
CREATE POLICY "capture_photos_owner_read" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'capture-photos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

-- ============================================================================
-- PART 4: SUPABASE REALTIME PUBLICATION
-- ============================================================================

DO $$
DECLARE
  rt_tbl TEXT;
BEGIN
  FOREACH rt_tbl IN ARRAY ARRAY[
    'capture_submissions',
    'multiplayer_interactions',
    'territory_claims',
    'notifications'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = rt_tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', rt_tbl);
    END IF;
  END LOOP;
END $$;

-- ============================================================================
-- PART 5: IDEMPOTENT GAME BALANCING & REFERENCE SEED DATA
-- ============================================================================

-- 13 Advertisement Categories
INSERT INTO public.advertisement_categories (slug, name, encounter_type, rarity, base_xp, base_coins, description, sort_order) VALUES
  ('bus_shelter', 'Bus Shelter Advertisement', 'stationary', 'common', 100, 10, 'Illuminated transit shelter panel spotted along Alberta commuter routes.', 1),
  ('bus_stop', 'Bus Stop Advertisement', 'stationary', 'common', 100, 10, 'Bench, poster, or pole-mounted sign at a local municipal bus stop.', 2),
  ('shopping_centre_ad', 'Shopping Centre Advertisement', 'stationary', 'common', 120, 12, 'Mall directory panel, atrium kiosk, or shopping centre concourse display.', 3),
  ('indoor_poster', 'Indoor Poster', 'stationary', 'common', 100, 10, 'Arena, recreation centre, or indoor walkway poster.', 4),
  ('bus_side', 'Bus-Side Advertisement', 'roaming', 'uncommon', 200, 20, 'King-size side banner cruising on Calgary Transit or ETS buses.', 5),
  ('bus_rear', 'Bus-Rear Advertisement', 'roaming', 'uncommon', 200, 20, 'Tail-end transit panel spotted while safely stationary.', 6),
  ('roadside_billboard', 'Roadside Billboard', 'stationary', 'rare', 300, 30, 'Classic highway or arterial roadside billboard across Alberta.', 7),
  ('building_ad', 'Building Advertisement', 'stationary', 'rare', 350, 35, 'Large-format exterior wall mural or building banner.', 8),
  ('train_lrt_ad', 'Train / LRT Advertisement', 'roaming', 'epic', 425, 42, 'Exterior panel or interior car card on Calgary CTrain or Edmonton LRT.', 9),
  ('digital_billboard', 'Digital Billboard', 'stationary', 'epic', 450, 45, 'High-brightness LED roadside or urban digital advertising screen.', 10),
  ('unusual_format', 'Unusual Advertisement Format', 'stationary', 'epic', 500, 50, 'Specialty placement such as rink boards, transit pillars, or unique signage.', 11),
  ('wrapped_bus', 'Fully Wrapped Bus', 'roaming', 'legendary', 750, 75, 'Full-body yellow-and-black transit wrap rolling through the city.', 12),
  ('wrapped_train', 'Fully Wrapped Train', 'roaming', 'mythical', 1000, 100, 'Mythical CTrain or Edmonton LRT car wrapped end-to-end.', 13)
ON CONFLICT (slug) DO NOTHING;

-- 4 Campaigns
INSERT INTO public.advertisement_campaigns (slug, name, description) VALUES
  ('heavy_hitters', 'The Heavy Hitters in Injury Law', 'Flagship bold yellow-and-black team billboard and transit campaign.'),
  ('injury_law_team', 'Injury Law Team Edition', 'Full legal team portrait placement seen across Alberta corridors.'),
  ('red_black_verdict', 'Red & Black Verdict Edition', 'Secondary red, white, and black high-contrast layout.'),
  ('transit_justice', 'Alberta Transit Justice', 'Specialized municipal bus and LRT rail wrap campaign.')
ON CONFLICT (slug) DO NOTHING;

-- 14 Original Jamesdex Collectible Cards
INSERT INTO public.collectible_definitions (slug, name, subtitle, category_slug, campaign_slug, rarity, flavor_text, art_motif, sort_order) VALUES
  ('the-original-james', 'The Original James', 'Case File #001 • Classic Sighting', 'bus_shelter', 'heavy_hitters', 'common', 'Where every Alberta legend begins—spotted waiting safely at a prairie bus shelter.', 'scales', 1),
  ('bus-stop-james', 'Bus Stop James', 'Case File #002 • Curbside Counsel', 'bus_stop', NULL, 'common', 'Holding court on a municipal bench from Calgary to Grande Prairie.', 'bench', 2),
  ('concourse-james', 'Concourse Counsel', 'Case File #003 • Indoor Edition', 'indoor_poster', NULL, 'common', 'Indoor jurisdiction—spotted inside arenas, rec centres, and pedestrian walkways.', 'pillar', 3),
  ('mall-verdict-james', 'Shopping Centre Counsel', 'Case File #004 • Atrium Display', 'shopping_centre_ad', 'injury_law_team', 'common', 'Holding court between the food court and the escalators at an Alberta mall.', 'pillar', 4),
  ('transit-james', 'Transit James', 'Case File #005 • Roaming Cruiser', 'bus_side', 'transit_justice', 'uncommon', 'Forty feet of yellow-and-black authority rolling smoothly down 17th Ave or Jasper Ave.', 'bus', 5),
  ('tailgate-verdict', 'Rear-View Verdict', 'Case File #006 • Bus-Rear Sighting', 'bus_rear', NULL, 'uncommon', 'Caught safely from the sidewalk while the bus idled at a red light.', 'shield', 6),
  ('billboard-james', 'Billboard James', 'Case File #007 • Arterial Authority', 'roadside_billboard', 'heavy_hitters', 'rare', 'Towering above Alberta traffic with unmistakable high-contrast typography.', 'billboard', 7),
  ('highway-james', 'Highway James', 'Case File #008 • QEII Corridor', 'building_ad', 'injury_law_team', 'rare', 'Architectural scale litigation—impossible to miss across the city skyline.', 'building', 8),
  ('rail-counsel-james', 'Rail Counsel James', 'Case File #009 • CTrain & LRT Panel', 'train_lrt_ad', 'transit_justice', 'epic', 'Gliding into the station platform along Calgary''s Red/Blue Line or Edmonton''s Capital Line.', 'train_crown', 9),
  ('digital-james', 'Digital James', 'Case File #010 • LED Litigation', 'digital_billboard', NULL, 'epic', 'Rotating on a 10-second LED loop—timing the shutter takes courtroom precision.', 'spark', 10),
  ('nighttime-james', 'Nighttime James', 'Case File #011 • After-Hours Verdict', 'unusual_format', 'red_black_verdict', 'epic', 'Spotted in an unexpected venue or specialty display where nobody expected counsel.', 'moon_gavel', 11),
  ('legendary-bus-james', 'Legendary Bus James', 'Case File #012 • Full-Body Wrap', 'wrapped_bus', 'transit_justice', 'legendary', 'Bumper-to-bumper heavy hitter energy. Every friend in the Law Firm will hear about this one.', 'crown_bus', 12),
  ('supreme-transit-james', 'Supreme Transit James', 'Case File #013 • Mythical Rail Wrap', 'wrapped_train', 'transit_justice', 'mythical', 'The white whale of Alberta transit. A full-car CTrain or Edmonton LRT wrap.', 'train_crown', 13),
  ('the-golden-attorney', 'The Golden Attorney', 'Case File #014 • Prestige Collectible', NULL, NULL, 'mythical', 'Awarded exclusively to collectors who capture at least 5 distinct advertisement categories.', 'golden_scales', 14)
ON CONFLICT (slug) DO NOTHING;

-- 8 Virtual James Abilities
INSERT INTO public.ability_definitions (slug, name, rarity, effect_type, description, cooldown_minutes, coin_cost) VALUES
  ('jamesd', 'James''d', 'common', 'offense', 'Sends a playful virtual James notification to a consenting friend in your Law Firm.', 5, 25),
  ('objection', 'Objection!', 'common', 'defense', 'Blocks an incoming virtual James notification before it scores.', 5, 25),
  ('counterclaim', 'Counterclaim', 'uncommon', 'counter', 'Reverses an incoming virtual James straight back to the sender for bonus points.', 15, 50),
  ('double_damages', 'Double Damages', 'rare', 'boost', 'Doubles the virtual James competitive score of your strike.', 30, 80),
  ('case_dismissed', 'Case Dismissed', 'rare', 'cancel', 'Dismisses any incoming virtual effect cleanly with zero score conceded.', 30, 80),
  ('legal_immunity', 'Legal Immunity', 'epic', 'shield', 'Grants temporary virtual immunity in your Law Firm for 6 hours.', 180, 140),
  ('class_action', 'Class Action', 'legendary', 'aoe', 'Sends a virtual James simultaneously to all participating Law Firm members.', 240, 220),
  ('supreme_ruling', 'Supreme Ruling', 'mythical', 'ultimate', 'Issues a landmark virtual verdict granting +50 competitive Virtual James score.', 360, 350)
ON CONFLICT (slug) DO NOTHING;

-- 13 Achievements
INSERT INTO public.achievements (slug, name, description, requirement_type, requirement_target, rarity, reward_xp, reward_coins, badge_icon) VALUES
  ('first_offence', 'First Offence', 'Complete your first verified advertisement capture.', 'verified_captures', 1, 'common', 250, 30, 'camera'),
  ('public_transit_menace', 'Public Transit Menace', 'Collect 25 unique roaming transit advertisements.', 'roaming_captures', 25, 'epic', 750, 100, 'bus'),
  ('billboard_specialist', 'Billboard Specialist', 'Collect 10 unique roadside or digital billboards.', 'billboard_captures', 10, 'rare', 500, 65, 'landmark'),
  ('heavy_hitter', 'Heavy Hitter', 'Earn 10,000 lifetime XP.', 'lifetime_xp', 10000, 'epic', 500, 100, 'zap'),
  ('legal_legend', 'Legal Legend', 'Reach player level 50 (Supreme James).', 'level', 50, 'legendary', 1500, 250, 'crown'),
  ('objection_sustained', 'Objection Sustained', 'Successfully block 10 incoming virtual James interactions.', 'blocks_count', 10, 'rare', 400, 60, 'shield'),
  ('class_action', 'Class Action', 'Activate a Class Action ability in a Law Firm.', 'class_action_used', 1, 'legendary', 600, 90, 'users'),
  ('james_completionist', 'James Completionist', 'Unlock at least 10 unique Jamesdex collectibles.', 'collectibles_count', 10, 'legendary', 1000, 200, 'book-open'),
  ('founding_partner', 'Founding Partner', 'Found your own private Law Firm.', 'firms_created', 1, 'uncommon', 250, 40, 'briefcase'),
  ('alberta_explorer', 'Alberta Explorer', 'Verify captures across 3 or more Alberta communities.', 'distinct_cities', 3, 'rare', 500, 75, 'map-pin'),
  ('mythical_discovery', 'Mythical Discovery', 'Collect a Mythical Fully Wrapped Train advertisement.', 'mythical_captures', 1, 'mythical', 1000, 150, 'sparkles'),
  ('the_golden_james', 'The Golden James', 'Unlock The Golden Attorney prestige Jamesdex card.', 'golden_attorney', 1, 'mythical', 1000, 200, 'award'),
  ('repeat_customer', 'Repeat Customer', 'Collect 100 unique advertisements across Alberta.', 'unique_ads', 100, 'mythical', 2000, 400, 'trophy')
ON CONFLICT (slug) DO NOTHING;

-- 6 Daily & Weekly Challenges
INSERT INTO public.challenges (slug, title, description, cadence, goal_type, goal_target, reward_xp, reward_coins, reward_ability_slug) VALUES
  ('daily_any_capture', 'Daily Docket', 'Capture any verified James advertisement while safely stationary.', 'daily', 'verified_capture', 1, 150, 20, 'jamesd'),
  ('daily_use_ability', 'Courtroom Banter', 'Use a Virtual James or Objection! ability inside your Law Firm.', 'daily', 'use_ability', 1, 100, 15, 'objection'),
  ('daily_new_category', 'Fresh Precedent', 'Collect a previously uncollected Jamesdex card or category.', 'daily', 'new_collectible', 1, 200, 30, NULL),
  ('weekly_five_captures', 'Heavy Hitter Week', 'Capture 5 unique advertisements this week.', 'weekly', 'verified_capture', 5, 600, 80, 'double_damages'),
  ('weekly_new_stationary', 'Territory Scout', 'Discover or reconfirm a stationary advertisement on the Alberta map.', 'weekly', 'stationary_capture', 2, 400, 55, 'counterclaim'),
  ('weekly_xp_2000', 'Billable Hours', 'Earn 2,000 XP from verified hunts and milestones this week.', 'weekly', 'xp_earned', 2000, 500, 75, 'legal_immunity')
ON CONFLICT (slug) DO NOTHING;

-- 14 Store Items (The Legal Department — Fictional Coins Only)
INSERT INTO public.store_items (slug, name, category, rarity, price_coins, description, metadata) VALUES
  ('ability_jamesd', 'James''d Ability Pack', 'ability', 'common', 25, 'Adds +1 James''d virtual ability to your courtroom inventory.', '{"abilitySlug":"jamesd","quantity":1}'::jsonb),
  ('ability_objection', 'Objection! Defense Card', 'ability', 'common', 25, 'Adds +1 Objection! block ability to deflect an incoming James.', '{"abilitySlug":"objection","quantity":1}'::jsonb),
  ('ability_counterclaim', 'Counterclaim Filing', 'ability', 'uncommon', 50, 'Adds +1 Counterclaim ability to reverse an incoming strike.', '{"abilitySlug":"counterclaim","quantity":1}'::jsonb),
  ('ability_double_damages', 'Double Damages Multiplier', 'ability', 'rare', 80, 'Adds +1 Double Damages boost ability.', '{"abilitySlug":"double_damages","quantity":1}'::jsonb),
  ('ability_legal_immunity', 'Legal Immunity Writ', 'ability', 'epic', 140, 'Adds +1 Legal Immunity shield for 6 hours of virtual protection.', '{"abilitySlug":"legal_immunity","quantity":1}'::jsonb),
  ('ability_class_action', 'Class Action Summons', 'ability', 'legendary', 220, 'Adds +1 Legendary Class Action ability affecting the entire Law Firm.', '{"abilitySlug":"class_action","quantity":1}'::jsonb),
  ('avatar_brass_scales', 'Brass Scales Emblem', 'avatar', 'uncommon', 60, 'Clean gold-on-obsidian scales profile emblem.', '{"avatarId":"brass_scales"}'::jsonb),
  ('avatar_supreme_gavel', 'Supreme Gavel Crest', 'avatar', 'epic', 150, 'High-contrast verdict gavel avatar badge.', '{"avatarId":"supreme_gavel"}'::jsonb),
  ('banner_qe2_sunset', 'QEII Corridor Banner', 'banner', 'rare', 90, 'Alberta highway horizon profile banner.', '{"bannerId":"qe2_sunset"}'::jsonb),
  ('frame_verdict_gold', 'Gold Verdict Card Frame', 'card_frame', 'legendary', 200, 'Precision metallic gold border for your Jamesdex showcase.', '{"cardFrameId":"verdict_gold"}'::jsonb),
  ('effect_gavel_slam', 'Gavel Slam Reveal', 'capture_effect', 'rare', 110, 'Kinetic gavel stamp celebration upon verified captures.', '{"captureEffectId":"gavel_slam"}'::jsonb),
  ('emblem_heavy_shield', 'Heavy Hitters Shield', 'firm_emblem', 'epic', 160, 'Prestige Law Firm crest unlockable for your group.', '{"emblemId":"heavy_shield"}'::jsonb),
  ('title_heavy_hitter', 'Title: Certified Heavy Hitter', 'title', 'rare', 120, 'Display ''Certified Heavy Hitter'' beneath your name on Law Firm leaderboards.', '{"titleId":"certified_heavy_hitter"}'::jsonb),
  ('marker_gold_pillar', 'Courthouse Pillar Pin', 'map_marker', 'uncommon', 75, 'Custom gold courthouse marker styling for your claimed territories.', '{"mapMarkerId":"gold_pillar"}'::jsonb)
ON CONFLICT (slug) DO NOTHING;

-- Season 1 & Active Launch Event
INSERT INTO public.territory_seasons (name, season_number, starts_at, ends_at, status, reset_ownership_on_end) VALUES
  ('Season 1 — The Alberta Hunt', 1, NOW(), NOW() + INTERVAL '7 days', 'active', TRUE)
ON CONFLICT (season_number) DO NOTHING;

INSERT INTO public.special_events (slug, name, description, xp_multiplier, coin_multiplier, starts_at, ends_at, active) VALUES
  ('the_alberta_hunt_launch', 'The Alberta Hunt', 'Bonus +25% XP on all verified Alberta captures and new Law Firm discoveries.', 1.25, 1.25, NOW(), NOW() + INTERVAL '30 days', TRUE)
ON CONFLICT (slug) DO NOTHING;

-- Centralized Application Settings
INSERT INTO public.application_settings (key, value, description) VALUES
  ('bonus_xp', '{"first_verified_capture":250,"first_firm_discovery":500,"first_category_capture":200,"collection_complete":1000}'::jsonb, 'Configurable milestone XP bonuses'),
  ('verification_thresholds', '{"auto_verify":0.82,"manual_review":0.45}'::jsonb, 'AI confidence thresholds for auto-verify vs manual review'),
  ('anti_cheat', '{"repeat_cooldown_hours":24,"stale_ad_days":45,"daily_interaction_limit":15,"max_captures_per_hour":12,"stationary_match_meters":120,"perceptual_hash_threshold":8}'::jsonb, 'Duplicate detection, rate limiting, and staleness thresholds'),
  ('supported_regions', '["Calgary","Edmonton","Red Deer","Lethbridge","Medicine Hat","Airdrie","St. Albert","Sherwood Park","Grande Prairie","Fort McMurray","Canmore","Banff"]'::jsonb, 'Supported Alberta communities')
ON CONFLICT (key) DO NOTHING;
