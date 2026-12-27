import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, OrderStatus } from "@/lib/supabase/database.types";

export const ORDER_BUCKET = "orders";
export const printFile = (userId: string, fileId: string) => `${userId}/${fileId}.pdf`;
export const MAX_WAITING = 5;
export const MAX_QUANTITY = 100;

/** In the order things happen. `label` is for admins, `told` for the person who ordered. */
export const ORDER_STATUS: Record<OrderStatus, { label: string; told: string }> = {
  requested: { label: "새 신청", told: "신청을 받았어요. 확인하고 안내할게요." },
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
  agree: z.literal("on", "동의해야 주문을 신청할 수 있어요."),
});
export type OrderField = keyof z.input<typeof orderSchema>;

export const handleSchema = z.object({
  status: z.enum(["requested", "confirmed", "printing", "shipped", "delivered", "canceled"]),
  price_won: z.string().transform((value) => value.replace(/[\s,원]/g, "")).refine((value) => /^\d{0,8}$/.test(value) && Number(value) <= 10_000_000, "금액을 숫자로 적어 주세요.").transform((value) => (value ? Number(value) : null)),
  tracking: optional(60),
  message: optional(500),
});

export const won = (amount: number) => `${amount.toLocaleString("ko-KR")}원`;
export const phoneText = (phone: string) => phone.replace(/^(02|0\d{2})(\d{3,4})(\d{4})$/, "$1-$2-$3");

/** Hides admin links and pages; the database decides what is really allowed. */
export async function isAdmin(supabase: SupabaseClient<Database>): Promise<boolean> {
  const { data, error } = await supabase.rpc("am_i_admin");
  if (error) console.error("isAdmin", error.code, error.message);
  return data === true;
}
