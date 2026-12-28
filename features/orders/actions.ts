"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/user";
import { bookMemories } from "@/lib/books";
import { DAILY_LIMIT, TOO_MUCH_TODAY } from "@/lib/limits";
import { CHANGED, MAX_WAITING, ORDER_BUCKET, type OrderField, handleSchema, isStatus, orderSchema, printFile, refusal } from "@/lib/orders";
import { payments } from "@/lib/payments/config";
import { type Outcome, refund, settle } from "@/lib/payments/settle";
import { priceOf } from "@/lib/prices";
import { type PdfProblem, albumBookPdf } from "@/lib/print/album-pdf";
import { readBook } from "@/lib/print/book";
import { canPrint, printProblems } from "@/lib/print/check";
import { readShop, wayToPay } from "@/lib/shop";

export type OrderState = { error?: string; /** What was on screen is no longer so. */ changed?: boolean; fields?: Partial<Record<OrderField, string>> };
const isId = (id: unknown): id is string => z.uuid().safeParse(id).success;
const TOO_MANY = "아직 처리되지 않은 주문이 5개 있어요. 결제하거나 취소한 다음 다시 주문해 주세요.";
const FAILED = "주문하지 못했어요. 잠시 후 다시 시도해 주세요.";
function refresh() {
  revalidatePath("/orders", "layout");
  revalidatePath("/admin", "layout");
}
const PROBLEMS: Record<PdfProblem, string> = {
  "not-allowed": "더 이상 쓸 수 없는 사진이나 글이 책에 있어요. 책을 열면 그 부분이 빠져요. 확인한 다음 다시 주문해 주세요.",
  "no-print-consent": "인쇄를 허락받지 않은 사진이나 글이 있어요. 허락을 부탁하거나 책에서 뺀 다음 주문해 주세요.",
  "missing-asset": "사진 파일을 찾을 수 없어요. 책을 열어 그 사진을 다시 넣어 주세요.",
};

/** What the person saw when pressing: how to pay, and how much. */
export type Seen = { way: "card" | "transfer" | "quote"; total: number | null; /** Of the book that was checked. */ revision: number };

/** The form picks the order id, so pressing twice never orders twice. */
export async function placeOrder(bookId: string, orderId: string, seen: Seen, form: FormData): Promise<OrderState> {
  if (!isId(bookId) || !isId(orderId)) return { error: FAILED };
  const parsed = orderSchema.safeParse(Object.fromEntries(form));
  const unread = seen.way !== "quote" && form.get("no_return") !== "on" ? { no_return: "확인해 주셔야 주문할 수 있어요." } : null;
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error) as { fieldErrors: Partial<Record<OrderField, string[]>> };
    return { fields: { ...Object.fromEntries(Object.entries(fieldErrors).map(([key, list]) => [key, list[0]])), ...unread } };
  }
  if (unread) return { fields: unread };
  const { supabase, userId } = await requireUser(`/books/${bookId}/order`);
  const { data: earlier } = await supabase.from("print_orders").select("id").eq("id", orderId).maybeSingle();
  if (earlier) redirect(`/orders/${orderId}?new=1`);

  // Asked before the file is made, since one that is not used cannot be taken away again.
  const { data: waiting } = await supabase.from("print_orders").select("*").eq("orderer_id", userId).in("status", ["unpaid", "requested"]).limit(100);
  if (waiting && waiting.filter((order) => !order.paid_at).length >= MAX_WAITING) return { error: TOO_MANY };

  const { data: book } = await supabase.from("books").select("album_id,document,revision").eq("id", bookId).maybeSingle();
  const document = readBook(book?.document);
  const memories = book && (await bookMemories(supabase, book.album_id));
  if (!memories || !document) return { error: "책을 불러오지 못했어요. 잠시 후 다시 시도해 주세요." };
  // The page checked the same things; the book may have changed since, also by someone else.
  if (book.revision !== seen.revision) return { error: "그사이 책이 바뀌었어요. 바뀐 책을 확인한 다음 다시 눌러 주세요.", changed: true };
  const problems = printProblems(document, memories);
  if (problems.empty) return { error: "아직 빈 책이에요. 책을 꾸민 다음 주문해 주세요." };
  if (!canPrint(problems)) return { error: PROBLEMS[problems.stops.some(({ code }) => code === "gone") ? "not-allowed" : "no-print-consent"], changed: true };
  const shop = await readShop(supabase);
  const way = wayToPay(shop);
  const total = shop && way !== "quote" ? priceOf(shop, document.pageCount, parsed.data.quantity).total : null;
  if (way !== seen.way || total !== seen.total) return { error: CHANGED, changed: true };
  const result = await albumBookPdf(supabase, document, memories, "print");
  if ("problem" in result) return { error: PROBLEMS[result.problem] };

  // The orderer hands the file in but can never read it back, so each try gets a new name.
  const fileId = crypto.randomUUID();
  const upload = await supabase.storage.from(ORDER_BUCKET).upload(printFile(userId, fileId), result.pdf, { contentType: "application/pdf" });
  if (upload.error) {
    console.error("placeOrder upload", upload.error.message);
    return { error: /size/i.test(upload.error.message) ? "책 파일이 너무 커서 주문하지 못했어요. 쪽을 나눠 두 권으로 만들어 주세요." : FAILED };
  }
  const { quantity, recipient, phone, postcode, address, address_detail, request_note } = parsed.data;
  const order = { order_id: orderId, target_book: bookId, quantity, recipient, phone, postcode, address, address_detail, request_note, print_file: fileId };
  const { error } = way === "quote" || total === null ? await supabase.rpc("place_order", order) : await supabase.rpc("buy_book", { ...order, payment_way: way, expected_won: total });
  if (error && error.code !== "23505") {
    console.error("placeOrder", error.code);
    const why = refusal(error);
    if (why) return { error: why, changed: true };
    return { error: error.code === "54000" ? TOO_MANY : error.code === DAILY_LIMIT ? TOO_MUCH_TODAY : FAILED };
  }
  refresh();
  redirect(`/orders/${orderId}?new=1`);
}

/** Unpaid: at once. Paid by card and not looked at yet: refunded at once. Otherwise it is asked for. */
export async function cancelOrder(orderId: string): Promise<{ error?: string }> {
  if (!isId(orderId)) return { error: "주문을 찾지 못했어요." };
  const { supabase, userId } = await requireUser(`/orders/${orderId}`);
  const { data: row } = await supabase.from("print_orders").select("*").eq("id", orderId).eq("orderer_id", userId).maybeSingle();
  if (!row) return { error: "주문을 찾지 못했어요." };
  if (row.paid_at) return refundCard(orderId, "구매자가 취소함");
  const { data, error } = await supabase.rpc("cancel_order", { target_order: orderId });
  if (error) return { error: "취소하지 못했어요. 잠시 후 다시 시도해 주세요." };
  refresh();
  return data ? {} : { error: "지금은 여기서 취소할 수 없어요. 새로고침해서 주문 상태를 확인해 주세요." };
}

/** begin_refund lets an admin at any time, and the orderer only before the order is confirmed. */
async function refundCard(orderId: string, reason: string): Promise<{ error?: string }> {
  const { supabase } = await requireUser(`/orders/${orderId}`);
  const config = payments();
  if (!config) return { error: "지금은 카드 결제를 되돌릴 수 없어요. 잠시 후 다시 시도해 주세요." };
  const outcome = await refund(supabase, config, orderId, reason);
  refresh();
  if (outcome === "refunded") return {};
  if (outcome === "refused") return { error: "이 주문은 바로 환불할 수 없어요. 새로고침해서 주문 상태를 확인해 주세요." };
  if (outcome === "waiting") return { error: "환불 결과를 아직 받지 못했어요. 새로고침해서 결과를 확인해 주세요." };
  return { error: "결제사에서 환불을 처리하지 못했어요. 잠시 후 다시 시도해 주세요." };
}

export async function askToCancel(orderId: string, reason: string): Promise<{ error?: string }> {
  const text = z.string().trim().min(1).max(300).safeParse(reason);
  if (!isId(orderId)) return { error: "주문을 찾지 못했어요." };
  if (!text.success) return { error: "취소하는 이유를 300자 안으로 적어 주세요." };
  const { supabase } = await requireUser(`/orders/${orderId}`);
  const { data, error } = await supabase.rpc("ask_to_cancel", { target_order: orderId, reason: text.data });
  if (error) return { error: "요청하지 못했어요. 잠시 후 다시 시도해 주세요." };
  refresh();
  return data ? {} : { error: "이미 제작을 시작한 주문이라 취소할 수 없어요." };
}

/** After a lost answer from Toss; for whoever can see the order. */
export async function checkPayment(orderId: string): Promise<{ outcome: Outcome }> {
  if (!isId(orderId)) return { outcome: "waiting" };
  const { supabase } = await requireUser(`/orders/${orderId}`);
  const { data } = await supabase.from("print_payments").select("payment_key,amount_won,status").eq("order_id", orderId).in("status", ["confirming", "refunding"]).maybeSingle();
  const config = payments();
  if (data && !config) return { outcome: "waiting" };
  const outcome = data && config ? await settle(supabase, config, { order: orderId, key: data.payment_key, amount: data.amount_won }, data.status as "confirming" | "refunding") : "done";
  if (outcome !== "waiting") refresh();
  return { outcome };
}

export async function confirmDeposit(orderId: string): Promise<{ error?: string }> {
  return byAdmin("mark_paid", orderId, "입금으로 표시하지 못했어요. 새로고침해서 주문 상태를 확인해 주세요.");
}
export async function confirmPaidBack(orderId: string): Promise<{ error?: string }> {
  return byAdmin("mark_refunded", orderId, "환불로 표시하지 못했어요. 새로고침해서 주문 상태를 확인해 주세요.");
}
export async function refundByAdmin(orderId: string): Promise<{ error?: string }> {
  return isId(orderId) ? refundCard(orderId, "판매자가 취소함") : { error: "주문을 찾지 못했어요." };
}
async function byAdmin(what: "mark_paid" | "mark_refunded", orderId: string, failed: string): Promise<{ error?: string }> {
  if (!isId(orderId)) return { error: failed };
  const { supabase } = await requireUser(`/admin/orders/${orderId}`);
  const { data, error } = await supabase.rpc(what, { target_order: orderId });
  if (error) console.error(what, error.code, error.message);
  refresh();
  return data ? {} : { error: failed };
}

export type HandleState = { error?: string; saved?: boolean };

/** `seen` is the status on screen; if the orderer canceled meanwhile, nothing is overwritten. */
export async function handleOrder(orderId: string, seen: string, _: HandleState, form: FormData): Promise<HandleState> {
  if (!isId(orderId) || !isStatus(seen)) return { error: "주문을 찾지 못했어요." };
  const parsed = handleSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { supabase } = await requireUser(`/admin/orders/${orderId}`);
  const { data, error } = await supabase.from("print_orders").update(parsed.data).eq("id", orderId).eq("status", seen).select("id");
  if (error) {
    console.error("handleOrder", error.code, error.message);
    return { error: refusal(error) ?? "저장하지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  if (!data.length) return { error: "그사이 주문 상태가 바뀌었어요. 새로고침한 다음 다시 저장해 주세요." };
  refresh();
  return { saved: true };
}

const amount = (most: number) => z.string().transform((value) => value.replace(/[\s,원]/g, "")).refine((value) => /^\d{0,8}$/.test(value) && Number(value) <= most, `${most.toLocaleString("ko-KR")}원까지 숫자로 적어 주세요.`);
const orZero = (most: number) => amount(most).transform(Number);
const shopSchema = z.object({
  selling: z.literal("on").optional().transform((value) => value === "on"),
  book_won: amount(1_000_000).refine((value) => !value || Number(value) >= 100, "100원 이상으로 적어 주세요.").transform((value) => (value ? Number(value) : null)),
  base_pages: z.coerce.number().int().min(4).max(200).refine((value) => value % 4 === 0),
  sheet_won: orZero(100_000),
  shipping_won: orZero(100_000),
  free_from_won: amount(10_000_000).transform((value) => (value ? Number(value) : null)),
  bank_account: z.string().trim().max(100, "100자까지 쓸 수 있어요."),
}).refine((shop) => !shop.selling || shop.book_won !== null, { path: ["book_won"], message: "판매하려면 책값을 적어 주세요." });
export type ShopState = { saved?: boolean; error?: string; fields?: Partial<Record<keyof z.input<typeof shopSchema>, string>> };

export async function saveShop(form: FormData): Promise<ShopState> {
  const parsed = shopSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error) as { fieldErrors: Record<string, string[]> };
    return { fields: Object.fromEntries(Object.entries(fieldErrors).map(([key, list]) => [key, list[0]])) };
  }
  const { supabase } = await requireUser("/admin/settings");
  const { data, error } = await supabase.from("shop_settings").update(parsed.data).eq("id", true).select("id");
  if (error || !data.length) {
    console.error("saveShop", error?.code, error?.message);
    return { error: "저장하지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  refresh();
  return { saved: true };
}

/** Tells everyone whose memories may not be printed yet. */
export async function askToPrint(bookId: string): Promise<{ error?: string }> {
  if (!isId(bookId)) return { error: "책을 찾지 못했어요." };
  const { supabase } = await requireUser(`/books/${bookId}/order`);
  const { error } = await supabase.rpc("ask_to_print", { target_book: bookId });
  if (error) {
    console.error("askToPrint", error.code, error.message);
    return { error: "부탁하지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  revalidatePath(`/books/${bookId}/order`);
  return {};
}
