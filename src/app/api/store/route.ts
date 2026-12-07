import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";
import { DEMO_STORE, isDemoModeAllowed } from "@/lib/demo-data";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get("demo") === "true" && isDemoModeAllowed()) {
    return NextResponse.json({ items: DEMO_STORE, isDemo: true });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const sb = getAdminDb();
  const [itemsRes, ownedRes] = await Promise.all([
    sb
      .from("store_items")
      .select("*")
      .eq("active", true)
      .order("category", { ascending: true })
      .order("price_coins", { ascending: true }),
    sb.from("store_purchases").select("store_item_id").eq("user_id", user.id),
  ]);

  const ownedSet = new Set((ownedRes.data || []).map((o) => o.store_item_id as string));

  return NextResponse.json({
    items: (itemsRes.data || []).map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      category: r.category,
      rarity: r.rarity,
      priceCoins: r.price_coins,
      description: r.description,
      metadata: (r.metadata || {}) as Record<string, unknown>,
      owned: r.category === "ability" ? false : ownedSet.has(r.id),
    })),
    balance: user.jamesCoins,
    isDemo: false,
  });
}
