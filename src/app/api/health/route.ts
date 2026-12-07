import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/db";
import { getActiveVisionProvider } from "@/lib/ai-vision";
import { getStorageBucketName, isSupabaseConfigured } from "@/lib/supabase";
import { isDemoModeAllowed } from "@/lib/demo-data";

export async function GET() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { status: "error", error: "Supabase credentials are not configured." },
        { status: 503 }
      );
    }

    const sb = getAdminDb();
    const [catsRes, campsRes, bucketsRes] = await Promise.all([
      sb.from("advertisement_categories").select("id", { count: "exact", head: true }).eq("active", true),
      sb.from("advertisement_campaigns").select("id", { count: "exact", head: true }).eq("active", true),
      sb.storage.listBuckets(),
    ]);

    const schemaReady = !catsRes.error;
    const bucketName = getStorageBucketName();
    const storageReady = !bucketsRes.error && Boolean((bucketsRes.data || []).find((b) => b.name === bucketName));

    return NextResponse.json({
      status: schemaReady && storageReady ? "ok" : "setup_required",
      backend: "supabase",
      supabaseConfigured: true,
      schemaReady,
      storageReady,
      visionProvider: getActiveVisionProvider(),
      demoModeEnabled: isDemoModeAllowed(),
      activeCategories: catsRes.count || 0,
      activeCampaigns: campsRes.count || 0,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { status: "error", error: err instanceof Error ? err.message : "Health check failed" },
      { status: 500 }
    );
  }
}
