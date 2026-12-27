import { z } from "zod";
import { ORDER_BUCKET } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";

/**
 * The print file of an order, for admins only. open_print_file decides and writes
 * it down; without that, storage does not give the file out either.
 */
export async function GET(_: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const missing = () => new Response("주문 파일을 찾을 수 없어요.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  if (!z.uuid().safeParse(orderId).success) return missing();
  const supabase = await createClient();
  const { data: path, error: refused } = await supabase.rpc("open_print_file", { target_order: orderId });
  if (refused || !path) return missing();
  const { data: order } = await supabase.from("print_orders").select("book_title,quantity").eq("id", orderId).maybeSingle();
  if (!order) return missing();
  const { data, error } = await supabase.storage.from(ORDER_BUCKET).download(path);
  if (error) return missing();
  const name = encodeURIComponent(`${order.book_title}_${order.quantity}권_${orderId.slice(0, 8)}.pdf`).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
  return new Response(data.stream(), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="order.pdf"; filename*=UTF-8''${name}`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
