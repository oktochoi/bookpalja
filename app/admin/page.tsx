import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppShell, Notice } from "@/components/app-shell";
import { ListLoading } from "@/components/loading";
import { NotForYou, requireAdmin } from "@/features/orders/admin-only";
import { formatShortDay } from "@/lib/friends";
import { ORDER_STATUS, STATUSES, isStatus, readOrder, won } from "@/lib/orders";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "주문 관리", robots: { index: false } };
const PAGE = 50;
/** Paid orders somebody wants to cancel; not a status of its own. */
const ASKED = "cancel";
type Search = Promise<{ status?: string; show?: string }>;

async function Orders({ search }: { search: Search }) {
  const { status, show } = await search;
  const supabase = await requireAdmin("/admin");
  if (!supabase) return <NotForYou />;
  const only = isStatus(status) ? status : null;
  const asked = status === ASKED;
  const count = Math.min(Math.max(Math.trunc(Number(show)) || PAGE, PAGE), 900);
  const list = supabase.from("print_orders").select("*");
  const wanted = asked ? list.not("cancel_asked_at", "is", null).in("status", ["requested", "confirmed"]) : only ? list.eq("status", only) : list;
  const [orders, asking, ...totals] = await Promise.all([
    wanted.order("created_at", { ascending: false }).limit(count + 1),
    supabase.from("print_orders").select("id", { count: "exact", head: true }).not("cancel_asked_at", "is", null).in("status", ["requested", "confirmed"]),
    ...STATUSES.map((value) => supabase.from("print_orders").select("id", { count: "exact", head: true }).eq("status", value)),
  ]);
  const error = orders.error ?? totals.find((total) => total.error)?.error;
  if (error || !orders.data) {
    console.error("admin orders", error?.code, error?.message);
    return <Notice title="주문을 불러오지 못했어요.">잠시 후 새로고침해 주세요.</Notice>;
  }
  const numbers = totals.map((total) => total.count ?? 0);
  const tabs: { value: string | null; label: string; number: number }[] = [{ value: null, label: "전체", number: numbers.reduce((a, b) => a + b, 0) }, ...(asking.count || asked ? [{ value: ASKED, label: "취소 요청", number: asking.count ?? 0 }] : []), ...STATUSES.map((value, i) => ({ value, label: ORDER_STATUS[value].label, number: numbers[i] }))];
  const here = asked ? ASKED : only;
  const shown = orders.data.slice(0, count).map(readOrder);
  return (
    <>
      <nav aria-label="상태별로 보기" className="-mx-5 mt-6 flex gap-1 overflow-x-auto px-5 pb-1">
        {tabs.map(({ value, label, number }) => (
          <Link key={label} href={value ? `/admin?status=${value}` : "/admin"} aria-current={here === value ? "page" : undefined} className={cn("inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-4", here === value ? "bg-secondary font-bold text-primary" : "hover:bg-muted")}>
            {label}<span className="tabular-nums">{number}</span>
          </Link>
        ))}
      </nav>
      {shown.length ? (
        <ul className="mt-4 divide-y border-y">
          {shown.map((order) => (
            <li key={order.id}>
              <Link href={`/admin/orders/${order.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1 px-2 py-4 hover:bg-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary md:grid-cols-[6rem_minmax(0,1.4fr)_minmax(0,1fr)_7rem_6rem] md:items-center">
                <span className={cn("font-bold max-md:text-sm", order.status === "requested" && "text-primary")}>{order.cancel_asked_at && ["requested", "confirmed"].includes(order.status) ? <span className="text-destructive">취소 요청</span> : ORDER_STATUS[order.status].label}</span>
                <span className="min-w-0 max-md:col-span-2 max-md:row-start-2"><span className="block truncate font-bold">{order.book_title}</span><span className="text-sm text-muted-foreground">{order.page_count}쪽 · {order.quantity}권</span></span>
                <span className="truncate max-md:row-start-3 max-md:text-sm">{order.orderer_name}{order.recipient !== order.orderer_name && ` → ${order.recipient}`}</span>
                <span className="text-right tabular-nums max-md:row-start-3 max-md:text-sm">{order.price_won === null ? "금액 미정" : won(order.price_won)}</span>
                <span className="text-right text-sm text-muted-foreground max-md:col-start-2 max-md:row-start-1">{formatShortDay(order.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <Notice title={here ? "이 상태의 주문이 없어요." : "아직 들어온 주문이 없어요."} />}
      {orders.data.length > count && <p className="mt-8 text-center"><Link className="inline-flex min-h-11 items-center underline underline-offset-4" replace scroll={false} href={`/admin?${new URLSearchParams({ ...(here && { status: here }), show: String(count + PAGE) })}`}>더 보기</Link></p>}
    </>
  );
}

export default function AdminPage({ searchParams }: { searchParams: Search }) {
  return (
    <AppShell path="/admin" footer={false}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-bold lg:text-4xl">주문 관리</h1>
        <Link href="/admin/settings" className="inline-flex min-h-11 items-center underline underline-offset-4">판매 설정</Link>
      </div>
      <Suspense fallback={<ListLoading />}><Orders search={searchParams} /></Suspense>
    </AppShell>
  );
}
