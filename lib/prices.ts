import type { Database } from "@/lib/supabase/database.types";

export type Shop = Database["public"]["Tables"]["shop_settings"]["Row"];
export type Prices = Pick<Shop, "book_won" | "base_pages" | "sheet_won" | "shipping_won" | "free_from_won">;

/** As private.book_won and private.add_order count it; the database has the last word. */
export function priceOf(prices: Prices, pages: number, quantity: number) {
  const unit = (prices.book_won ?? 0) + Math.ceil(Math.max(pages - prices.base_pages, 0) / 4) * prices.sheet_won;
  const books = unit * quantity;
  const shipping = prices.free_from_won !== null && books >= prices.free_from_won ? 0 : prices.shipping_won;
  return { unit, books, shipping, total: books + shipping };
}
