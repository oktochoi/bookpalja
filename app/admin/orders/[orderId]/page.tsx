import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { AppShell, Notice } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { NotForYou, requireAdmin } from "@/features/orders/admin-only";
import { HandleOrder } from "@/features/orders/handle-order";
import { formatMoment, formatShortDay } from "@/lib/friends";
import { ORDER_STATUS, phoneText } from "@/lib/orders";

export const metadata: Metadata = { title: "주문 보기", robots: { index: false } };
type Params = Promise<{ orderId: string }>;

const Row = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 py-3"><dt className="text-muted-foreground">{name}</dt><dd className="whitespace-pre-line [overflow-wrap:anywhere]">{children}</dd></div>
);

async function Order({ params }: { params: Params }) {
  const { orderId } = await params;
  const missing = <Notice title="주문을 찾을 수 없어요." />;
  const supabase = await requireAdmin(`/admin/orders/${orderId}`);
  if (!supabase) return <NotForYou />;
  if (!z.uuid().safeParse(orderId).success) return missing;
  const { data: order, error } = await supabase
    .from("print_orders")
    .select("orderer_name,book_title,page_count,quantity,recipient,phone,postcode,address,address_detail,request_note,status,price_won,tracking,message,created_at")
    .eq("id", orderId)
    .maybeSingle();
  const { data: opens } = await supabase.from("print_file_opens").select("id,opener_name,opened_at").eq("order_id", orderId).order("opened_at", { ascending: false }).limit(20);
  if (error) return <Notice title="주문을 불러오지 못했어요.">잠시 후 새로고침해 주세요.</Notice>;
  if (!order) return missing;
  return (
    <>
      <p className="font-bold text-primary">{ORDER_STATUS[order.status].label}</p>
      <h1 className="mt-1 text-[28px] font-bold leading-tight [overflow-wrap:anywhere]">{order.book_title}</h1>
      <div className="mt-8 grid gap-12 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <h2 className="text-lg font-bold">주문 내용</h2>
          <dl className="mt-2 divide-y border-y">
            <Row name="책">A5 {order.page_count}쪽 (A4 {order.page_count / 4}장), {order.quantity}권</Row>
            <Row name="주문한 사람">{order.orderer_name}</Row>
            <Row name="신청한 날">{formatShortDay(order.created_at)}</Row>
            <Row name="받는 사람">{order.recipient}</Row>
            <Row name="연락처"><a href={`tel:${order.phone}`} className="underline underline-offset-4">{phoneText(order.phone)}</a></Row>
            <Row name="주소">{`(${order.postcode}) ${order.address}\n${order.address_detail}`.trim()}</Row>
            <Row name="남긴 말">{order.request_note || "없음"}</Row>
          </dl>
          {order.status === "canceled" ? <p className="mt-6 break-keep text-sm text-muted-foreground">취소된 주문이라 책 파일을 받을 수 없어요.</p> : (
            <>
              <Button asChild variant="outline" size="lg" className="mt-6"><a href={`/api/orders/${orderId}/file`} download>인쇄용 PDF 받기</a></Button>
              <p className="mt-2 break-keep text-sm text-muted-foreground">신청한 순간의 책이에요. 사방에 3mm 여유(도련)가 있고 쪽 순서대로 들어 있어요. 받으면 이름과 시각이 아래에 남아요.</p>
            </>
          )}
          {!!opens?.length && (
            <section aria-labelledby="opens" className="mt-6">
              <h2 id="opens" className="font-bold">파일을 받은 기록</h2>
              <ul className="mt-2 text-sm text-muted-foreground">{opens.map((open) => <li key={open.id} className="py-1">{open.opener_name} · {formatMoment(open.opened_at)}</li>)}</ul>
            </section>
          )}
        </div>
        <section aria-labelledby="handle"><h2 id="handle" className="mb-4 text-lg font-bold">처리</h2><HandleOrder id={orderId} status={order.status} price={order.price_won} tracking={order.tracking} message={order.message} /></section>
      </div>
    </>
  );
}

export default function AdminOrderPage({ params }: { params: Params }) {
  return (
    <AppShell path="/admin" footer={false}>
      <Link href="/admin" className="mb-4 inline-flex min-h-11 items-center text-sm">← 주문 관리</Link>
      <Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">주문을 불러오는 중이에요…</p>}><Order params={params} /></Suspense>
    </AppShell>
  );
}
