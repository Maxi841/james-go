import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireAuth } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";

const JoinSchema = z.object({
  code: z.string().min(4, "Enter a valid invitation code.").max(24),
});

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = JoinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid code." }, { status: 400 });
    }

    const codeNorm = parsed.data.code.trim().toUpperCase();
    const sb = getAdminDb();

    const { data: invite } = await sb
      .from("invitation_codes")
      .select("id, firm_id, expires_at, uses_count, max_uses, law_firms(name)")
      .eq("code", codeNorm)
      .is("revoked_at", null)
      .maybeSingle();

    if (!invite) {
      return NextResponse.json({ error: "Invitation code not found or has been revoked." }, { status: 404 });
    }
    if (invite.expires_at && new Date(invite.expires_at) < new Date()) {
      return NextResponse.json({ error: "This invitation code has expired." }, { status: 410 });
    }
    if (invite.max_uses != null && invite.uses_count >= invite.max_uses) {
      return NextResponse.json({ error: "This invitation code has reached its usage limit." }, { status: 410 });
    }

    const { data: already } = await sb
      .from("law_firm_memberships")
      .select("id")
      .eq("firm_id", invite.firm_id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (already) {
      return NextResponse.json({ error: "You are already a member of this Law Firm." }, { status: 409 });
    }

    await Promise.all([
      sb.from("law_firm_memberships").insert({
        firm_id: invite.firm_id,
        user_id: user.id,
        role: "member",
      }),
      sb
        .from("invitation_codes")
        .update({ uses_count: (invite.uses_count || 0) + 1 })
        .eq("id", invite.id),
    ]);

    const firmObj = Array.isArray(invite.law_firms) ? invite.law_firms[0] : invite.law_firms;
    return NextResponse.json({
      joined: true,
      firmId: invite.firm_id,
      firmName: (firmObj as { name?: string } | null)?.name || "Law Firm",
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not join Law Firm." }, { status: 500 });
  }
}
