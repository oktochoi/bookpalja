import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Payments } from "./config";
import { lookUpOrder } from "./toss";

const NOBODY = "00000000-0000-4000-8000-000000000000";

/** Asks both sides something harmless to see whether they accept our keys. Null: they do. */
export async function connectionProblem(supabase: SupabaseClient<Database>, config: Payments): Promise<string | null> {
  const [ours, toss] = await Promise.all([
    supabase.rpc("record_payment", { server_key: config.serverKey, payment_key: "check", target_order: NOBODY, amount: 1, state: "failed", method: "", receipt_url: null, approved_at: null, canceled: 0 }),
    lookUpOrder(config, NOBODY),
  ]);
  if (ours.error) return ours.error.code === "42501" ? "PAYMENT_SERVER_KEY가 DB에 등록한 값과 달라요." : "결제용 SQL이 적용되지 않았어요.";
  if ("payment" in toss || toss.status === 404) return null;
  return toss.status === 0 || toss.status >= 500 ? "토스페이먼츠가 응답하지 않아요. 잠시 후 새로고침해 주세요." : `토스페이먼츠가 시크릿 키를 받아들이지 않았어요. (${/^[A-Z_]{1,60}$/.test(toss.code) ? toss.code : toss.status})`;
}
