# Architecture — JAMES GO: The Alberta Hunt

## 1. High-Level System Overview

JAMES GO is built as a full-stack **Next.js 15 (App Router, TypeScript)** Progressive Web App with a strict server-authoritative game engine:

```
┌──────────────────────────────────────────────────────────────────────┐
│                   Mobile-First PWA Client (Next.js)                  │
│  Home • Alberta Map (Leaflet/OSM) • Camera Capture • Jamesdex • Firm │
│  Service Worker (/sw.js) • Manifest (/manifest.json) • SSE Listener  │
└───────────────────────────────────┬──────────────────────────────────┘
                                    │ HTTPS / JSON / Multipart / SSE
┌───────────────────────────────────▼──────────────────────────────────┐
│                 Next.js Route Handlers (Server-Side)                 │
│  Auth (scrypt + HMAC HttpOnly) • Rate Limiter • Zod Input Validation │
│  Image Pipeline (sharp EXIF strip + SHA-256 + 64-bit dHash)          │
│  Vision Abstraction (Gemini Vision API OR Manual Review Queue)       │
│  Transactional Game Engine (XP/Coins/Jamesdex/Territories/Bingo)     │
└───────────────┬───────────────────────────────────┬──────────────────┘
                │                                   │
┌───────────────▼──────────────────┐  ┌─────────────▼──────────────────┐
│  Persistence Layer               │  │  Private Photograph Storage    │
│  • Local Mode: node:sqlite WAL   │  │  • Local: data/uploads/        │
│  • Cloud Mode: Supabase Postgres │  │  • Cloud: Supabase Storage     │
│    (34 tables + RLS migrations)  │  │    (Private bucket, auth gate) │
└──────────────────────────────────┘  └────────────────────────────────┘
```

## 2. Server-Authoritative Design Principle

The client **never** calculates or submits XP, coins, rarity unlocks, achievements, territory claims, or verification approvals. Every progression mutation executes inside a server-side ACID database transaction (`withTransaction`) with unique idempotency keys (`xp_transactions.idempotency_key`, `coin_transactions.idempotency_key`, `capture_submissions.idempotency_key`, `store_purchases.idempotency_key`).

## 3. Dual-Mode Persistence Strategy

1. **Local Persistent Mode (`JAMES_GO_BACKEND=local`):**
   - Uses Node.js 24's built-in `node:sqlite` (`DatabaseSync`) with WAL journaling and `FOREIGN KEY` constraints enabled.
   - Mirrors the normalized 34-table Supabase PostgreSQL schema so local multiplayer testing, E2E verification, and self-hosted private friend servers work out-of-the-box with zero paid infrastructure.
   - Uses Server-Sent Events (`/api/realtime`) backed by an in-process event bus (`src/lib/realtime.ts`) to push live Law Firm captures, Virtual James'd alerts, and leaderboard changes without refreshing.
2. **Supabase Cloud Mode (`JAMES_GO_BACKEND=supabase`):**
   - Complete SQL migrations in `supabase/migrations/001_initial_schema.sql`, `002_rls_policies.sql`, and `003_seed_data.sql` provision PostgreSQL tables, Row Level Security (RLS) policies, and seed balancing records.
   - `@supabase/supabase-js` & `@supabase/ssr` client/admin helpers are located in `src/lib/supabase.ts`.

## 4. Progressive Web App (PWA) Architecture

- **Installability:** `public/manifest.json` defines standalone display mode, portrait orientation, theme color `#FFD600`, background color `#151515`, and original SVG icons (`icon-192.svg`, `icon-512.svg`, `icon-maskable.svg`).
- **Offline Handling:** `public/sw.js` caches the app shell assets while explicitly excluding `/api/*` and private uploaded photographs from browser cache storage. Connectivity indicators update live via `navigator.onLine`, and offline capture attempts preserve metadata locally until reconnection.
- **iOS vs. Android Browser Support Differences:**
  - **Android (Chrome/Edge):** Supports full `beforeinstallprompt` install banner, camera `getUserMedia` (`facingMode: environment`), Vibration API haptics, and Web Push.
  - **iOS (Safari 16.4+):** Requires manual *Share → Add to Home Screen* installation. Web Push notifications only function when launched from the installed Home Screen icon. The Vibration API is unsupported on iOS Safari and degrades silently.

## 5. Module Directory Structure

- `src/lib/game-config.ts` — Centralized XP progression curve, Alberta communities, rarity visual tokens, and canonical seed definitions.
- `src/lib/db.ts` — Database initialization, ACID transaction wrapper, centralized `application_settings` loader, and audit logger.
- `src/lib/auth.ts` — Scrypt password hashing, HMAC-SHA256 session cookie signing, `requireAuth()`, and `requireAdmin()`.
- `src/lib/image-processing.ts` — `sharp` validation, EXIF/GPS stripping, thumbnail generation, SHA-256, and 64-bit dHash.
- `src/lib/ai-vision.ts` — Gemini Vision API wrapper, explicit Zod response schema, threshold enforcement, and honest manual fallback.
- `src/lib/game-engine.ts` — Duplicate detection, capture settlement, Jamesdex unlocks, Territory claims, Challenges, 3×3 Bingo, and Achievements.
- `src/lib/demo-data.ts` — Isolated synthetic Alberta sample datasets for Demo Mode.
- `src/components/` — Mobile-first UI shell, original brand mark, vector collectible artwork, Leaflet map, and feature views.
