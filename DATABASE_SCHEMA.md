# Database Schema — JAMES GO: The Alberta Hunt

JAMES GO uses a normalized 34-table relational schema. Authoritative PostgreSQL/Supabase migration files live in `supabase/migrations/`:

- [`001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql) — Tables, foreign keys, check constraints, and indexes.
- [`002_rls_policies.sql`](./supabase/migrations/002_rls_policies.sql) — Row Level Security (RLS) policies enforcing private-by-default isolation.
- [`003_seed_data.sql`](./supabase/migrations/003_seed_data.sql) — Initial configurable rarity/reward categories, campaigns, abilities, and application settings.

## Core Entities

| Domain | Tables | Key Constraints & Purpose |
|---|---|---|
| **Accounts & Privacy** | `profiles`, `player_preferences`, `friend_relationships` | Unique `email` & `username`, role (`player`/`admin`), per-player privacy/notification toggles, blocking & muting. |
| **Private Law Firms** | `law_firms`, `law_firm_memberships`, `invitation_codes` | Unique `(firm_id, user_id)`, partner/member roles, revocable private invite codes, opt-in Virtual James flag. |
| **Advertisements** | `advertisement_categories`, `advertisement_campaigns`, `advertisements`, `advertisement_sightings` | Configurable base XP/coins & rarity; stationary vs. roaming separation (roaming ads never receive permanent coordinates); staleness tracking. |
| **Capture & Verification** | `capture_submissions`, `verification_results` | Unique `idempotency_key`, `sha256_hash`, 64-bit `perceptual_hash`, provider (`gemini`/`manual`), structured JSON audit record. |
| **Collection (Jamesdex)** | `collectible_definitions`, `player_collections` | Unique `(user_id, collectible_id)`, discovery timestamps, repeat capture counts. |
| **Transactional Economy** | `xp_transactions`, `coin_transactions`, `store_items`, `store_purchases` | Unique `idempotency_key` on every credit/debit; strictly fictional James Coins; atomic balance updates. |
| **Multiplayer & Abilities** | `ability_definitions`, `player_inventories`, `player_immunity`, `multiplayer_interactions` | Inventory quantities, per-ability cooldown timestamps, temporary immunity shields, attack/defense resolution history. |
| **Territory Conquest** | `territory_seasons`, `territory_claims` | Unique `(advertisement_id, firm_id, season_id)`; stationary ads only; seasonal reset support with preserved history. |
| **Progression & Modes** | `challenges`, `player_challenge_progress`, `achievements`, `player_achievements`, `bingo_boards`, `special_events`, `leaderboard_snapshots` | Daily/weekly challenge progress by `period_key`, deterministic weekly 3×3 Bingo boards, configurable special events. |
| **Governance & Safety** | `notifications`, `moderation_reports`, `application_settings`, `audit_logs` | Private notifications, removed-ad reports, centralized balancing JSON settings, immutable admin/economy audit trail. |

## Row Level Security (RLS) Summary

- **Private-by-default:** Players can only read their own profile or profiles of members sharing a private Law Firm.
- **No direct client XP/coin writes:** `xp_transactions`, `coin_transactions`, `player_collections`, `player_inventories`, and `capture_submissions` have read-only RLS policies for owners; all inserts/updates happen exclusively on the server via trusted API route handlers.
- **Private photographs:** Capture images are never publicly readable; access is verified per-request against capture ownership, approved stationary thumbnail status, or admin role.
