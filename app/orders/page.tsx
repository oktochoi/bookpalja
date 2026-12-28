import { displayFont } from "@/components/display-font";
import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { ListLoading } from "@/components/loading";
import { requireUser } from "@/lib/auth/user";
import { formatShortDay } from "@/lib/friends";
import { readOrder, toldOf, won } from "@/lib/orders";

export const metadata: Metadata = { title: "내 주문" };

async function Orders() {
  const { supabase, userId } = await requireUser("/orders");
  const { data, error } = await supabase
    .from("print_orders")
    .select("*")
    .eq("orderer_id", userId) // an admin would otherwise see everyone's here
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error("orders", error.code, error.message);
    return <Notice title="주문을 불러오지 못했어요." action={<ToLibrary />}>잠시 후 다시 시도해 주세요.</Notice>;
  }
  if (!data.length) return <Notice title="아직 주문한 책이 없어요." action={<ToLibrary />}>내가 만든 책의 ‘⋯’ 메뉴나 편집 화면에서 주문할 수 있어요. 다른 멤버가 만든 책은 그 멤버가 주문해요.</Notice>;
  return (
    <ul className="mt-6 divide-y border-y">
      {data.map(readOrder).map((order) => (
        <li key={order.id}>
          <Link href={`/orders/${order.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-2 py-5 hover:bg-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
            <span className="min-w-0">
              <span className="block font-bold [overflow-wrap:anywhere]">{order.book_title}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{formatShortDay(order.created_at)} · {order.page_count}쪽 · {order.quantity}권</span>
            </span>
            <span className="break-keep font-bold text-primary max-md:col-start-1">{toldOf(order)}</span>
            <span className="tabular-nums max-md:col-start-1">{order.price_won !== null && won(order.price_won)}</span>
            <ChevronRight aria-hidden className="size-5 text-muted-foreground max-md:col-start-2 max-md:row-span-3 max-md:row-start-1" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function OrdersPage() {
  return (
    <AppShell path="/orders">
      <Link href="/library" className="mb-4 inline-flex min-h-11 items-center text-sm">← 내 책장</Link>
      <h1 className={`${displayFont.className} text-[28px] lg:text-4xl`}>내 주문</h1>
      <Suspense fallback={<ListLoading />}><Orders /></Suspense>
    </AppShell>
  );
}
