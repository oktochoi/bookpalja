import { displayFont } from "@/components/display-font";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { ToLibrary } from "@/components/album-hidden";
import { BookHidden, MakerOnly } from "@/components/book-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { FormLoading } from "@/components/loading";
import { FrontCover } from "@/features/books/book-shelf";
import { NewsAboutPeople } from "@/features/friends/news-about-people";
import { BookCheck, type Refused } from "@/features/orders/book-check";
import { LookInside } from "@/features/orders/look-inside";
import { OrderForm } from "@/features/orders/order-form";
import { requireUser } from "@/lib/auth/user";
import { type BookMemory, bookMemories } from "@/lib/books";
import { won } from "@/lib/orders";
import { priceOf } from "@/lib/prices";
import { pageName, readBook } from "@/lib/print/book";
import { type PrintProblems, printProblems } from "@/lib/print/check";
import { readShop, wayToPay } from "@/lib/shop";
import type { Database } from "@/lib/supabase/database.types";

export const metadata: Metadata = { title: "인쇄 주문", robots: { index: false } };
type Params = Promise<{ bookId: string }>;

/** Whose memories may not be printed, and what they answered so far. */
async function whoRefuses(supabase: SupabaseClient<Database>, bookId: string, albumId: string, memories: BookMemory[], problems: PrintProblems) {
  const parts = problems.stops.filter((part) => part.code === "no-print-consent");
  if (!parts.length) return { refused: [], canAsk: false };
  const [asks, members] = await Promise.all([
    supabase.from("print_asks").select("memory_id,declined").eq("book_id", bookId),
    supabase.from("album_members").select("user_id").eq("album_id", albumId).eq("status", "approved"),
  ]);
  const refused = new Map<string, Refused>();
  const counted = new Set<string>();
  for (const part of parts) {
    const memory = memories.find((one) => (part.assetId ? one.photos.some((photo) => photo.id === part.assetId) : one.id === part.memoryId));
    if (!memory) continue;
    const ask = asks.data?.find((one) => one.memory_id === memory.id);
    const person = refused.get(memory.author_id) ?? { name: memory.author_name ?? "알 수 없음", parts: [], memories: 0, answer: ask ? "waiting" : null, here: !!members.data?.some((member) => member.user_id === memory.author_id) };
    person.parts.push(part);
    if (!counted.has(memory.id)) person.memories++;
    counted.add(memory.id);
    // One no is told; one part that was not asked about can still be asked.
    if (ask?.declined) person.answer = "declined";
    else if (!ask && person.answer === "waiting") person.answer = null;
    refused.set(memory.author_id, person);
  }
  return { refused: [...refused.values()], canAsk: !asks.error };
}

async function Order({ params }: { params: Params }) {
  const { bookId } = await params;
  if (!z.uuid().safeParse(bookId).success) return <BookHidden />;
  const { supabase, userId } = await requireUser(`/books/${bookId}/order`);
  const { data: book, error } = await supabase.from("books").select("album_id,title,document,revision").eq("id", bookId).maybeSingle();
  if (!book && !error) return <MakerOnly supabase={supabase} bookId={bookId} what="주문은" />;
  const document = readBook(book?.document);
  const [memories, shop] = await Promise.all([book && bookMemories(supabase, book.album_id), readShop(supabase)]);
  if (!book || !document || !memories) {
    if (error) console.error("order", error.code, error.message);
    return <Notice title="책을 불러오지 못했어요." action={<ToLibrary />}>잠시 후 다시 시도해 주세요.</Notice>;
  }
  const way = wayToPay(shop);
  const { pageCount } = document;
  const problems = printProblems(document, memories);
  const { refused, canAsk } = await whoRefuses(supabase, bookId, book.album_id, memories, problems);
  const pageNames = Object.fromEntries(Array.from({ length: pageCount }, (_, i) => [i + 1, pageName(i + 1, pageCount)]));
  return (
    <>
      <NewsAboutPeople userId={userId} waiting={refused.some((person) => person.answer === "waiting")} />
      <Link href={`/books/${bookId}/edit`} className="mb-4 inline-flex min-h-11 items-center text-sm">← 책으로 돌아가기</Link>
      <div className="grid gap-10 md:grid-cols-[240px_minmax(0,520px)] md:gap-16">
        <div className="flex items-center gap-5 md:block">
          <FrontCover cover={document.spreads[0].elements} className="w-28 shrink-0 md:w-full" />
          <div className="min-w-0 md:mt-5">
            <p className="font-bold [overflow-wrap:anywhere]">{book.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">A5 · {pageCount}쪽 · 중철 제본</p>
            {way !== "quote" && shop && <p className="mt-1 text-sm font-bold">한 권 {won(priceOf(shop, pageCount, 1).unit)}</p>}
            <LookInside book={document} className="mt-3 bg-card md:mt-4 md:w-full" />
          </div>
        </div>
        <div>
          <h1 className={`${displayFont.className} break-keep text-[28px] leading-snug`}>종이책으로 받아 볼까요?</h1>
          <p className="mb-8 mt-3 break-keep leading-relaxed text-muted-foreground">{way === "quote"
            ? "지금은 신청만 받아요. 금액과 입금 방법은 확인한 다음 ‘내 주문’에서 알려 드리고, 그전에는 언제든 취소할 수 있어요."
            : `주문한 다음 ${way === "card" ? "카드로 결제해요" : "계좌로 입금해요"}.`}</p>
          <BookCheck bookId={bookId} revision={book.revision} pageNames={pageNames} problems={problems} refused={refused} canAsk={canAsk}>
            <OrderForm bookId={bookId} way={way} prices={way === "quote" ? null : shop} pages={pageCount} revision={book.revision} />
          </BookCheck>
        </div>
      </div>
    </>
  );
}

export default function OrderPage({ params }: { params: Params }) {
  return <AppShell path="/library"><Suspense fallback={<FormLoading heading />}><Order params={params} /></Suspense></AppShell>;
}
