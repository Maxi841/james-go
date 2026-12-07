import { NextResponse } from "next/server";
import { AuthError, requireAuth } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";
import { downloadStoredPhoto } from "@/lib/image-processing";

/**
 * Private Supabase Storage Photo Proxy (Section 22):
 * Serves photos from the private `capture-photos` bucket strictly after verifying
 * server-side session authorization (Admin, Capture Owner, or Approved Stationary Thumbnail).
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const user = await requireAuth();
    const { path: segments } = await context.params;
    const storagePath = segments.map((s) => decodeURIComponent(s)).join("/");

    if (!/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+(_thumb)?\.jpg$/.test(storagePath)) {
      return NextResponse.json({ error: "Invalid file path." }, { status: 400 });
    }

    const sb = getAdminDb();
    let authorized = user.role === "admin";

    if (!authorized) {
      const { data: own } = await sb
        .from("capture_submissions")
        .select("id")
        .eq("user_id", user.id)
        .or(`photo_path.eq.${storagePath},thumbnail_path.eq.${storagePath}`)
        .limit(1)
        .maybeSingle();
      if (own) authorized = true;
    }

    if (!authorized && storagePath.endsWith("_thumb.jpg")) {
      const { data: approvedAd } = await sb
        .from("advertisements")
        .select("id")
        .eq("thumbnail_path", storagePath)
        .in("status", ["active", "stale"])
        .limit(1)
        .maybeSingle();
      if (approvedAd) authorized = true;
    }

    if (!authorized) {
      return NextResponse.json({ error: "Access denied to private photograph." }, { status: 403 });
    }

    const buf = await downloadStoredPhoto(storagePath);
    if (!buf) {
      return NextResponse.json({ error: "Image not found." }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load image." }, { status: 500 });
  }
}
