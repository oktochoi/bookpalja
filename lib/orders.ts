import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { formatShortDay } from "@/lib/friends";
import type { Database, OrderStatus } from "@/lib/supabase/database.types";

export const ORDER_BUCKET = "orders";
export const printFile = (userId: string, fileId: string) => `${userId}/${fileId}.pdf`;
export const MAX_WAITING = 5;
export const MAX_QUANTITY = 100;

/** In the order things happen. `label` is for admins, `told` for the person who ordered. */
export const ORDER_STATUS: Record<OrderStatus, { label: string; told: string }> = {
  unpaid: { label: "결제 전", told: "아직 결제하지 않은 주문이에요." },
  requested: { label: "새 주문", told: "신청을 받았어요. 금액과 입금 방법은 여기에서 알려 드릴게요." },
  confirmed: { label: "확인함", told: "주문을 확인했어요." },
  printing: { label: "제작 중", told: "책을 만들고 있어요." },
  shipped: { label: "발송함", told: "책을 보냈어요." },
  delivered: { label: "완료", told: "책이 도착했어요." },
  canceled: { label: "취소", told: "취소된 주문이에요." },
};
export const STATUSES = Object.keys(ORDER_STATUS) as OrderStatus[];
export const isStatus = (value: unknown): value is OrderStatus => STATUSES.includes(value as OrderStatus);

const line = (max: number, missing: string) =>
  z.string().transform((value) => value.replace(/\s+/g, " ").trim())
    .refine((value) => value.length > 0, missing)
    .refine((value) => value.length <= max, `${max}자까지 쓸 수 있어요.`);
const optional = (max: number) => z.string().trim().max(max, `${max}자까지 쓸 수 있어요.`);

export const orderSchema = z.object({
  quantity: z.coerce.number("수량을 숫자로 적어 주세요.").int("수량을 숫자로 적어 주세요.").min(1, "한 권부터 신청할 수 있어요.").max(MAX_QUANTITY, `한 번에 ${MAX_QUANTITY}권까지 신청할 수 있어요.`),
  recipient: line(30, "받는 사람을 적어 주세요."),
  phone: z.string().transform((value) => value.replace(/[\s-]/g, "")).refine((value) => /^0\d{8,10}$/.test(value), "연락처를 확인해 주세요. 예: 010-1234-5678"),
  postcode: z.string().trim().regex(/^\d{5}$/, "우편번호 5자리를 적어 주세요."),
  address: line(120, "주소를 적어 주세요."),
  address_detail: optional(80),
  request_note: optional(300),
  agree: z.literal("on", "동의해야 주문할 수 있어요."),
});
export type OrderField = keyof z.input<typeof orderSchema> | "no_return";

export const handleSchema = z.object({
  status: z.enum(["unpaid", "requested", "confirmed", "printing", "shipped", "delivered", "canceled"]),
  price_won: z.string().transform((value) => value.replace(/[\s,원]/g, "")).refine((value) => /^\d{0,8}$/.test(value) && Number(value) <= 10_000_000, "금액을 숫자로 적어 주세요.").transform((value) => (value ? Number(value) : null)).optional(),
  tracking: optional(60),
  message: optional(500),
});

type OrderRow = Database["public"]["Tables"]["print_orders"]["Row"];
/** Before the SQL for payments is applied, orders come without these. */
export const readOrder = (row: OrderRow): OrderRow => ({
  ...row,
  order_no: row.order_no ?? row.id.slice(0, 8).toUpperCase(),
  payment_way: row.payment_way ?? "quote",
  unit_won: row.unit_won ?? null,
  shipping_won: row.shipping_won ?? null,
  paid_at: row.paid_at ?? null,
  refunded_won: row.refunded_won ?? 0,
  cancel_asked_at: row.cancel_asked_at ?? null,
  cancel_reason: row.cancel_reason ?? "",
});

type Told = Pick<OrderRow, "status" | "payment_way" | "paid_at" | "refunded_won" | "cancel_asked_at" | "price_won">;
export function toldOf({ status, payment_way, paid_at, refunded_won, cancel_asked_at, price_won }: Told): string {
  if (status === "canceled" && refunded_won) return "취소하고 환불한 주문이에요.";
  if (status !== "canceled" && paid_at && cancel_asked_at) return "취소를 요청한 주문이에요.";
  if (status === "unpaid" && payment_way === "transfer") return "입금을 기다리고 있어요.";
  if (status === "requested" && paid_at) return payment_way === "card" ? "결제했어요. 확인한 다음 제작을 시작할게요." : "입금을 확인했어요. 곧 제작을 시작할게요.";
  if (status === "requested" && price_won !== null) return "금액을 알려 드렸어요. 아래 안내를 확인해 주세요.";
  return ORDER_STATUS[status].told;
}

/** A few words under a book on a shelf. Null: nothing is going on. */
export function shortly(order: OrderRow): string | null {
  const { status, paid_at, price_won, created_at } = order;
  if (status === "canceled") return null;
  if (paid_at && order.cancel_asked_at) return "취소 요청함";
  if (status === "requested" && !paid_at && price_won !== null) return "금액 안내가 왔어요";
  if (status === "requested") return `${paid_at ? "결제함" : "주문 신청함"} · ${formatShortDay(created_at)}`;
  return { unpaid: order.payment_way === "transfer" ? "입금 기다리는 중" : "아직 결제 전", confirmed: "주문 확인됨", printing: "제작 중", shipped: "발송함", delivered: "배송 완료" }[status];
}
/** The latest order of each of one's own books that was not canceled. */
export async function lastOrders(supabase: SupabaseClient<Database>, userId: string) {
  const { data, error } = await supabase.from("print_orders").select("*").eq("orderer_id", userId).order("created_at", { ascending: false }).limit(200);
  if (error) console.error("last orders", error.code, error.message);
  return (bookId: string) => {
    const row = data?.find((one) => one.book_id === bookId && one.status !== "canceled");
    return row && { id: row.id, says: shortly(readOrder(row)) };
  };
}
export const owes = (order: Pick<OrderRow, "status" | "price_won" | "paid_at">) => !order.paid_at && !!order.price_won && order.status !== "canceled";
/** Ends a transfer's sender name, so the money can be matched to the order. */
export const depositName = (orderNo: string) => orderNo.slice(-6);

/** The rules the database keeps, in words. Null: something else went wrong. */
export function refusal(error: { code?: string; message: string }): string | null {
  if (error.code !== "PT409") return null;
  return {
    "price is fixed": "이미 결제했거나 가격표로 받은 주문이라 금액을 바꿀 수 없어요.",
    "already canceled": "취소된 주문은 되돌릴 수 없어요.",
    "payment in progress": "결제나 환불 결과를 기다리고 있어요. 결제 상태를 먼저 확인해 주세요.",
    "refund first": "결제한 주문이에요. 환불부터 해 주세요.",
    "not paid": "아직 결제하지 않은 주문이에요.",
    "no print consent": "인쇄를 허락받지 않은 사진이나 글이 있어요. 허락을 부탁하거나 책에서 뺀 다음 주문해 주세요.",
    "not selling": CHANGED,
    "price changed": CHANGED,
  }[error.message] ?? null;
}
export const CHANGED = "그사이 금액이나 결제 방법이 바뀌었어요. 확인한 다음 다시 눌러 주세요.";

export const won = (amount: number) => `${amount.toLocaleString("ko-KR")}원`;
export const phoneText = (phone: string) => phone.replace(/^(02|0\d{2})(\d{3,4})(\d{4})$/, "$1-$2-$3");

/** Hides admin links and pages; the database decides what is really allowed. */
export async function isAdmin(supabase: SupabaseClient<Database>): Promise<boolean> {
  const { data, error } = await supabase.rpc("am_i_admin");
  if (error) console.error("isAdmin", error.code, error.message);
  return data === true;
}
