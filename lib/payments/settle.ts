import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Payments } from "./config";
import { type Answer, type TossPayment, confirm, giveBack, lookUp } from "./toss";

type Client = SupabaseClient<Database>;
type Ours = { order: string; key: string; amount: number };
/** waiting: the company has not said yet, or our database did not take it down; look again later. */
export type Outcome = "done" | "refunded" | "failed" | "waiting";

const FAILED = ["ABORTED", "EXPIRED"];
const TAKEN = ["DONE", "CANCELED", "PARTIAL_CANCELED"];
const returned = (payment: TossPayment) => (payment.cancels ?? []).reduce((sum, { cancelAmount }) => sum + cancelAmount, 0);

/** Writes down what is certain. False: not one of ours. Null: our database did not take it. */
export async function record(supabase: Client, config: Payments, { order, key, amount }: Ours, payment: TossPayment | null): Promise<boolean | null> {
  const url = payment?.receipt?.url;
  const { data, error } = await supabase.rpc("record_payment", {
    server_key: config.serverKey, payment_key: key, target_order: order, amount, state: payment ? "done" : "failed",
    method: payment?.method ?? "", receipt_url: url?.startsWith("https://") ? url : null, approved_at: payment?.approvedAt ?? null, canceled: payment ? returned(payment) : 0,
  });
  if (error) console.error("record_payment", order, error.code, error.message);
  return error ? null : data;
}

/** What an answer about a payment means for the order it should belong to. */
async function take(supabase: Client, config: Payments, ours: Ours, answer: Answer): Promise<Outcome> {
  if (!("payment" in answer)) return answer.status === 404 && (await record(supabase, config, ours, null)) ? "failed" : "waiting";
  const { payment } = answer;
  const mine = payment.orderId === ours.order && payment.totalAmount === ours.amount;
  if (!mine || FAILED.includes(payment.status)) return (await record(supabase, config, ours, null)) ? "failed" : "waiting";
  if (!TAKEN.includes(payment.status)) return "waiting";
  if (!(await record(supabase, config, ours, payment))) return "waiting";
  return returned(payment) >= ours.amount ? "refunded" : "done";
}

/** What Toss tells us by itself. False: it has to tell again. */
export async function heard(supabase: Client, config: Payments, payment: TossPayment): Promise<boolean> {
  const over = FAILED.includes(payment.status);
  if (!over && !TAKEN.includes(payment.status)) return true;
  return (await record(supabase, config, { order: payment.orderId, key: payment.paymentKey, amount: payment.totalAmount }, over ? null : payment)) !== null;
}

/** Takes the money for a payment that begin_payment let through. */
export async function charge(supabase: Client, config: Payments, ours: Ours): Promise<Outcome> {
  const answer = await confirm(config, ours.key, ours.order, ours.amount);
  if ("payment" in answer) return take(supabase, config, ours, answer);
  console.error("charge", ours.order, answer.status, answer.code);
  // An error is not proof that nothing was taken: only the payment itself is.
  const after = await lookUp(config, ours.key);
  const outcome = await take(supabase, config, ours, after);
  if (outcome !== "waiting") return outcome;
  // Refused for good, and the payment itself was not touched.
  const refused = answer.status >= 400 && answer.status < 500 && answer.status !== 409 && answer.status !== 429;
  const untouched = "payment" in after && !TAKEN.includes(after.payment.status);
  return refused && untouched && (await record(supabase, config, ours, null)) ? "failed" : "waiting";
}

/** After a lost answer: asks what became of a payment, and finishes what was begun. */
export async function settle(supabase: Client, config: Payments, ours: Ours, status: "confirming" | "refunding"): Promise<Outcome> {
  const answer = await lookUp(config, ours.key);
  if (status === "confirming" && "payment" in answer && answer.payment.status === "IN_PROGRESS") return charge(supabase, config, ours);
  return take(supabase, config, ours, answer);
}

/** `order` must be one the caller may refund; begin_refund decides that. */
export async function refund(supabase: Client, config: Payments, order: string, reason: string): Promise<Outcome | "refused"> {
  const { data: begun, error } = await supabase.rpc("begin_refund", { target_order: order });
  if (error) console.error("begin_refund", order, error.code, error.message);
  if (!begun) return "refused";
  const ours = { order, key: begun.payment_key, amount: begun.amount };
  const answer = await giveBack(config, ours.key, reason);
  if ("payment" in answer) return take(supabase, config, ours, answer);
  console.error("refund", order, answer.status, answer.code);
  // Already given back, refused, or lost on the way: the payment tells which.
  return take(supabase, config, ours, await lookUp(config, ours.key));
}
