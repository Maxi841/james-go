-- ============================================================================
-- JAMES GO: THE ALBERTA HUNT — PostgreSQL / Supabase Migration 001
-- Normalized Core Schema, Constraints, and Indexes
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. User Profiles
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
  james_coins INTEGER NOT NULL DEFAULT 50 CHECK (james_coins >= 0),
  safety_acknowledged_at TIMESTAMPTZ,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Player Preferences
CREATE TABLE IF NOT EXISTS public.player_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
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

-- 6. Friend Relationships & Blocking/Muting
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

-- 12. Advertisement Sightings (Generalized / Delayed for Roaming)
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
  category_id UUID REFERENCES public.advertisement_categories(id),
  campaign_id UUID REFERENCES public.advertisement_campaigns(id),
  rarity TEXT NOT NULL CHECK (rarity IN ('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical')),
  flavor_text TEXT NOT NULL DEFAULT '',
  art_motif TEXT NOT NULL DEFAULT 'gavel',
  unlock_rule JSONB NOT NULL DEFAULT '{}'::jsonb,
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
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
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

-- 19. Multiplayer Interactions (Virtual James'd)
CREATE TABLE IF NOT EXISTS public.multiplayer_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id UUID NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  ability_slug TEXT NOT NULL REFERENCES public.ability_definitions(slug),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked', 'countered', 'dismissed', 'resolved')),
  counter_ability_slug TEXT,
  points_delta INTEGER NOT NULL DEFAULT 10,
  trigger_capture_id UUID REFERENCES public.capture_submissions(id) ON DELETE SET NULL,
  message TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_interactions_firm ON public.multiplayer_interactions(firm_id, created_at DESC);

-- 20. Territory Seasons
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

-- 21. Territory Claims (Stationary Only)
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

-- 22. Challenges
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

-- 23. Player Challenge Progress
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

-- 24. Achievements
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

-- 25. Player Achievements
CREATE TABLE IF NOT EXISTS public.player_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  progress INTEGER NOT NULL DEFAULT 0,
  unlocked_at TIMESTAMPTZ,
  UNIQUE (user_id, achievement_id)
);

-- 26. James Bingo Boards (3x3)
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

-- 27. Leaderboard Snapshots
CREATE TABLE IF NOT EXISTS public.leaderboard_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id UUID NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  period_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  category TEXT NOT NULL,
  standings JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 28. Notifications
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

-- 29. Store Items (The Legal Department — Fictional Currency Only)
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

-- 30. Store Purchases
CREATE TABLE IF NOT EXISTS public.store_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  store_item_id UUID NOT NULL REFERENCES public.store_items(id) ON DELETE RESTRICT,
  price_paid INTEGER NOT NULL CHECK (price_paid >= 0),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 31. Moderation Reports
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

-- 32. Application Settings (Centralized Server Config)
CREATE TABLE IF NOT EXISTS public.application_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 33. Special Events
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

-- 34. Audit Logs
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
