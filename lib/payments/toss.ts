import { z } from "zod";
import type { Payments } from "./config";

const paymentSchema = z.object({
  paymentKey: z.string(),
  orderId: z.string(),
  status: z.string(),
  totalAmount: z.number(),
  method: z.string().nullish(),
  approvedAt: z.string().nullish(),
  receipt: z.object({ url: z.string() }).nullish(),
  cancels: z.array(z.object({ cancelAmount: z.number() })).nullish(),
});
export type TossPayment = z.infer<typeof paymentSchema>;
/** `status` 0: no answer that can be understood, so nobody knows what happened. */
export type Answer = { payment: TossPayment } | { status: number; code: string };

async function call({ api, secretKey }: Payments, path: string, body?: object): Promise<Answer> {
  try {
    const response = await fetch(`${api}/v1/payments/${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    const data: unknown = await response.json();
    if (response.ok) return { payment: paymentSchema.parse(data) };
    return { status: response.status, code: String((data as { code?: unknown } | null)?.code ?? "UNKNOWN") };
  } catch (error) {
    console.error("toss", path.split("/").at(-1) === "confirm" ? "confirm" : "call", (error as Error).name);
    return { status: 0, code: "NO_ANSWER" };
  }
}

/** Takes the money. Doing it again is refused by Toss, never charged again. */
export const confirm = (config: Payments, paymentKey: string, orderId: string, amount: number) => call(config, "confirm", { paymentKey, orderId, amount });
export const lookUp = (config: Payments, paymentKey: string) => call(config, encodeURIComponent(paymentKey));
export const lookUpOrder = (config: Payments, orderId: string) => call(config, `orders/${encodeURIComponent(orderId)}`);
/** Gives back all that is left; when nothing is, Toss refuses. */
export const giveBack = (config: Payments, paymentKey: string, cancelReason: string) => call(config, `${encodeURIComponent(paymentKey)}/cancel`, { cancelReason: cancelReason.slice(0, 200) });
