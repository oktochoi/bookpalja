import { Check, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppShell, Notice } from "@/components/app-shell";
import { ListLoading } from "@/components/loading";
import { NotForYou, requireAdmin } from "@/features/orders/admin-only";
import { ShopForm } from "@/features/orders/shop-form";
import { paymentProblem, payments } from "@/lib/payments/config";
import { connectionProblem } from "@/lib/payments/ready";
import { readShop, wayToPay } from "@/lib/shop";
import { published } from "@/lib/site";

export const metadata: Metadata = { title: "판매 설정", robots: { index: false } };
const NOW = { card: "카드로 결제받고 있어요.", transfer: "계좌로 입금받고 있어요.", quote: "금액 없이 신청만 받고 있어요." };

async function Settings() {
  const supabase = await requireAdmin("/admin/settings");
  if (!supabase) return <NotForYou />;
  const shop = await readShop(supabase);
  if (!shop) return <Notice title="가격표를 불러오지 못했어요.">결제용 SQL(20261230000000_paid_orders.sql)을 적용했는지 확인해 주세요.</Notice>;
  const online = payments();
  const card = online ? await connectionProblem(supabase, online) : paymentProblem();
  const { contact, policies } = published();
  const checks = [
    { name: "판매 가격", problem: shop.selling ? null : "아직 판매를 켜지 않았어요." },
    { name: online?.test ? "카드 결제 (테스트 키)" : "카드 결제", problem: card ?? (online?.test ? "테스트 결제라 실제로 돈을 받지 않아요. 판매하려면 라이브 키로 바꿔 주세요." : null) },
    { name: "문의처", problem: contact ? null : "공개된 문의 이메일이 없어요." },
    { name: "이용약관, 개인정보 처리방침, 환불 기준", problem: policies ? null : "아직 공개되지 않았어요." },
  ];
  return (
    <>
      <p role="status" className="mt-3 font-bold text-primary">{NOW[wayToPay(shop)]}</p>
      <div className="mt-8 grid gap-12 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="prices"><h2 id="prices" className="mb-4 text-lg font-bold">가격</h2><ShopForm key={shop.updated_at} shop={shop} /></section>
        <section aria-labelledby="ready">
          <h2 id="ready" className="text-lg font-bold">판매 준비</h2>
          <ul className="mt-4 divide-y border-y">
            {checks.map(({ name, problem }) => (
              <li key={name} className="flex gap-3 py-4">
                {problem ? <X aria-label="안 됨" className="mt-0.5 size-5 shrink-0 text-destructive" /> : <Check aria-label="됨" className="mt-0.5 size-5 shrink-0 text-primary" />}
                <div className="min-w-0 break-keep"><p className="font-bold">{name}</p>{problem && <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">{problem}</p>}</div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

export default function SettingsPage() {
  return (
    <AppShell path="/admin" footer={false}>
      <Link href="/admin" className="mb-4 inline-flex min-h-11 items-center text-sm">← 주문 관리</Link>
      <h1 className="text-[28px] font-bold lg:text-4xl">판매 설정</h1>
      <Suspense fallback={<ListLoading />}><Settings /></Suspense>
    </AppShell>
  );
}
