# Security, Privacy & Safe Gameplay — JAMES GO: The Alberta Hunt

## 1. Privacy-by-Default Architecture

- **Private Social Model:** Private accounts and invite-only Law Firms are the default experience. There is no public direct messaging, public user search, or contact between strangers.
- **User-Controlled Optional Location:** Players can capture and collect advertisements without granting browser geolocation permissions. When shared, coordinates are immediately rounded to an approximate ~350 m privacy grid (`fuzzCoordinate`) before storage.
- **No Continuous Tracking or Travel Histories:** JAMES GO never requests background location, never displays live player pins, and never maps personal travel trails.
- **Roaming Vehicle Safety:** Moving transit advertisements (buses, CTrains, Edmonton LRT) are never given permanent map coordinates and never support live vehicle tracking, pursuit alerts, or territory claims. Map records for roaming sightings are delayed and generalized to the city centroid only.
- **EXIF Stripping:** Every uploaded photo is re-encoded via `sharp` without `.withMetadata()`, stripping embedded GPS coordinates, camera serial numbers, and device metadata before saving to disk.
- **Private Photograph Access:** Images are stored outside `public/` in `data/uploads/` (or a private Supabase Storage bucket) and served exclusively via `/api/uploads/[filename]` with strict session authorization (capture owner, admin, or approved stationary thumbnail).
- **Full Account & Photo Deletion:** Players can permanently delete their account and every uploaded capture photograph from **Profile & Privacy → Delete Account & Photographs** (`DELETE /api/profile`).

## 2. Security Controls

- **Password & Session Security:** Passwords use salted `crypto.scryptSync` with timing-safe verification. Local sessions use HMAC-SHA256 signed `HttpOnly`, `SameSite=Lax` cookies.
- **Server-Side Authorization:** Every protected route invokes `requireAuth()` or `requireAdmin()`. Normal players receive `403 Forbidden` on all `/api/admin/*` endpoints.
- **Input & Upload Validation:** All JSON bodies are validated with Zod; image uploads are validated by actual image decoding (`sharp`), size ceiling (10 MB), and minimum dimensions.
- **Rate Limiting & Anti-Cheat:** Per-user/IP rate limits on auth and captures, hourly capture velocity caps, daily Virtual James caps, exact SHA-256 & 64-bit perceptual dHash duplicate blocking, and unique idempotency keys on every reward transaction.
- **Honest Limitations Disclosure:** Browser geolocation and image hashing reduce casual abuse, but client-reported coordinates can theoretically be spoofed on rooted devices; manual admin review and perceptual deduplication provide defense-in-depth rather than claiming perfect cheat immunity.
- **Security Headers:** `next.config.mjs` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and scoped `Permissions-Policy`.

## 3. Safe Gameplay & Unofficial Fan Game Policy

- Onboarding and the Capture screen display a clear reminder: **only photograph advertisements from safe, lawful public positions while stationary**—never while driving, cycling, crossing streets, or approaching moving vehicles.
- Challenges avoid speed timers, high-pressure travel streaks, nighttime exploration prompts, or vehicle pursuit mechanics.
- Virtual James interactions are opt-in, playful, non-punitive (never removing earned XP/cards), and never encourage physical contact.
- All branding is original legal-themed artwork; the app clearly states it is an unofficial Alberta fan game.
