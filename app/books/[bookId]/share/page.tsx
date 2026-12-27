import { displayFont } from "@/components/display-font";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { FrontCover, SHELF_COLUMNS } from "@/features/books/book-shelf";
import { GiftLink, SendAgain } from "@/features/sharing/maker-tools";
import { requireUser } from "@/lib/auth/user";
import { formatShortDay } from "@/lib/friends";

export const metadata: Metadata = { title: "책 공유", robots: { index: false } };
type Params = Promise<{ bookId: string }>;
const part = "flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-6";

async function Share({ params }: { params: Params }) {
  const { bookId } = await params;
  const hidden = <Notice title="이 책을 볼 수 없어요." action={<ToLibrary />}>지워졌거나 나에게 공개되지 않은 책이에요.</Notice>;
  if (!z.uuid().safeParse(bookId).success) return hidden;
  const { supabase } = await requireUser(`/books/${bookId}/share`);
  const [{ data: book, error }, { data: sharing, error: unread }] = await Promise.all([
    supabase.from("book_shelf").select(SHELF_COLUMNS).eq("id", bookId).maybeSingle(),
    supabase.rpc("book_sharing", { target_book: bookId }),
  ]);
  if (!book && !error) return hidden;
  if (!book || !sharing) {
    console.error("share", (error ?? unread)?.code, (error ?? unread)?.message);
    return <Notice title="지금은 공유할 수 없어요." action={<ToLibrary />}>책은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  return (
    <>
      <Link href={`/books/${bookId}/edit`} className="mb-4 inline-flex min-h-11 items-center text-sm">← 책으로 돌아가기</Link>
      <div className="grid gap-8 md:grid-cols-[220px_minmax(0,560px)] md:gap-16">
        <div className="flex items-center gap-5 md:block">
          <FrontCover cover={book.cover} className="w-24 shrink-0 md:w-full" />
          <div className="min-w-0 md:mt-5">
            <p className="font-bold [overflow-wrap:anywhere]">{book.title}</p>
            {sharing.shared_id && <Link href={`/read/${sharing.shared_id}`} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">선물 받은 사람이 보는 화면</Link>}
          </div>
        </div>
        <div>
          <h1 className={`${displayFont.className} mb-6 break-keep text-[28px] leading-snug`}>누구에게 보여줄까요?</h1>
          <div className="divide-y border-t">
            {sharing.outdated && (
              <section aria-label="바뀐 내용" className="flex flex-wrap items-center justify-between gap-4 py-4">
                <p className="break-keep font-bold">선물한 뒤에 고친 내용이 있어요.</p>
                <SendAgain bookId={bookId} />
              </section>
            )}
            <GiftLink bookId={bookId} title={book.title} until={sharing.gift_until && formatShortDay(sharing.gift_until)} readers={sharing.readers} given={sharing.has_gift} />
            <section aria-labelledby="friends" className={part}>
              <div className="min-w-0 flex-1 basis-60">
                <h2 id="friends" className="text-lg font-bold">앨범 친구들</h2>
                <p className="mt-1 break-keep text-sm leading-relaxed text-muted-foreground">
                  {sharing.friends ? `친구 ${sharing.friends}명은 책장에서 바로 볼 수 있어요. ‘나만 보기’ 기록은 빠져요.` : "앨범에 초대하면 이 책을 바로 함께 볼 수 있어요."}
                </p>
              </div>
              <Button asChild variant="outline" size="lg"><Link href={`/albums/${book.album_id}/friends`}>{sharing.friends ? "친구 보기" : "친구 초대하기"}</Link></Button>
            </section>
            <section aria-labelledby="print" className={part}>
              <div>
                <h2 id="print" className="text-lg font-bold">종이책으로 받기</h2>
                <p className="mt-1 break-keep text-sm text-muted-foreground">A5 · {book.page_count}쪽</p>
              </div>
              <Button asChild variant="outline" size="lg"><Link href={`/books/${bookId}/order`}>주문하기</Link></Button>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

export default function SharePage({ params }: { params: Params }) {
  return <AppShell path="/library"><Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">책을 가져오는 중이에요…</p>}><Share params={params} /></Suspense></AppShell>;
}
