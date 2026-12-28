import { displayFont } from "@/components/display-font";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { FormLoading } from "@/components/loading";
import { FrontCover, SHELF_COLUMNS } from "@/features/books/book-shelf";
import { OrderForm } from "@/features/orders/order-form";
import { requireUser } from "@/lib/auth/user";
import { readShop, wayToPay } from "@/lib/shop";

export const metadata: Metadata = { title: "인쇄 주문", robots: { index: false } };
type Params = Promise<{ bookId: string }>;

async function Order({ params }: { params: Params }) {
  const { bookId } = await params;
  const hidden = <Notice title="이 책을 볼 수 없어요." action={<ToLibrary />}>지워졌거나 나에게 공개되지 않은 책이에요.</Notice>;
  if (!z.uuid().safeParse(bookId).success) return hidden;
  const { supabase } = await requireUser(`/books/${bookId}/order`);
  const { data: book, error } = await supabase.from("book_shelf").select(SHELF_COLUMNS).eq("id", bookId).maybeSingle();
  if (error) return <Notice title="책을 불러오지 못했어요." action={<ToLibrary />}>잠시 후 다시 시도해 주세요.</Notice>;
  if (!book) return hidden;
  const shop = await readShop(supabase);
  const way = wayToPay(shop);
  return (
    <>
      <Link href={`/books/${bookId}/edit`} className="mb-4 inline-flex min-h-11 items-center text-sm">← 책으로 돌아가기</Link>
      <div className="grid gap-10 md:grid-cols-[240px_minmax(0,520px)] md:gap-16">
        <div className="flex items-center gap-5 md:block">
          <FrontCover cover={book.cover} className="w-28 shrink-0 md:w-full" />
          <div className="min-w-0 md:mt-5">
            <p className="font-bold [overflow-wrap:anywhere]">{book.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">A5 · {book.page_count}쪽 · 중철 제본</p>
          </div>
        </div>
        <div>
          <h1 className={`${displayFont.className} break-keep text-[28px] leading-snug`}>종이책으로 받아 볼까요?</h1>
          <p className="mb-8 mt-3 break-keep leading-relaxed text-muted-foreground">{way === "quote"
            ? "지금은 신청만 받아요. 금액과 입금 방법은 확인한 다음 ‘내 주문’에서 알려 드리고, 그전에는 언제든 취소할 수 있어요. 신청한 뒤에 고친 내용은 들어가지 않아요."
            : `주문한 다음 ${way === "card" ? "카드로 결제해요" : "계좌로 입금해요"}. 주문한 뒤에 고친 내용은 들어가지 않아요.`}</p>
          <OrderForm bookId={bookId} way={way} prices={way === "quote" ? null : shop} pages={book.page_count} />
        </div>
      </div>
    </>
  );
}

export default function OrderPage({ params }: { params: Params }) {
  return <AppShell path="/library"><Suspense fallback={<FormLoading heading />}><Order params={params} /></Suspense></AppShell>;
}
