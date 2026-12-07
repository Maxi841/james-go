import { NextResponse } from "next/server";
import { AuthError, requireAuth } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";

export async function GET() {
  try {
    const user = await requireAuth();
    const sb = getAdminDb();
    const { data: rows } = await sb
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(40);

    return NextResponse.json({
      notifications: (rows || []).map((r) => ({
        id: r.id,
        type: r.type,
        title: r.title,
        body: r.body,
        payload: (r.payload || {}) as Record<string, unknown>,
        readAt: r.read_at,
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load notifications." }, { status: 500 });
  }
}

export async function PATCH() {
  try {
    const user = await requireAuth();
    const sb = getAdminDb();
    await sb
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .is("read_at", null);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to mark notifications read." }, { status: 500 });
  }
}
