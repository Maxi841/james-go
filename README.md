# JAMES GO — The Alberta Hunt

**Tagline: Justice Is Everywhere.**

**JAMES GO: The Alberta Hunt** is an unofficial, mobile-first, installable Progressive Web App (PWA) location-based multiplayer game inspired by the real-life Alberta inside joke of spotting James H. Brown Injury Lawyers advertisements across Calgary, Edmonton, Red Deer, Lethbridge, Medicine Hat, and beyond.

> **Unofficial Fan Game Notice:** JAMES GO is an independent community game and is **not affiliated with, sponsored by, or endorsed by** James H. Brown Injury Lawyers, Calgary Transit, Edmonton Transit Service (ETS), or any transit authority.

---

## Key Features

- **Full-Screen Mobile Capture Experience:** Live camera viewfinder (`getUserMedia`) with camera switching, photo upload fallback, optional approximate geolocation (fuzzed to ~350 m for privacy), EXIF metadata stripping (`sharp`), and dramatic rarity capture reveals.
- **Honest AI Vision + Manual Review Fallback:** Configurable Google Gemini Vision structured classifier (`@google/genai` + Zod schema validation) with server-enforced confidence thresholds. When `GEMINI_API_KEY` is not configured, captures automatically enter the protected **Admin Manual Review Queue** rather than simulating fake AI verification.
- **Multi-Layer Anti-Cheat & Duplicate Detection:** Exact SHA-256 hashing, 64-bit perceptual difference hashing (`dHash`), stationary radius matching, optional visible fleet-number hashing for roaming ads, configurable reward cooldowns, hourly velocity limits, and atomic/idempotent SQL reward ledgers.
- **Interactive Alberta Discovery Map:** OpenStreetMap + Leaflet map that organically grows from verified player discoveries, supporting color-coded markers (Verified Stationary, Newly Discovered, Claimed Territory, Stale/Expired, and Generalized Historical Roaming Sightings), clustering, filters, and removed-ad reporting.
- **Jamesdex Collectible Encyclopedia:** 12 original legal-themed SVG collectible cards across 6 rarity tiers (Common through Mythical), locked silhouettes, completion tracking, and animated card inspection modals.
- **Private Law Firms & Multiplayer:** Invite-only friend groups with invitation code management, **11 leaderboard categories**, live Server-Sent Events (SSE) updates, and **Virtual James'd** playful interactions (`James'd`, `Objection!`, `Counterclaim`, `Double Damages`, `Case Dismissed`, `Legal Immunity`, `Class Action`, `Supreme Ruling`) with consent, muting, and blocking controls.
- **Territory Conquest, Challenges, 3×3 James Bingo, Achievements & The Legal Department Store:** Weekly stationary territory seasons, daily/weekly quests, randomized 3×3 Bingo boards, 13 collectible achievements, and a strictly fictional-currency store (zero real-money monetization).
- **Protected Administration Console:** Server-enforced admin portal for manual capture approval/rejection, live XP/coin reward balancing, special event scheduling, moderation report resolution, and territory season rotation.
- **Clearly Labelled Isolated Demo Mode:** Explore the full interface with realistic synthetic Alberta data before configuring external services. Easily disabled via `NEXT_PUBLIC_DEMO_MODE=false`.

---

## Quick Start (Local Playable Mode — Zero Paid Services Required)

### Prerequisites
- **Node.js 22.14+ / 24+** (uses built-in `node:sqlite` for zero-config ACID local persistence)
- **npm 10+**

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env.local
```
By default (`JAMES_GO_BACKEND=local`, `AI_VISION_PROVIDER=manual`), JAMES GO runs out-of-the-box with:
- Built-in relational SQLite database at `data/james-go.db`
- Private local photo storage at `data/uploads/` (served strictly through authenticated `/api/uploads/[filename]`)
- Honest Manual Review Queue (the first registered account — or `ADMIN_BOOTSTRAP_EMAIL` — receives Administrator privileges so your group can review and approve captures immediately!)

### 3. Start the Development Server
```bash
npm run dev
```
Open `http://localhost:3000` on desktop or on mobile devices connected to your LAN.

### 4. Production Build & Tests
```bash
npm run typecheck
npm run test
npm run build
npm run start
```

---

## Documentation Index

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System architecture, PWA design, dual-mode persistence, and realtime SSE/Supabase stack.
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) — Normalized 34-table PostgreSQL/SQLite schema, migrations, and Row Level Security (RLS) policies.
- [GAME_MECHANICS.md](./GAME_MECHANICS.md) — Rarity tiers, XP progression curve, duplicate rules, Virtual James abilities, Territories, Bingo, and Store.
- [AI_VERIFICATION.md](./AI_VERIFICATION.md) — Gemini Vision pipeline, Zod validation schema, thresholds, and Manual Review fallback.
- [SECURITY_AND_PRIVACY.md](./SECURITY_AND_PRIVACY.md) — EXIF stripping, coordinate fuzzing, private storage, RLS, anti-cheat, and safe gameplay policy.
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Supabase setup, Gemini Vision setup, Vercel deployment, PWA phone installation, and operating costs.
- [FEATURE_STATUS.md](./FEATURE_STATUS.md) — Complete status matrix of built features vs. optional external credentials.
- [TEST_REPORT.md](./TEST_REPORT.md) — Automated unit, E2E, and multi-viewport visual QA verification results.
