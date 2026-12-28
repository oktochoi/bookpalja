import { z } from "zod";
import { payments } from "@/lib/payments/config";
import { heard } from "@/lib/payments/settle";
import { lookUp } from "@/lib/payments/toss";
import { createClient } from "@/lib/supabase/server";

const message = z.object({ eventType: z.string(), data: z.object({ paymentKey: z.string().min(1).max(200) }) });

/**
 * Toss tells of a change here, also of refunds made in its own screens. Anyone can post
 * to this address, so the message is only a hint: the payment is looked up at Toss.
 */
export async function POST(request: Request) {
  const config = payments();
  if (!config) return new Response(null, { status: 503 });
  const parsed = message.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.eventType !== "PAYMENT_STATUS_CHANGED") return new Response(null, { status: 200 });
  const answer = await lookUp(config, parsed.data.data.paymentKey);
  if (!("payment" in answer)) return new Response(null, { status: answer.status === 404 ? 200 : 502 });
  if (!z.uuid().safeParse(answer.payment.orderId).success) return new Response(null, { status: 200 });
  return new Response(null, { status: (await heard(await createClient(), config, answer.payment)) ? 200 : 502 });
}
