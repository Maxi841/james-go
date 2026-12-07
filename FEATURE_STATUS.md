# Feature Audit Matrix — JAMES GO: The Alberta Hunt

Comprehensive audit of the actual source code and running application compared against the original JAMES GO master development specification.

**Status Categories:**
- **Fully functional and tested** — Implemented end-to-end and verified via automated Vitest and/or Playwright E2E & visual QA.
- **Implemented but untested** — Code exists and compiles cleanly, but requires manual/hardware verification (e.g., physical iOS Safari Home Screen camera/haptics).
- **Partially implemented** — Core capability exists, with documented scope limits or remaining Phase 4 hardening.
- **Requires external configuration** — Code/migrations exist and activate when external credentials are supplied.
- **Not implemented** — Not yet built.
- **Contains a known defect** — Known defect tracked for resolution (none currently open in tested flows).

---

## Complete Feature Matrix

| Master Spec Area | Feature | Audit Status | Source & Verification Notes |
|---|---|---|---|
| **1. Core Loop & Accounts** | Persistent user registration, login, logout & refresh persistence | **Fully functional and tested** | `src/lib/auth.ts`, `api/auth/*`; verified across 2 players including sign-out & sign-in retention (Playwright Step 1, 2, 13). |
| **1. Core Loop** | Original visual identity, Light/Dark/System themes, 5-tab mobile nav | **Fully functional and tested** | `GameShell.tsx`, `BrandMark.tsx`; verified 0 px overflow across 5 viewports (`375×667` to `1440×900`). |
| **3. Ad Classification** | 13 stationary & roaming formats (`bus_shelter`, `bus_stop`, `shopping_centre_ad`, `indoor_poster`, `bus_side`, `bus_rear`, `roadside_billboard`, `building_ad`, `train_lrt_ad`, `digital_billboard`, `unusual_format`, `wrapped_bus`, `wrapped_train`) | **Fully functional and tested** | `game-config.ts`, `db.ts`, `api/health`; server enforces stationary vs. roaming consistency. |
| **4. Rarity & Rewards** | Configurable DB-stored rarity tiers, base XP, base coins & milestone bonuses | **Fully functional and tested** | `advertisement_categories`, `application_settings`, editable via Admin Console; verified in Vitest & E2E. |
| **5. AI Recognition** | Gemini Vision structured JSON classifier + Zod validation + dynamic DB-driven campaign prompt | **Requires external configuration** | `src/lib/ai-vision.ts`; pipeline logic, yellow-only guard, screenshot rejection & unrelated ad rejection are **tested** via `tests/ai-recognition.test.ts`; live Gemini API requires `GEMINI_API_KEY` + `AI_VISION_PROVIDER=gemini`. |
| **5. AI Recognition** | Pre-verification image sharpness (Laplacian blur) & dark exposure gate | **Fully functional and tested** | `image-processing.ts` (`assessImageQuality`); tested in Vitest & Playwright E2E. |
| **5. AI Recognition** | Honest Manual Review Queue fallback (0 XP until Admin approval) | **Fully functional and tested** | `api/captures`, `api/admin/reviews/[captureId]`; verified end-to-end in Playwright Steps 5–7. |
| **6. Capture Experience** | Full-screen viewfinder, radar scan overlay, animated XP/Coin counters, 6-tier rarity reveals, Web Audio SFX + mute toggle | **Fully functional and tested** | `CaptureView.tsx`, `src/lib/sound-fx.ts`; gallery upload & verification flow tested in E2E. |
| **6. Capture Experience** | Physical mobile rear camera (`getUserMedia`) & Android vibration haptics | **Implemented but untested** | Implemented with graceful fallback; requires physical iOS/Android phone over HTTPS for hardware test. |
| **7. Anti-Cheat** | Exact SHA-256 + 64-bit perceptual dHash duplicate blocking, velocity caps, repeat cooldowns, atomic idempotent ledgers | **Fully functional and tested** | `game-engine.ts`, `image-processing.ts`; verified in Vitest (`game-engine.test.ts`) and Playwright E2E. |
| **8. Alberta Discovery Map** | OpenStreetMap + Leaflet map, zoom-aware clustering, 5 color-coded marker states, ODbL attribution, category/rarity/collection filters, city discovery stats, reconfirmation & removal reports | **Fully functional and tested** | `MapView.tsx`, `LeafletAlbertaMap.tsx`, `api/map/*`; visually verified with real OSM Alberta tiles in Playwright. |
| **9. Jamesdex** | 14 original legal-themed SVG cards, locked silhouettes, Category vs. Unique Placements distinction, campaign badges, collection milestones (25/50/75/100%), 3D inspect modal | **Fully functional and tested** | `JamesdexView.tsx`, `CollectibleCardArt.tsx`, `api/jamesdex`; verified in E2E Step 8 & screenshot QA. |
| **10. Virtual James'd** | All 8 abilities (`James'd`, `Objection!`, `Counterclaim`, `Double Damages`, `Case Dismissed`, `Legal Immunity`, `Class Action`, `Supreme Ruling`), cooldowns, daily limits, opt-out, mute/block, rivalry stats | **Fully functional and tested** | `api/interactions`, `LawFirmView.tsx`; strike + notification + `Objection!` defense verified in E2E Steps 10–12. |
| **11. Law Firms** | Invite-only groups, invite code copy/regenerate, member profiles modal, group achievements & shared milestones, competition history, 11-category leaderboards, SSE live sync | **Fully functional and tested** | `api/firms/*`, `LawFirmView.tsx`, `api/realtime`; verified across 2 authenticated players in Playwright. |
| **12. Territory Conquest** | Stationary-only firm territory claims, hold cooldowns, weekly territory seasons & Admin rotation; roaming explicitly excluded | **Fully functional and tested** | `game-engine.ts`, `api/firms/[firmId]`, `api/admin/config`; stationary claim & roaming exclusion verified in Vitest. |
| **13. Progression** | Levels 1–100+ quadratic-linear curve, 12 legal ranks, animated XP bar, level-up alerts | **Fully functional and tested** | `game-config.ts`, `HomeView.tsx`; verified in Vitest & E2E. |
| **14. Challenges & Bingo** | Daily/weekly challenges, deterministic 3×3 James Bingo board with line/full rewards, configurable Special Events | **Fully functional and tested** | `api/challenges`, `SecondaryViews.tsx`, `game-engine.ts`; verified in Vitest & visual QA. |
| **15. Achievements** | 13 collectible courtroom badges with progress bars & global unlock rate | **Fully functional and tested** | `api/achievements`, `game-engine.ts`; `First Offence` & `Founding Partner` unlocks verified. |
| **17. Legal Dept. Store** | Strictly fictional James Coins store for abilities & cosmetics (zero real money) | **Fully functional and tested** | `api/store/*`, `SecondaryViews.tsx`; atomic purchase verified in E2E. |
| **21. Multi-Device Persistence** | Supabase PostgreSQL (35 normalized tables + atomic server RPCs + hardened RLS) | **Fully functional and tested** | Live PostgreSQL schema, seed data, RLS anon-blocking, and server-only RPC rejection verified end-to-end (`37/37` Playwright E2E checks). |
| **21. Cloud Auth, Storage & Realtime** | Supabase Auth (`@supabase/ssr` + middleware), Private Storage (`capture-photos`), Supabase Realtime (`postgres_changes`) | **Fully functional and tested** | Live registration, login/logout persistence, private Storage upload/download/deletion, and Realtime subscriptions verified; 100% Vercel serverless ready. |
| **22. Privacy & Security** | EXIF stripping, ~350 m coordinate fuzzing, private auth-gated photo serving, server-side RBAC, permanent Account & Photo Deletion | **Fully functional and tested** | Verified in Vitest (`metadata.exif === undefined`) and Playwright (HTTP 403 RBAC + full deletion). |
| **22. Privacy Hardening** | Automated ML face & licence plate redaction prior to photo storage | **Not implemented** | Recommended next priority before scaling beyond a small trusted friend group. |
| **23. Admin Dashboard** | Protected review queue, reward balancing, events, season rotation, moderation reports | **Fully functional and tested** | `AdminView.tsx`, `api/admin/*`; verified in E2E & screenshot QA. |
| **24. PWA & Install Guide** | Web manifest, SVG icons, service worker shell cache, offline banner, in-app iOS/Android Install Guide modal | **Fully functional and tested** | `manifest.json`, `sw.js`, `InstallGuideModal.tsx`; verified manifest & modal in Playwright. |
| **24. Background Web Push** | VAPID OS-level background push notifications when app is closed | **Requires external configuration** | Requires VAPID keys + HTTPS domain; in-app SSE toasts and Courtroom Alerts inbox work out-of-the-box. |
| **27. Demo Mode** | Isolated clearly-labelled synthetic Alberta dataset, toggleable via `NEXT_PUBLIC_DEMO_MODE=false` | **Fully functional and tested** | `demo-data.ts`, `GameShell.tsx`; verified read-only isolation across all 5 viewports. |
