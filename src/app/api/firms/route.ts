import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireAuth } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";
import { generateInviteCode } from "@/lib/utils";
import { evaluateAchievements } from "@/lib/game-engine";

const CreateFirmSchema = z.object({
  name: z.string().min(3, "Firm name must be at least 3 characters.").max(48),
  description: z.string().max(200).optional().default(""),
  emblemId: z.string().max(40).optional().default("scales_gold"),
  territoryEnabled: z.boolean().optional().default(true),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const sb = getAdminDb();

    const { data: mems } = await sb
      .from("law_firm_memberships")
      .select("role, law_firms(*)")
      .eq("user_id", user.id);

    const firms = [];
    for (const m of (mems || []) as Array<Record<string, unknown>>) {
      const lf = (Array.isArray(m.law_firms) ? m.law_firms[0] : m.law_firms) as Record<string, unknown> | null;
      if (!lf) continue;
      const firmId = String(lf.id);
      const [{ count: memberCount }, inviteRes] = await Promise.all([
        sb.from("law_firm_memberships").select("id", { count: "exact", head: true }).eq("firm_id", firmId),
        m.role === "partner"
          ? sb
              .from("invitation_codes")
              .select("code")
              .eq("firm_id", firmId)
              .is("revoked_at", null)
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      firms.push({
        id: firmId,
        name: String(lf.name),
        description: String(lf.description || ""),
        emblemId: String(lf.emblem_id || "scales_gold"),
        createdBy: String(lf.created_by),
        territoryEnabled: Boolean(lf.territory_enabled),
        isDemo: Boolean(lf.is_demo),
        createdAt: String(lf.created_at),
        memberRole: m.role as "partner" | "member",
        memberCount: memberCount || 1,
        inviteCode: inviteRes.data?.code ?? null,
      });
    }

    return NextResponse.json({ firms });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load Law Firms." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = CreateFirmSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid Law Firm details." },
        { status: 400 }
      );
    }

    const sb = getAdminDb();
    const inviteCode = generateInviteCode();

    const { data: firm, error: firmErr } = await sb
      .from("law_firms")
      .insert({
        name: parsed.data.name.trim(),
        description: parsed.data.description.trim(),
        emblem_id: parsed.data.emblemId,
        created_by: user.id,
        territory_enabled: parsed.data.territoryEnabled,
      })
      .select("*")
      .single();

    if (firmErr || !firm) {
      return NextResponse.json({ error: firmErr?.message || "Could not create Law Firm." }, { status: 500 });
    }

    await Promise.all([
      sb.from("law_firm_memberships").insert({
        firm_id: firm.id,
        user_id: user.id,
        role: "partner",
      }),
      sb.from("invitation_codes").insert({
        firm_id: firm.id,
        code: inviteCode,
        created_by: user.id,
      }),
    ]);

    const unlockedAchievements = await evaluateAchievements(user.id);

    return NextResponse.json(
      {
        firm: {
          id: firm.id,
          name: firm.name,
          description: firm.description,
          emblemId: firm.emblem_id,
          createdBy: user.id,
          territoryEnabled: Boolean(firm.territory_enabled),
          isDemo: false,
          memberRole: "partner",
          memberCount: 1,
          inviteCode,
        },
        unlockedAchievements,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create Law Firm." }, { status: 500 });
  }
}
