-- ============================================================================
-- JAMES GO: THE ALBERTA HUNT — PostgreSQL / Supabase Migration 003
-- Reproducible Game Balancing & Reference Seed Data
-- ============================================================================

-- 1. Advertisement Categories (Section 4)
INSERT INTO public.advertisement_categories (slug, name, encounter_type, rarity, base_xp, base_coins, description, sort_order) VALUES
  ('bus_shelter', 'Bus Shelter Advertisement', 'stationary', 'common', 100, 10, 'Illuminated transit shelter panel spotted along Alberta commuter routes.', 1),
  ('bus_stop', 'Bus Stop Advertisement', 'stationary', 'common', 100, 10, 'Bench, poster, or pole-mounted sign at a local municipal bus stop.', 2),
  ('shopping_centre_ad', 'Shopping Centre Advertisement', 'stationary', 'common', 120, 12, 'Mall directory panel, atrium kiosk, or shopping centre concourse display.', 3),
  ('indoor_poster', 'Indoor Poster', 'stationary', 'common', 100, 10, 'Arena, recreation centre, or indoor walkway poster.', 4),
  ('bus_side', 'Bus-Side Advertisement', 'roaming', 'uncommon', 200, 20, 'King-size side banner cruising on Calgary Transit or ETS buses.', 5),
  ('bus_rear', 'Bus-Rear Advertisement', 'roaming', 'uncommon', 200, 20, 'Tail-end transit panel spotted while safely stopped or walking.', 6),
  ('roadside_billboard', 'Roadside Billboard', 'stationary', 'rare', 300, 30, 'Classic highway or arterial roadside billboard across Alberta.', 7),
  ('building_ad', 'Building Advertisement', 'stationary', 'rare', 350, 35, 'Large-format exterior wall mural or building banner.', 8),
  ('train_lrt_ad', 'Train / LRT Advertisement', 'roaming', 'epic', 425, 42, 'Exterior panel or interior car card on Calgary CTrain or Edmonton LRT.', 9),
  ('digital_billboard', 'Digital Billboard', 'stationary', 'epic', 450, 45, 'High-brightness LED roadside or urban digital advertising screen.', 10),
  ('unusual_format', 'Unusual Advertisement Format', 'stationary', 'epic', 500, 50, 'Rare specialty placement such as rink boards, transit pillars, or unique signage.', 11),
  ('wrapped_bus', 'Fully Wrapped Bus', 'roaming', 'legendary', 750, 75, 'Full-body yellow-and-black transit wrap rolling through the city.', 12),
  ('wrapped_train', 'Fully Wrapped Train', 'roaming', 'mythical', 1000, 100, 'Mythical CTrain or Edmonton LRT car wrapped end-to-end.', 13)
ON CONFLICT (slug) DO NOTHING;

-- 2. Advertisement Campaigns
INSERT INTO public.advertisement_campaigns (slug, name, description) VALUES
  ('heavy_hitters', 'The Heavy Hitters in Injury Law', 'Flagship bold yellow-and-black team billboard and transit campaign.'),
  ('injury_law_team', 'James H. Brown Injury Law Team', 'Full legal team group portrait campaign across Alberta cities.'),
  ('red_black_edition', 'Red & Black Verdict Edition', 'High-contrast red, white, and black secondary campaign layout.'),
  ('transit_justice', 'Alberta Transit Justice', 'Specialized bus and rail wrap campaign.')
ON CONFLICT (slug) DO NOTHING;

-- 3. Virtual James Abilities (Section 10)
INSERT INTO public.ability_definitions (slug, name, rarity, effect_type, description, cooldown_minutes, coin_cost) VALUES
  ('jamesd', 'James''d', 'common', 'offense', 'Sends a playful virtual James notification to a consenting Law Firm rival.', 5, 25),
  ('objection', 'Objection!', 'common', 'defense', 'Blocks an incoming virtual James notification.', 5, 25),
  ('counterclaim', 'Counterclaim', 'uncommon', 'counter', 'Returns an incoming virtual James right back to the sender.', 15, 50),
  ('double_damages', 'Double Damages', 'rare', 'boost', 'Doubles the virtual James competitive score of your next interaction.', 30, 80),
  ('case_dismissed', 'Case Dismissed', 'rare', 'cancel', 'Cancels an active incoming effect cleanly.', 30, 80),
  ('legal_immunity', 'Legal Immunity', 'epic', 'shield', 'Provides temporary virtual protection against incoming James interactions for 6 hours.', 180, 140),
  ('class_action', 'Class Action', 'legendary', 'aoe', 'Sends a virtual James to all participating members of your Law Firm.', 240, 220),
  ('supreme_ruling', 'Supreme Ruling', 'mythical', 'ultimate', 'Grants a massive virtual competitive ruling bonus on the firm scoreboard.', 360, 350)
ON CONFLICT (slug) DO NOTHING;

-- 4. Application Settings (Centralized Balancing)
INSERT INTO public.application_settings (key, value, description) VALUES
  ('bonus_xp', '{"first_verified_capture":250,"first_firm_discovery":500,"first_category_capture":200,"collection_complete":1000}', 'Bonus XP awards for milestones'),
  ('verification_thresholds', '{"auto_verify":0.82,"manual_review":0.45}', 'AI confidence thresholds for auto-verify vs manual review'),
  ('anti_cheat', '{"repeat_cooldown_hours":24,"stale_ad_days":45,"daily_interaction_limit":15,"max_captures_per_hour":12}', 'Cooldowns, rate limits, and stale thresholds'),
  ('supported_regions', '["Calgary","Edmonton","Red Deer","Lethbridge","Medicine Hat","Airdrie","St. Albert","Sherwood Park","Grande Prairie","Fort McMurray","Canmore","Banff"]', 'Supported Alberta communities')
ON CONFLICT (key) DO NOTHING;
