import { displayFont } from "@/components/display-font";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { CancelOrder } from "@/features/orders/cancel-order";
import { requireUser } from "@/lib/auth/user";
import { formatShortDay } from "@/lib/friends";
import { ORDER_STATUS, won } from "@/lib/orders";

export const metadata: Metadata = { title: "내 주문" };
type Search = Promise<{ new?: string }>;

async function Orders({ search }: { search: Search }) {
  const { new: added } = await search;
  const { supabase, userId } = await requireUser("/orders");
  const { data, error } = await supabase
    .from("print_orders")
    .select("id,book_title,page_count,quantity,recipient,address,address_detail,status,price_won,tracking,message,created_at")
    .eq("orderer_id", userId) // an admin would otherwise see everyone's here
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error("orders", error.code, error.message);
    return <Notice title="주문을 불러오지 못했어요." action={<ToLibrary />}>잠시 후 다시 시도해 주세요.</Notice>;
  }
  if (!data.length) return <Notice title="아직 주문한 책이 없어요." action={<ToLibrary />}>책을 열어 ‘미리보기’를 누르면 종이책을 신청할 수 있어요.</Notice>;
  return (
    <>
      {data.some(({ id }) => id === added) && <p role="status" className="mt-6 break-keep rounded-[10px] bg-secondary px-5 py-4 font-bold text-primary">주문을 신청했어요. 확인하면 여기에 금액과 입금 방법이 보여요.</p>}
      <ul className="mt-6 divide-y border-y">
        {data.map((order) => (
          <li key={order.id} className="grid gap-4 py-6 md:grid-cols-[1fr_1.2fr_auto] md:gap-8">
            <div className="min-w-0">
              <h2 className="font-bold [overflow-wrap:anywhere]">{order.book_title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{formatShortDay(order.created_at)} 신청 · {order.page_count}쪽 · {order.quantity}권</p>
              <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">{order.recipient} · {order.address} {order.address_detail}</p>
            </div>
            <div className="min-w-0 break-keep leading-relaxed">
              <p className="font-bold text-primary">{ORDER_STATUS[order.status].told}</p>
              {order.price_won !== null && <p className="mt-1">금액 <b>{won(order.price_won)}</b></p>}
              {order.message && <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{order.message}</p>}
              {order.tracking && <p className="mt-1 [overflow-wrap:anywhere]">배송: {order.tracking}</p>}
            </div>
            <div>{order.status === "requested" && <CancelOrder id={order.id} title={order.book_title} />}</div>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function OrdersPage({ searchParams }: { searchParams: Search }) {
  return (
    <AppShell path="/orders">
      <Link href="/library" className="mb-4 inline-flex min-h-11 items-center text-sm">← 내 책장</Link>
      <h1 className={`${displayFont.className} text-[28px] lg:text-4xl`}>내 주문</h1>
      <Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">주문을 불러오는 중이에요…</p>}><Orders search={searchParams} /></Suspense>
    </AppShell>
  );
}
