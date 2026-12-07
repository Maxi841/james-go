import { NextResponse } from "next/server";
import { createSupabaseServerAuthClient } from "@/lib/supabase";

export async function POST() {
  try {
    const serverAuth = await createSupabaseServerAuthClient();
    await serverAuth.auth.signOut();
  } catch {
    // ignore sign-out error if already unauthenticated
  }
  return NextResponse.json({ ok: true });
}
