import { NextResponse } from "next/server";
import { z } from "zod";
import { payments } from "@/lib/payments/config";
import { charge } from "@/lib/payments/settle";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 90;
const query = z.object({ paymentKey: z.string().min(1).max(200), orderId: z.uuid(), amount: z.coerce.number().int().positive() });

/**
 * Where the payment window sends people back. Nothing in the address is believed: our
 * database compares the amount with the order, and Toss is asked to take exactly that.
 */
export async function GET(request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const url = new URL(request.url);
  const back = (result: string) => new NextResponse(null, { status: 303, headers: { Location: `/orders/${encodeURIComponent(orderId)}${result && `?result=${result}`}`, "Cache-Control": "no-store" } });
  const parsed = query.safeParse(Object.fromEntries(url.searchParams));
  // After signing in again the address has lost its query; the order says what is left to do.
  if (!parsed.success || parsed.data.orderId !== orderId) return back("");
  const config = payments();
  if (!config) return back("failed");
  const { paymentKey, amount } = parsed.data;
  const supabase = await createClient();
  const { data: go, error } = await supabase.rpc("begin_payment", { server_key: config.serverKey, target_order: orderId, payment_key: paymentKey, amount });
  if (error) {
    console.error("begin_payment", orderId, error.code, error.message);
    return back("failed"); // Toss was not told to take anything.
  }
  if (go === "no") return back("failed");
  if (go !== "go") return back("");
  const outcome = await charge(supabase, config, { order: orderId, key: paymentKey, amount });
  return back(outcome === "failed" ? "failed" : "");
}
