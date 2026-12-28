import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { AppShell, Notice } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { ListLoading } from "@/components/loading";
import { NotForYou, requireAdmin } from "@/features/orders/admin-only";
import { HandleOrder } from "@/features/orders/handle-order";
import { CheckPayment } from "@/features/orders/check-payment";
import { ConfirmDeposit, RefundOrder } from "@/features/orders/order-buttons";
import { Amounts } from "@/features/orders/amounts";
import { formatMoment, formatShortDay } from "@/lib/friends";
import { ORDER_STATUS, STATUSES, depositName, isStatus, owes, phoneText, readOrder, won } from "@/lib/orders";
import type { Database, OrderStatus } from "@/lib/supabase/database.types";

export const metadata: Metadata = { title: "주문 보기", robots: { index: false } };
type Params = Promise<{ orderId: string }>;

type Event = Database["public"]["Tables"]["print_order_events"]["Row"];
function eventText({ what, detail }: Event) {
  if (what === "status") return isStatus(detail) ? ORDER_STATUS[detail].label : detail;
  if (what === "price") return detail ? `금액 ${won(Number(detail))}` : "금액 지움";
  if (what === "refunded") return `${won(Number(detail))} 환불`;
  return what === "paid" ? (detail === "card" ? "카드 결제" : "입금 확인") : "취소 요청";
}

const Row = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 py-3"><dt className="text-muted-foreground">{name}</dt><dd className="whitespace-pre-line [overflow-wrap:anywhere]">{children}</dd></div>
);

async function Order({ params }: { params: Params }) {
  const { orderId } = await params;
  const missing = <Notice title="주문을 찾을 수 없어요." />;
  const supabase = await requireAdmin(`/admin/orders/${orderId}`);
  if (!supabase) return <NotForYou />;
  if (!z.uuid().safeParse(orderId).success) return missing;
  const { data, error } = await supabase
    .from("print_orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();
  const [{ data: opens }, { data: events }, { data: paid }] = await Promise.all([
    supabase.from("print_file_opens").select("id,opener_name,opened_at").eq("order_id", orderId).order("opened_at", { ascending: false }).limit(20),
    supabase.from("print_order_events").select("*").eq("order_id", orderId).order("id", { ascending: false }).limit(50),
    supabase.from("print_payments").select("status,method,receipt_url").eq("order_id", orderId).in("status", ["confirming", "done", "refunding", "canceled"]).order("created_at", { ascending: false }).limit(1),
  ]);
  if (error) return <Notice title="주문을 불러오지 못했어요.">잠시 후 새로고침해 주세요.</Notice>;
  if (!data) return missing;
  const order = readOrder(data);
  const payment = paid?.[0];
  const waiting = payment?.status === "confirming" || payment?.status === "refunding";
  const canceled = order.status === "canceled";
  const fixed = order.payment_way !== "quote" || !!order.paid_at;
  // The database refuses the rest; see private.guard_order.
  const next: OrderStatus[] = canceled || waiting ? [order.status]
    : order.paid_at ? STATUSES.filter((value) => value !== "unpaid" && value !== "canceled")
    : order.status === "unpaid" ? ["unpaid", "canceled"]
    : STATUSES.filter((value) => value !== "unpaid");
  return (
    <>
      <p className="font-bold text-primary">{ORDER_STATUS[order.status].label}</p>
      <h1 className="mt-1 text-[28px] font-bold leading-tight [overflow-wrap:anywhere]">{order.book_title}</h1>
      <div className="mt-8 grid gap-12 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          {order.cancel_asked_at && !canceled && (
            <section aria-labelledby="asked" className="mb-8 rounded-[10px] border border-destructive p-4">
              <h2 id="asked" className="font-bold text-destructive">취소 요청 · {formatMoment(order.cancel_asked_at)}</h2>
              <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{order.cancel_reason}</p>
            </section>
          )}
          {order.price_won !== null && (
            <section aria-labelledby="payment" className="mb-10 space-y-4">
              <h2 id="payment" className="text-lg font-bold">결제</h2>
              <Amounts unit={order.unit_won} quantity={order.quantity} shipping={order.shipping_won} total={order.price_won} refunded={order.refunded_won} />
              {waiting && <CheckPayment orderId={orderId} refunding={payment.status === "refunding"} />}
              {order.paid_at && <p>{formatMoment(order.paid_at)} {order.payment_way === "card" ? `카드 결제${payment?.method ? ` (${payment.method})` : ""}` : "입금 확인"}</p>}
              {owes(order) && !waiting && <p className="break-keep">아직 결제하지 않았어요.{order.payment_way === "transfer" && ` 보내는 사람 이름: ${depositName(order.order_no)}`}</p>}
              <div className="flex flex-wrap items-start gap-3">
                {owes(order) && !waiting && <ConfirmDeposit id={orderId} amount={won(order.price_won)} />}
                {order.paid_at && !canceled && !waiting && <RefundOrder id={orderId} amount={won(order.price_won - order.refunded_won)} card={order.payment_way === "card"} />}
                {payment?.receipt_url && <a href={payment.receipt_url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">영수증 보기</a>}
              </div>
            </section>
          )}
          <h2 className="text-lg font-bold">주문 내용</h2>
          <dl className="mt-2 divide-y border-y">
            <Row name="주문번호">{order.order_no}</Row>
            <Row name="책">A5 {order.page_count}쪽 (A4 {order.page_count / 4}장), {order.quantity}권</Row>
            <Row name="주문한 사람">{order.orderer_name}</Row>
            <Row name="신청한 날">{formatShortDay(order.created_at)}</Row>
            <Row name="받는 사람">{order.recipient}</Row>
            <Row name="연락처"><a href={`tel:${order.phone}`} className="underline underline-offset-4">{phoneText(order.phone)}</a></Row>
            <Row name="주소">{`(${order.postcode}) ${order.address}\n${order.address_detail}`.trim()}</Row>
            <Row name="남긴 말">{order.request_note || "없음"}</Row>
          </dl>
          {canceled ? <p className="mt-6 break-keep text-sm text-muted-foreground">취소된 주문이라 책 파일을 받을 수 없어요.</p> : (
            <>
              <Button asChild variant="outline" size="lg" className="mt-6"><a href={`/api/orders/${orderId}/file`} download>인쇄용 PDF 받기</a></Button>
              <p className="mt-2 break-keep text-sm text-muted-foreground">신청한 순간의 책이에요. 사방 3mm 도련, 쪽 순서대로. 받으면 이름과 시각이 남아요.</p>
            </>
          )}
          {!!events?.length && (
            <section aria-labelledby="events" className="mt-8">
              <h2 id="events" className="font-bold">처리 기록</h2>
              <ul className="mt-2 text-sm text-muted-foreground">{events.map((event) => <li key={event.id} className="py-1">{eventText(event)} · {event.actor_name ?? "토스페이먼츠"} · {formatMoment(event.created_at)}</li>)}</ul>
            </section>
          )}
          {!!opens?.length && (
            <section aria-labelledby="opens" className="mt-6">
              <h2 id="opens" className="font-bold">파일을 받은 기록</h2>
              <ul className="mt-2 text-sm text-muted-foreground">{opens.map((open) => <li key={open.id} className="py-1">{open.opener_name} · {formatMoment(open.opened_at)}</li>)}</ul>
            </section>
          )}
        </div>
        <section aria-labelledby="handle"><h2 id="handle" className="mb-4 text-lg font-bold">처리</h2><HandleOrder key={`${order.status} ${waiting}`} id={orderId} status={order.status} next={next} priced={!fixed && !waiting && !canceled} price={order.price_won} tracking={order.tracking} message={order.message} /></section>
      </div>
    </>
  );
}

export default function AdminOrderPage({ params }: { params: Params }) {
  return (
    <AppShell path="/admin" footer={false}>
      <Link href="/admin" className="mb-4 inline-flex min-h-11 items-center text-sm">← 주문 관리</Link>
      <Suspense fallback={<ListLoading />}><Order params={params} /></Suspense>
    </AppShell>
  );
}
