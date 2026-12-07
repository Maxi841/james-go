import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireAuth } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";
import { grantAbility, grantCoins } from "@/lib/game-engine";

const PurchaseSchema = z.object({
  itemSlug: z.string().min(1),
  idempotencyKey: z.string().min(4).max(80).optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = PurchaseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid purchase request." }, { status: 400 });
    }

    const sb = getAdminDb();
    const { data: item } = await sb
      .from("store_items")
      .select("*")
      .eq("slug", parsed.data.itemSlug)
      .eq("active", true)
      .maybeSingle();

    if (!item) {
      return NextResponse.json({ error: "Store item not found." }, { status: 404 });
    }

    if (item.category !== "ability") {
      const { data: alreadyOwned } = await sb
        .from("store_purchases")
        .select("id")
        .eq("user_id", user.id)
        .eq("store_item_id", item.id)
        .maybeSingle();
      if (alreadyOwned) {
        return NextResponse.json({ error: "You already own this cosmetic item." }, { status: 400 });
      }
    }

    const idempotencyKey = parsed.data.idempotencyKey || `store:${user.id}:${item.id}:${Date.now()}`;
    const metadata = (item.metadata || {}) as Record<string, unknown>;

    // Atomic server-side balance check & debit via PostgreSQL RPC
    const coinRes = await grantCoins(
      user.id,
      -item.price_coins,
      "store_purchase",
      item.id,
      `coin:${idempotencyKey}`,
      `Purchased ${item.name} from The Legal Department`
    );

    if (!coinRes.granted) {
      return NextResponse.json({ error: "This purchase was already processed." }, { status: 409 });
    }

    await sb.from("store_purchases").insert({
      user_id: user.id,
      store_item_id: item.id,
      price_paid: item.price_coins,
      idempotency_key: idempotencyKey,
    });

    if (item.category === "ability" && typeof metadata.abilitySlug === "string") {
      const qty = typeof metadata.quantity === "number" ? metadata.quantity : 1;
      await grantAbility(user.id, metadata.abilitySlug, qty);
    } else {
      const equipPatch: Record<string, string> = {};
      if (typeof metadata.avatarId === "string") equipPatch.avatar_id = metadata.avatarId;
      if (typeof metadata.bannerId === "string") equipPatch.banner_id = metadata.bannerId;
      if (typeof metadata.cardFrameId === "string") equipPatch.card_frame_id = metadata.cardFrameId;
      if (typeof metadata.captureEffectId === "string") equipPatch.capture_effect_id = metadata.captureEffectId;
      if (typeof metadata.titleId === "string") equipPatch.title_id = metadata.titleId;
      if (typeof metadata.mapMarkerId === "string") equipPatch.map_marker_id = metadata.mapMarkerId;
      if (Object.keys(equipPatch).length > 0) {
        await sb.from("profiles").update(equipPatch).eq("id", user.id);
      }
    }

    return NextResponse.json({
      purchased: true,
      itemName: item.name,
      newBalance: coinRes.newBalance,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "Purchase failed.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
