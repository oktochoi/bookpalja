import { displayFont } from "@/components/display-font";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { ToLibrary } from "@/components/album-hidden";
import { BookHidden, MakerOnly } from "@/components/book-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { PrivatePhoto } from "@/components/private-photo";
import { Button } from "@/components/ui/button";
import { FormLoading } from "@/components/loading";
import { FrontCover, SHELF_COLUMNS } from "@/features/books/book-shelf";
import { GiftLink, SendAgain } from "@/features/sharing/maker-tools";
import { albumThumb } from "@/features/editor/element-view";
import { requireUser } from "@/lib/auth/user";
import { formatShortDay } from "@/lib/friends";
import { readBook } from "@/lib/print/book";
import { emptyFrames } from "@/lib/print/check";

export const metadata: Metadata = { title: "책 공유", robots: { index: false } };
type Params = Promise<{ bookId: string }>;
const part = "flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-6";

async function Share({ params }: { params: Params }) {
  const { bookId } = await params;
  if (!z.uuid().safeParse(bookId).success) return <BookHidden />;
  const { supabase } = await requireUser(`/books/${bookId}/share`);
  const [{ data: book, error }, { data: sharing, error: unread }, { data: whole }] = await Promise.all([
    supabase.from("book_shelf").select(SHELF_COLUMNS).eq("id", bookId).maybeSingle(),
    supabase.rpc("book_sharing", { target_book: bookId }),
    supabase.from("books").select("document").eq("id", bookId).maybeSingle(),
  ]);
  if (!book && !error) return <MakerOnly supabase={supabase} bookId={bookId} what="공유는" />;
  if (!book || !sharing) {
    console.error("share", (error ?? unread)?.code, (error ?? unread)?.message);
    return <Notice title="지금은 공유할 수 없어요." action={<ToLibrary />}>책은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  const withheld = sharing.withheld ?? [];
  const photos = [...new Set(withheld.flatMap((part) => part.asset_id ?? []))];
  const words = withheld.filter((part) => !part.asset_id).length;
  const what = photos.length && words ? `사진 ${photos.length}장과 글 ${words}개가` : photos.length ? `사진 ${photos.length}장이` : `글 ${words}개가`;
  const withoutCover = book.cover.some((part) => part.type === "image" && photos.includes(part.assetId));
  const document = readBook(whole?.document);
  const [frame, ...frames] = document ? emptyFrames(document) : [];
  const writers = [...new Set(withheld.map((part) => part.author_name))];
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
            {frame && (
              <section aria-label="빈 액자" className="flex flex-wrap items-center justify-between gap-4 py-4">
                <p className="break-keep font-bold">사진이 빠지고 빈 액자만 남은 자리가 {frames.length + 1}곳 있어요.</p>
                <Button asChild variant="outline"><Link href={`/books/${bookId}/edit?part=${encodeURIComponent(frame.id)}`}>책 고치기</Link></Button>
              </section>
            )}
            {!!withheld.length && (
              <section aria-label="선물에서 빠지는 기록" className="py-5">
                <p className="break-keep font-bold">선물하는 책에서는 {what} 빠져요.{withoutCover && " 표지 사진도 빠져요."}</p>
                <p className="mt-1 break-keep text-sm leading-relaxed text-muted-foreground">{writers.join(", ")}님이 앨범 밖에서 보는 것을 허락하지 않은 기록이에요. {writers.length > 1 ? "각자" : `${writers[0]}님이`} 자기 기록의 ‘수정하기’에서 허락하면 함께 나와요.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {photos.slice(0, 8).map((id) => <PrivatePhoto key={id} src={albumThumb(id)} alt="" className="size-14 rounded-[2px] object-cover" />)}
                </div>
              </section>
            )}
            {sharing.ended && sharing.ended !== "maker" && <p className="break-keep py-5">{sharing.ended === "owner" ? "방장이 이 책의 선물 링크를 껐어요." : "이 책을 만든 사람이 앨범을 나가면서 선물 링크가 꺼졌어요."}</p>}
            <GiftLink bookId={bookId} title={book.title} until={sharing.gift_until && formatShortDay(sharing.gift_until)} readers={sharing.readers} given={sharing.has_gift} />
            <section aria-labelledby="friends" className={part}>
              <div className="min-w-0 flex-1 basis-60">
                <h2 id="friends" className="text-lg font-bold">앨범 멤버</h2>
                {!!sharing.friends && <p className="mt-1 break-keep text-sm leading-relaxed text-muted-foreground">{sharing.friends}명이 책장에서 볼 수 있어요.</p>}
              </div>
              <Button asChild variant="outline" size="lg"><Link href={`/albums/${book.album_id}/friends`}>{sharing.friends ? "멤버 보기" : "멤버 초대하기"}</Link></Button>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

export default function SharePage({ params }: { params: Params }) {
  return <AppShell path="/library"><Suspense fallback={<FormLoading heading />}><Share params={params} /></Suspense></AppShell>;
}
