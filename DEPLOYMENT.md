# Deployment & Multi-Phone Setup Guide — JAMES GO: The Alberta Hunt

JAMES GO runs 100% statelessly on **Supabase (PostgreSQL + Auth + Private Storage + Realtime)** and **Vercel**—ready for multiple friends across Alberta to install on separate iOS and Android phones and play persistently together.

---

## 1. One-Time Supabase Database Setup

1. Open your Supabase Dashboard → **SQL Editor** → **New query** for project `james-go` (`tdtphpumwmmgbexwibno`).
2. Copy and paste the full contents of [`supabase/setup.sql`](./supabase/setup.sql).
3. Click **Run**.
   - Creates all **35 normalized PostgreSQL tables** and indexes.
   - Enables **Row Level Security (RLS)** on every table in `public` with private-by-default policies (`(SELECT auth.uid())`, `TO authenticated`).
   - Creates atomic server-only ledger RPCs (`server_grant_xp`, `server_grant_coins`, `server_grant_ability`) callable strictly with `SUPABASE_SECRET_KEY`.
   - Enables **Supabase Realtime** on `capture_submissions`, `multiplayer_interactions`, `territory_claims`, and `notifications`.
   - Seeds all 13 ad categories, 4 campaigns, 14 Jamesdex collectible cards, 8 abilities, 13 achievements, 6 challenges, 14 store items, Season 1, Launch Special Event, and `application_settings` idempotently.
4. *(Already automated locally)* Verify the private Storage bucket `capture-photos` exists under **Storage** (`public: false`, 10 MB limit).
5. Verify readiness locally by running:
   ```bash
   node scripts/verify-supabase.mjs
   ```

---

## 2. Deploying to Vercel (Free Hobby Tier)

1. Push the repository to GitHub (`.gitignore` excludes `.env.local` so secrets are never committed).
2. Import the repository in **Vercel** (`vercel.json` is preconfigured for Next.js).
3. Add these **Environment Variables** in Vercel Project Settings:

```env
NEXT_PUBLIC_SUPABASE_URL=https://tdtphpumwmmgbexwibno.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-sb_publishable-key>
SUPABASE_SECRET_KEY=<your-sb_secret-key>
SUPABASE_STORAGE_BUCKET=capture-photos
NEXT_PUBLIC_APP_URL=https://your-app.vercel.app
NEXT_PUBLIC_DEMO_MODE=false
ADMIN_BOOTSTRAP_EMAIL=your-admin-email@example.com

# Optional: switch to "gemini" + add GEMINI_API_KEY for automated AI vision
AI_VISION_PROVIDER=manual
GEMINI_API_KEY=
GEMINI_VISION_MODEL=gemini-2.5-flash
```

4. Deploy! Verify health at `GET https://your-app.vercel.app/api/health` (`status: "ok"`, `backend: "supabase"`, `schemaReady: true`, `storageReady: true`).

---

## 3. Verified Free-Tier Limits & Operating Costs (5–25 Friends)

| Service | Tier | Cost | Verified Limits & Caveats |
|---|---|---:|---|
| **Supabase** | Free | \$0/mo | **500 MB** Postgres DB, **1 GB** Private Storage (50 MB max upload), **5 GB** standard egress, **50,000 MAU**, **200** concurrent Realtime connections, **2M** Realtime messages/mo. Pauses after 7 days of inactivity. |
| **Vercel** | Hobby (Free) | \$0/mo | **100 GB** Fast Data Transfer, **10 GB** Origin Transfer, **1M** invocations, **4 CPU-hours/mo**. Non-commercial personal use. |
| **Google Gemini API (`gemini-2.5-flash`)** | Free / Paid | \$0 – <\$1/mo | Free tier has RPM/daily caps and permits Google product review/training; Paid tier (\$0.10–\$0.30/1M input tokens) does **not** train on uploaded photos. |
| **Manual Review Queue** | Built-in | \$0/mo | Zero API cost and zero third-party AI image transmission. |
| **OpenStreetMap Tiles** | Fair Use | \$0/mo | Visible ODbL attribution link included; suitable for small friend groups without bulk tile scraping. |

---

## 4. Installing JAMES GO on Friends' Phones (PWA)

- **iPhone (Safari 16.4+):** Open your Vercel HTTPS URL in Safari → **Share** → **Add to Home Screen** → launch from Home Screen.
- **Android (Chrome/Edge):** Open your Vercel HTTPS URL → tap **Install App** (or menu → **Add to Home screen**).
- **In-App Guide:** Tap the phone icon in the JAMES GO top bar at any time for step-by-step instructions.
