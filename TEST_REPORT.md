# Test & Quality Assurance Report — JAMES GO: The Alberta Hunt

**Date:** December 6, 2026  
**Verified Stack:** Live **Supabase Cloud** (`PostgreSQL` + `Auth @supabase/ssr` + Private Storage `capture-photos` + `Realtime`), Next.js 15.5.29 production build (`npm run build`), TypeScript 5.8 (`npm run typecheck`), Vitest 5.1.2 (`npm run test` — `9/9 passed`), Playwright 1.65.2 (`e2e/run-qa.mjs` — `37/37 passed` against live Supabase).

---

## 1. Automated Unit & Integration Suite (Vitest — `12/12 PASSED`)

### `tests/game-engine.test.ts` (`8/8 PASSED`)
- Progressive XP curve & Alberta legal rank milestones (Levels 1–100+).
- Privacy coordinate fuzzing (~350 m) & Alberta community resolution.
- Salted `scrypt` password hashing & HMAC-SHA256 session cookie tamper rejection.
- Structured AI output Zod validation & honest Manual Review fallback.
- Real EXIF metadata stripping (`metadata.exif === undefined`) & 64-bit perceptual dHash stability.
- Atomic & idempotent XP / Coin ledgers (replay requests never double-grant).
- Full verified stationary capture settlement (bonuses, Jamesdex unlock, Territory claim, 3×3 Bingo, `First Offence` achievement, SHA-256 & dHash duplicate blocking).
- Roaming advertisement non-claimable territory enforcement.

### `tests/ai-recognition.test.ts` (`4/4 PASSED`)
- Physical sharpness & exposure pre-verification quality gate (rejects blurry/blank yellow images and pitch-black images before AI calls).
- Valid stationary (`shopping_centre_ad`) & roaming (`wrapped_bus`) verification with server-enforced stationary/roaming normalization.
- Yellow-only false-positive downgrade to `manual_review`, unrelated ad rejection (`Joe's Pizza Calgary`), and screenshot/monitor photo rejection.
- Dynamic DB-driven recognition prompt containing all 13 stationary & roaming formats with explicit no-facial-recognition and no-yellow-only rules.

---

## 2. Live Supabase 13-Step Multiplayer & RLS E2E Suite (Playwright — `37/37 PASSED`)

Executed against a live production server (`next start`) connected directly to your **Supabase Cloud** project (`james-go`) using two isolated authenticated browser contexts (**Player A** & **Player B**), with full automatic cleanup of temporary QA accounts & uploads afterward:

| Step / Check | Status | Verified Result |
|---|---|---|
| `/api/health` deployment readiness (Supabase) | **PASS** | `backend: supabase`, `schemaReady: true`, `storageReady: true`, 13 active ad categories confirmed. |
| **Live PostgreSQL RLS & Server-Only RPC Security** | **PASS** | Unauthenticated Publishable Key reads on `profiles` & `capture_submissions` returned 0 rows; direct client `server_grant_xp` RPC call was rejected by Postgres. |
| **1.** Player A creates an account | **PASS** | Registered Admin Partner with Safe Play Pledge. |
| **2.** Player B creates a separate account | **PASS** | Registered standard player in separate browser context. |
| Server-Side Admin RBAC check | **PASS** | Player B blocked from `/api/admin/overview` with **HTTP 403**. |
| **3.** Player A creates a Law Firm | **PASS** | Founded `Alberta Heavy Hitters` with private invite code (`JGO-XXXXXX`). |
| **4.** Player B joins via invitation code | **PASS** | Joined `Alberta Heavy Hitters` cleanly. |
| Blurry/blank image quality gate | **PASS** | Rejected cleanly with `Capture Not Verified` and 0 XP. |
| **5.** Player A submits advertisement photo | **PASS** | EXIF stripped, hashed, and queued in Manual Review (`0 XP`). |
| Duplicate upload anti-cheat | **PASS** | Re-uploading identical photo rejected with HTTP 409. |
| **6 & 7.** Manual review approval + XP/Coins | **PASS** | Admin approved exhibit; Player A credited `2,175 XP` and `233 Coins`. |
| **8.** Collectible appears in Player A's Jamesdex | **PASS** | `Billboard James` unlocked with `1 unique` placement counter. |
| **9.** Player B sees updated group activity & leaderboard | **PASS** | Player A's Roadside Billboard capture & leaderboard rank visible to Player B. |
| **10.** Player A virtually James's Player B | **PASS** | Virtual `James'd` strike broadcast to Law Firm. |
| **11.** Player B receives notification | **PASS** | `YOU'VE BEEN JAMES'D!` visible in Player B's Courtroom Alerts. |
| **12.** Player B uses defensive ability (`Objection!`) | **PASS** | Incoming strike blocked (`OBJECTION SUSTAINED!`). |
| **13.** Both accounts refresh, sign out & sign back in | **PASS** | Player A retained `2,275 XP / 248 Coins`; Player B retained `100 XP` & Law Firm membership. |
| The Legal Department fictional coin store | **PASS** | Atomic 25-coin purchase succeeded. |
| Permanent Account & Photo Deletion | **PASS** | Player B profile and uploads permanently deleted (`DELETE /api/profile`). |
| PWA Install Guide & Manifest | **PASS** | In-app iOS/Android modal opened cleanly; `manifest.json` standalone verified. |
| Runtime Stability | **PASS** | **0 uncaught page errors** and **0 console errors** across all flows & viewports. |

---

## 3. Multi-Viewport Responsive & Visual QA (`5/5 Viewports PASSED`)

Screenshots captured in `qa-screenshots/` and visually inspected:

| Viewport | Overflow | Visually Verified Screens |
|---|---:|---|
| `375×667` | 0 px | Auth, Home |
| `390×844` | 0 px | Auth, Home, Map (with clustering & city stats), Capture HUD, Jamesdex (with unique spots & milestones), Law Firm, Virtual James'd, Bingo, Admin Review Queue, PWA Install Modal |
| `430×932` | 0 px | Auth, Home |
| `768×1024` | 0 px | Auth, Home |
| `1440×900` | 0 px | Auth, Home |

---

## 4. Bugs Discovered & Fixed Across QA Passes

1. **Next.js 15 + TypeScript 7 `next.config.ts` build failure:** Replaced with `next.config.mjs` and pinned `typescript@^5.8.3`.
2. **Offline `next/font/google` build crash:** Switched to Google Fonts stylesheet link with condensed/sans fallbacks.
3. **File input re-selection bug (`CaptureView.tsx`):** Cleared `fileInputRef.current.value = ""` on reset so re-uploading the same photo triggers `onChange`.
4. **Toast overlapping sticky header (`GameShell.tsx`):** Moved toasts to `bottom-24` above the bottom navigation bar.
5. **Post-sign-out stale tab route (`GameShell.tsx`):** Caught in Step 13 re-login test—added `useEffect` resetting `route` to `"home"` whenever `user` logs out so the next login always lands on the Home Dashboard.
6. **Vitest temp DB path hoisting (`db.ts`):** Evaluated `JAMES_GO_DB_PATH` lazily inside `getDb()` for deterministic repeated test isolation.
7. **Mobile Home header truncation & Demo banner wrap (`HomeView.tsx`, `GameShell.tsx`):** Stacked level badge beneath display name and tightened mobile Demo banner copy.
