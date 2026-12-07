import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb } from "@/lib/db";
import { mapProfileRow, type ProfileRow } from "@/lib/auth";
import { createSupabaseServerAuthClient } from "@/lib/supabase";
import { checkRateLimit } from "@/lib/rate-limit";

const LoginSchema = z.object({
  identifier: z.string().min(2, "Enter your email or username."),
  password: z.string().min(1, "Enter your password."),
});

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "local";
    const rl = checkRateLimit(`login:${ip}`, 30, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials." },
        { status: 400 }
      );
    }

    const idNorm = parsed.data.identifier.trim().toLowerCase();
    const sb = getAdminDb();

    let email = idNorm;
    if (!idNorm.includes("@")) {
      const { data: lookup } = await sb
        .from("profiles")
        .select("email")
        .eq("username", idNorm)
        .is("deleted_at", null)
        .maybeSingle();
      if (!lookup?.email) {
        return NextResponse.json({ error: "Invalid email/username or password." }, { status: 401 });
      }
      email = lookup.email;
    }

    const serverAuth = await createSupabaseServerAuthClient();
    const { data: signedIn, error: signErr } = await serverAuth.auth.signInWithPassword({
      email,
      password: parsed.data.password,
    });

    if (signErr || !signedIn?.user) {
      return NextResponse.json({ error: "Invalid email/username or password." }, { status: 401 });
    }

    const { data: profileRow } = await sb
      .from("profiles")
      .select("*")
      .eq("id", signedIn.user.id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!profileRow) {
      return NextResponse.json({ error: "Player profile not found." }, { status: 404 });
    }

    return NextResponse.json({ user: mapProfileRow(profileRow as ProfileRow) });
  } catch (err) {
    console.error("[login]", err);
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}
