import type { SupabaseClient } from "@supabase/supabase-js";
import { payments } from "@/lib/payments/config";
import type { Shop } from "@/lib/prices";
import type { Database } from "@/lib/supabase/database.types";

/** Null when prices cannot be read, as before the SQL for them is applied. */
export async function readShop(supabase: SupabaseClient<Database>): Promise<Shop | null> {
  const { data, error } = await supabase.from("shop_settings").select("*").eq("id", true).maybeSingle();
  if (error) console.error("shop_settings", error.code, error.message);
  return data;
}

/** How a book can be bought now. quote: ask first, and hear the price later. */
export function wayToPay(shop: Shop | null, online = !!payments()): "card" | "transfer" | "quote" {
  if (!shop?.selling || shop.book_won === null) return "quote";
  return online ? "card" : shop.bank_account.trim() ? "transfer" : "quote";
}
