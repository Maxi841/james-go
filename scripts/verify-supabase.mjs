import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
    out[key] = val;
  }
  return out;
}

const env = { ...loadEnvLocal(), ...process.env };
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secretKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;

console.log("ENV CHECK:", {
  hasUrl: Boolean(url),
  hasPublishableKey: Boolean(publishableKey),
  hasSecretKey: Boolean(secretKey),
});

if (!url || !publishableKey || !secretKey) {
  console.error("Missing required Supabase env vars in .env.local");
  process.exit(1);
}

const admin = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const pub = createClient(url, publishableKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const { data: usersData, error: authErr } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
  console.log("AUTH ADMIN:", authErr ? `FAIL (${authErr.message})` : `OK (sampleUsers=${usersData.users.length})`);

  const { data: buckets, error: bucketErr } = await admin.storage.listBuckets();
  console.log(
    "STORAGE:",
    bucketErr
      ? `FAIL (${bucketErr.message})`
      : `OK (buckets=${JSON.stringify((buckets || []).map((b) => ({ name: b.name, public: b.public })))})`
  );

  const { error: pubAuthErr } = await pub.auth.getSession();
  console.log("PUBLISHABLE CLIENT:", pubAuthErr ? `FAIL (${pubAuthErr.message})` : "OK");

  const { data: cats, error: tableErr } = await admin.from("advertisement_categories").select("slug").limit(5);
  console.log(
    "SCHEMA CHECK (advertisement_categories):",
    tableErr ? `NOT_READY (${tableErr.code}: ${tableErr.message})` : `OK (${cats.length} rows sampled)`
  );
}

main().catch((err) => {
  console.error("VERIFY ERROR:", err.message);
  process.exit(1);
});
