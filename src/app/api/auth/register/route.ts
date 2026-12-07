import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb, logAudit } from "@/lib/db";
import { mapProfileRow, type ProfileRow } from "@/lib/auth";
import { createSupabaseServerAuthClient } from "@/lib/supabase";
import { checkRateLimit } from "@/lib/rate-limit";
import { grantAbility } from "@/lib/game-engine";

const RegisterSchema = z.object({
  email: z.string().email("Please enter a valid email address.").max(120),
  username: z
    .string()
    .min(3, "Username must be at least 3 characters.")
    .max(24, "Username must be 24 characters or fewer.")
    .regex(/^[a-zA-Z0-9_]+$/, "Username may only contain letters, numbers, and underscores."),
  displayName: z.string().min(2, "Display name must be at least 2 characters.").max(40),
  password: z.string().min(8, "Password must be at least 8 characters.").max(100),
  safetyAcknowledged: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "local";
    const rl = checkRateLimit(`register:${ip}`, 15, 60 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again later." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const username = parsed.data.username.trim().toLowerCase();
    const displayName = parsed.data.displayName.trim();
    const sb = getAdminDb();

    // Check existing email or username in profiles first
    const { data: existing } = await sb
      .from("profiles")
      .select("id, email, username")
      .or(`email.eq.${email},username.eq.${username}`)
      .limit(1)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        {
          error:
            existing.email === email
              ? "An account with this email already exists."
              : "That username is already taken.",
        },
        { status: 409 }
      );
    }

    // Create confirmed Supabase Auth user via secret key (avoids email rate-limit friction for private friend groups)
    const { data: createdAuth, error: authErr } = await sb.auth.admin.createUser({
      email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: { username, display_name: displayName },
    });

    if (authErr || !createdAuth?.user) {
      return NextResponse.json(
        { error: authErr?.message || "Could not create account." },
        { status: authErr?.message?.toLowerCase().includes("already") ? 409 : 400 }
      );
    }

    const userId = createdAuth.user.id;
    const { count: userCount } = await sb
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null);

    const bootstrapAdmin = (process.env.ADMIN_BOOTSTRAP_EMAIL || "admin@jamesgo.local").toLowerCase();
    const role = (userCount || 0) === 0 || email === bootstrapAdmin ? "admin" : "player";
    const safetyAt = parsed.data.safetyAcknowledged ? new Date().toISOString() : null;

    const { data: profileRow, error: profErr } = await sb
      .from("profiles")
      .insert({
        id: userId,
        email,
        username,
        display_name: displayName,
        role,
        james_coins: 75,
        safety_acknowledged_at: safetyAt,
      })
      .select("*")
      .single();

    if (profErr || !profileRow) {
      await sb.auth.admin.deleteUser(userId).catch(() => undefined);
      return NextResponse.json({ error: profErr?.message || "Failed to create profile." }, { status: 500 });
    }

    await Promise.all([
      sb.from("player_preferences").upsert({ user_id: userId }, { onConflict: "user_id" }),
      grantAbility(userId, "jamesd", 2),
      grantAbility(userId, "objection", 2),
      sb.from("notifications").insert({
        user_id: userId,
        type: "welcome",
        title: "WELCOME TO JAMES GO!",
        body: "Spot James H. Brown ads across Alberta while safely stationary. Create or join a private Law Firm to compete with friends!",
      }),
    ]);

    await logAudit(userId, "user_registered", "profile", userId, { role });

    // Establish official Supabase SSR Auth cookies
    const serverAuth = await createSupabaseServerAuthClient();
    await serverAuth.auth.signInWithPassword({ email, password: parsed.data.password });

    return NextResponse.json({ user: mapProfileRow(profileRow as ProfileRow) }, { status: 201 });
  } catch (err) {
    console.error("[register]", err);
    return NextResponse.json({ error: "Registration failed. Please try again." }, { status: 500 });
  }
}
