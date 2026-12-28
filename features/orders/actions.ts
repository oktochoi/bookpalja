"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/user";
import { bookMemories } from "@/lib/books";
import { DAILY_LIMIT, TOO_MUCH_TODAY } from "@/lib/limits";
import { MAX_WAITING, ORDER_BUCKET, type OrderField, handleSchema, isStatus, orderSchema, printFile } from "@/lib/orders";
import { type PdfProblem, albumBookPdf } from "@/lib/print/album-pdf";
import { readBook } from "@/lib/print/book";

export type OrderState = { error?: string; fields?: Partial<Record<OrderField, string>> };
const isId = (id: unknown): id is string => z.uuid().safeParse(id).success;
const TOO_MANY = "확인을 기다리는 주문이 이미 5개 있어요. 확인된 다음 다시 신청해 주세요.";
const FAILED = "주문을 신청하지 못했어요. 잠시 후 다시 시도해 주세요.";
const PROBLEMS: Record<PdfProblem, string> = {
  "not-allowed": "더 이상 쓸 수 없는 사진이나 글이 책에 있어요. 책을 열면 그 부분이 빠져요. 확인한 다음 다시 신청해 주세요.",
  "no-print-consent": "친구가 인쇄에는 동의하지 않은 사진이나 글이 있어요. 책에서 빼거나, 친구에게 앨범의 ‘함께하는 친구’에서 인쇄를 허락해 달라고 부탁해 주세요.",
  "missing-asset": "사진 파일을 찾을 수 없어요. 책을 열어 그 사진을 다시 넣어 주세요.",
};

/** The form picks the order id, so pressing twice never orders twice. */
export async function placeOrder(bookId: string, orderId: string, form: FormData): Promise<OrderState> {
  if (!isId(bookId) || !isId(orderId)) return { error: FAILED };
  const parsed = orderSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error) as { fieldErrors: Partial<Record<OrderField, string[]>> };
    return { fields: Object.fromEntries(Object.entries(fieldErrors).map(([key, list]) => [key, list[0]])) };
  }
  const { supabase, userId } = await requireUser(`/books/${bookId}/order`);
  const { data: earlier } = await supabase.from("print_orders").select("id").eq("id", orderId).maybeSingle();
  if (earlier) redirect(`/orders?new=${orderId}`);

  // Asked before the file is made, since one that is not used cannot be taken away again.
  const { data: waiting } = await supabase.from("print_orders").select("id").eq("orderer_id", userId).eq("status", "requested").limit(MAX_WAITING);
  if (waiting && waiting.length >= MAX_WAITING) return { error: TOO_MANY };

  const { data: book } = await supabase.from("books").select("album_id,document").eq("id", bookId).maybeSingle();
  const document = readBook(book?.document);
  const memories = book && (await bookMemories(supabase, book.album_id));
  if (!memories || !document) return { error: "책을 불러오지 못했어요. 잠시 후 다시 시도해 주세요." };
  if (document.spreads.every((spread) => !spread.elements.length)) return { error: "아직 빈 책이에요. 책을 꾸민 다음 신청해 주세요." };
  const result = await albumBookPdf(supabase, document, memories, "print");
  if ("problem" in result) return { error: PROBLEMS[result.problem] };

  // The orderer hands the file in but can never read it back, so each try gets a new name.
  const fileId = crypto.randomUUID();
  const upload = await supabase.storage.from(ORDER_BUCKET).upload(printFile(userId, fileId), result.pdf, { contentType: "application/pdf" });
  if (upload.error) {
    console.error("placeOrder upload", upload.error.message);
    return { error: /size/i.test(upload.error.message) ? "책 파일이 너무 커서 신청하지 못했어요. 쪽을 나눠 두 권으로 만들어 주세요." : FAILED };
  }
  const { quantity, recipient, phone, postcode, address, address_detail, request_note } = parsed.data;
  const { error } = await supabase.rpc("place_order", { order_id: orderId, target_book: bookId, quantity, recipient, phone, postcode, address, address_detail, request_note, print_file: fileId });
  if (error && error.code !== "23505") {
    console.error("placeOrder", error.code);
    return { error: error.code === "54000" ? TOO_MANY : error.code === DAILY_LIMIT ? TOO_MUCH_TODAY : FAILED };
  }
  revalidatePath("/orders");
  revalidatePath("/admin", "layout");
  redirect(`/orders?new=${orderId}`);
}

export async function cancelOrder(orderId: string): Promise<{ error?: string }> {
  if (!isId(orderId)) return { error: "주문을 찾지 못했어요." };
  const { supabase } = await requireUser("/orders");
  const { data, error } = await supabase.rpc("cancel_order", { target_order: orderId });
  if (error) return { error: "취소하지 못했어요. 잠시 후 다시 시도해 주세요." };
  revalidatePath("/orders");
  revalidatePath("/admin", "layout");
  return data ? {} : { error: "이미 확인된 주문이라 여기서 취소할 수 없어요." };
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
    return { error: "저장하지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  if (!data.length) return { error: "그사이 주문 상태가 바뀌었어요. 새로고침한 다음 다시 저장해 주세요." };
  revalidatePath("/admin", "layout");
  revalidatePath("/orders");
  return { saved: true };
}
