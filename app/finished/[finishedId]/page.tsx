import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { BookReader } from "@/features/editor/book-reader";
import { editorFonts } from "@/features/editor/fonts";
import { DeleteFinished, GiftLink, ShareWithFriends } from "@/features/finished/maker-tools";
import { requireUser } from "@/lib/auth/user";
import { finishedDay } from "@/lib/finished";
import { formatShortDay } from "@/lib/friends";
import { bookSchema } from "@/lib/print/book";

export const metadata: Metadata = { title: "완성한 책", robots: { index: false } };
type Params = Promise<{ finishedId: string }>;

async function Finished({ params }: { params: Params }) {
  const { finishedId } = await params;
  const hidden = <Notice title="이 책을 볼 수 없어요." action={<ToLibrary />}>지워졌거나 나에게 공개되지 않은 책이에요.</Notice>;
  if (!z.uuid().safeParse(finishedId).success) return hidden;
  const { supabase } = await requireUser(`/finished/${finishedId}`);
  const { data: book, error } = await supabase.rpc("read_finished_book", { target: finishedId });
  if (!book && !error) return hidden;
  const document = bookSchema.safeParse(book?.document);
  if (!book || !document.success) {
    console.error("finished book", error?.code, error?.message, document.error?.issues[0]);
    return <Notice title="책을 열지 못했어요." action={<ToLibrary />}>책은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  const { mine } = book;
  return (
    <>
      <Link href="/library" className="mb-2 inline-flex min-h-11 items-center text-sm">← 내 책장</Link>
      <h1 className="break-keep text-[28px] font-bold leading-tight [overflow-wrap:anywhere]">{book.title}</h1>
      <p className="mb-6 mt-2 break-keep text-muted-foreground">{mine ? "내가" : `${book.creator_name}님이`} 만든 책 · {finishedDay(book.created_at)} 완성</p>
      {mine && book.lost > 0 && <p role="status" className="mb-4 break-keep rounded-[10px] bg-card px-5 py-4 text-sm leading-relaxed">완성한 뒤에 지워졌거나 동의가 거두어진 부분 {book.lost}개는 보이지 않아요. 빈자리를 고치려면 책을 열어 다시 완성해 주세요.</p>}
      <BookReader book={document.data} />
      {mine && (
        <div className="mt-10 grid items-start gap-6 md:grid-cols-2">
          <GiftLink id={book.id} title={book.title} until={mine.gift_until && formatShortDay(mine.gift_until)} readers={mine.readers} given={mine.has_gift} />
          <div className="space-y-6">
            <section aria-labelledby="share" className="rounded-[20px] bg-card p-5 md:p-7">
              <h2 id="share" className="text-lg font-bold">앨범 친구들과 보기</h2>
              <p className="mb-4 mt-1 break-keep text-sm leading-relaxed text-muted-foreground">
                {mine.shared ? "앨범 친구들의 책장에도 이 책이 보여요." : mine.friends ? `친구 ${mine.friends}명의 책장에 이 책이 나타나요. ‘나만 보기’로 둔 내 기록도 책에 담았다면 함께 보여요.` : "아직 앨범에 친구가 없어요. 나중에 들어온 친구도 볼 수 있어요."}
              </p>
              <ShareWithFriends id={book.id} shared={mine.shared} />
            </section>
            <section aria-label="더 하기" className="flex flex-wrap gap-3">
              <Button asChild variant="outline" className="h-12 px-6"><a href={`/api/finished/${book.id}/pdf`} download>PDF 받기</a></Button>
              {mine.book_id && <Button asChild variant="outline" className="h-12 px-6"><Link href={`/books/${mine.book_id}/edit`}>고쳐서 새로 만들기</Link></Button>}
            </section>
            <DeleteFinished id={book.id} title={book.title} />
          </div>
        </div>
      )}
    </>
  );
}

export default function FinishedPage({ params }: { params: Params }) {
  return <div className={editorFonts}><AppShell path="/library"><Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">책을 펼치는 중이에요…</p>}><Finished params={params} /></Suspense></AppShell></div>;
}
