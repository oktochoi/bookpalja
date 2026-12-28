import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AppShell, Notice } from "@/components/app-shell";
import { ListLoading } from "@/components/loading";
import { Amounts } from "@/features/orders/amounts";
import { AskToCancel } from "@/features/orders/ask-to-cancel";
import { CheckPayment } from "@/features/orders/check-payment";
import { CancelOrder } from "@/features/orders/order-buttons";
import { PayButton } from "@/features/orders/pay-button";
import { requireUser } from "@/lib/auth/user";
import { formatShortDay } from "@/lib/friends";
import { depositName, owes, phoneText, readOrder, toldOf, won } from "@/lib/orders";
import { payments } from "@/lib/payments/config";
import { readShop } from "@/lib/shop";

export const metadata: Metadata = { title: "주문 보기", robots: { index: false } };
type Params = Promise<{ orderId: string }>;
type Search = Promise<{ new?: string; result?: string; code?: string }>;

/** In our words: what the address says could be written by anyone. */
function problem(result?: string, code?: string) {
  if (code === "PAY_PROCESS_CANCELED" || code === "USER_CANCEL") return "결제를 취소했어요.";
  if (code?.startsWith("REJECT_")) return "카드사에서 결제를 거절했어요. 다른 카드로 결제해 주세요.";
  return result === "failed" || code ? "결제하지 못했어요. 돈은 빠져나가지 않았어요. 다시 시도해 주세요." : null;
}

async function Order({ params, search }: { params: Params; search: Search }) {
  const [{ orderId }, { new: added, result, code }] = await Promise.all([params, search]);
  const missing = <Notice title="주문을 찾을 수 없어요." />;
  if (!z.uuid().safeParse(orderId).success) return missing;
  const { supabase, userId } = await requireUser(`/orders/${orderId}`);
  const { data, error } = await supabase.from("print_orders").select("*").eq("id", orderId).eq("orderer_id", userId).maybeSingle();
  if (error) return <Notice title="주문을 불러오지 못했어요.">잠시 후 새로고침해 주세요.</Notice>;
  if (!data) return missing;
  const order = readOrder(data);
  const [{ data: paid }, shop] = await Promise.all([
    supabase.from("print_payments").select("status,receipt_url").eq("order_id", orderId).in("status", ["confirming", "done", "refunding", "canceled"]).order("created_at", { ascending: false }).limit(1),
    order.payment_way === "transfer" && owes(order) ? readShop(supabase) : null,
  ]);
  const payment = paid?.[0];
  const waiting = payment?.status === "confirming" || payment?.status === "refunding";
  const online = payments();
  const card = order.payment_way === "card";
  const early = order.status === "unpaid" || order.status === "requested";
  const failed = owes(order) && !waiting ? problem(result, code) : null;
  return (
    <>
      <p role="status" className="break-keep font-bold text-primary">{toldOf(order)}</p>
      <h1 className="mt-1 text-[28px] font-bold leading-tight [overflow-wrap:anywhere]">{order.book_title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">주문번호 {order.order_no} · {formatShortDay(order.created_at)}</p>
      {added && order.status === "requested" && !order.paid_at && <p className="mt-3 break-keep leading-relaxed">주문을 신청했어요. 금액과 입금 방법은 여기에서 알려 드릴게요.</p>}
      <div className="mt-8 grid gap-10 lg:grid-cols-[380px_minmax(0,1fr)] lg:gap-16">
        {order.price_won !== null && (
          <section aria-labelledby="payment" className="space-y-5 lg:order-2 lg:max-w-md">
            <h2 id="payment" className="text-lg font-bold">결제</h2>
            <Amounts unit={order.unit_won} quantity={order.quantity} shipping={order.shipping_won} total={order.price_won} refunded={order.refunded_won} />
            {failed && <p role="alert" className="break-keep font-bold text-destructive">{failed}</p>}
            {waiting && <CheckPayment orderId={orderId} refunding={payment.status === "refunding"} />}
            {owes(order) && !waiting && shop?.bank_account.trim() && (
              <div className="rounded-[10px] bg-secondary p-4 leading-relaxed">
                <p className="font-bold [overflow-wrap:anywhere]">{shop.bank_account}</p>
                <p className="mt-1 break-keep">보내는 사람 이름을 <b className="tabular-nums">{depositName(order.order_no)}</b>로 적어 주세요. 입금을 확인하면 제작을 시작해요.</p>
              </div>
            )}
            {owes(order) && !waiting && online && (
              <>
                <PayButton clientKey={online.clientKey} orderId={orderId} quantity={order.quantity} amount={order.price_won} />
                {online.test && <p className="break-keep text-sm text-muted-foreground">테스트 결제예요. 실제로 돈이 빠져나가지 않아요.</p>}
              </>
            )}
            {owes(order) && !waiting && card && !online && <p className="break-keep">지금은 카드로 결제할 수 없어요. 잠시 후 다시 열어 주세요.</p>}
            {order.paid_at && <p>{formatShortDay(order.paid_at)} {card ? "카드로 결제" : "입금 확인"}</p>}
            {payment?.receipt_url && <a href={payment.receipt_url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">영수증 보기</a>}
          </section>
        )}
        <section aria-labelledby="delivery">
          <h2 id="delivery" className="text-lg font-bold">주문 내용</h2>
          <dl className="mt-3 space-y-4 border-t pt-4 leading-relaxed">
            <div><dt className="text-sm text-muted-foreground">책</dt><dd>A5 {order.page_count}쪽, {order.quantity}권</dd></div>
            <div><dt className="text-sm text-muted-foreground">받는 곳</dt><dd className="[overflow-wrap:anywhere]">{order.recipient} · {phoneText(order.phone)}<br />({order.postcode}) {order.address} {order.address_detail}</dd></div>
            {order.tracking && <div><dt className="text-sm text-muted-foreground">배송</dt><dd className="[overflow-wrap:anywhere]">{order.tracking}</dd></div>}
            {order.message && <div><dt className="text-sm text-muted-foreground">안내</dt><dd className="whitespace-pre-line [overflow-wrap:anywhere]">{order.message}</dd></div>}
          </dl>
          <div className="mt-6">
            {waiting || order.cancel_asked_at ? null
              : early && !order.paid_at ? <CancelOrder id={orderId} refund={null} />
              : order.status === "requested" && card ? <CancelOrder id={orderId} refund={won(order.price_won! - order.refunded_won)} />
              : order.paid_at && (order.status === "requested" || order.status === "confirmed") ? <AskToCancel orderId={orderId} transfer={!card} />
              : null}
            {order.cancel_asked_at && (order.status === "requested" || order.status === "confirmed") && <p className="break-keep">취소 요청을 받았어요. 확인한 다음 환불해 드릴게요.</p>}
          </div>
        </section>
      </div>
    </>
  );
}

export default function OrderPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <AppShell path="/orders">
      <Link href="/orders" className="mb-4 inline-flex min-h-11 items-center text-sm">← 내 주문</Link>
      <Suspense fallback={<ListLoading />}><Order params={params} search={searchParams} /></Suspense>
    </AppShell>
  );
}
