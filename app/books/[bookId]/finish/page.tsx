import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { BookReader } from "@/features/editor/book-reader";
import { editorFonts } from "@/features/editor/fonts";
import { FinishButton } from "@/features/finished/finish-button";
import { requireUser } from "@/lib/auth/user";
import { bookMemories, usableIn } from "@/lib/books";
import { bookSchema } from "@/lib/print/book";
import { withoutLost } from "@/lib/print/new-book";

export const metadata: Metadata = { title: "책 완성하기", robots: { index: false } };
type Params = Promise<{ bookId: string }>;

async function Finish({ params }: { params: Params }) {
  const { bookId } = await params;
  const hidden = <Notice title="이 책을 볼 수 없어요." action={<ToLibrary />}>지워졌거나 나에게 공개되지 않은 책이에요.</Notice>;
  if (!z.uuid().safeParse(bookId).success) return hidden;
  const { supabase } = await requireUser(`/books/${bookId}/finish`);
  const { data: book, error } = await supabase.from("books").select("album_id,title,document,revision").eq("id", bookId).maybeSingle();
  if (!book && !error) return hidden;
  const memories = book && (await bookMemories(supabase, book.album_id));
  const document = bookSchema.safeParse(book?.document);
  if (!book || !memories || !document.success) return <Notice title="책을 열지 못했어요." action={<ToLibrary />}>책은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  const back = `/books/${bookId}/edit`;
  if (withoutLost(document.data, usableIn(memories)).removed) {
    return <Notice title="책에서 빠져야 할 부분이 있어요." action={<Button asChild className="h-12 px-6 font-bold"><Link href={back}>책 열어 확인하기</Link></Button>}>앨범에서 지워졌거나 동의가 거두어진 사진이나 글이 있어요. 책을 열면 그 부분이 빠져요.</Notice>;
  }
  return (
    <>
      <Link href={back} className="mb-2 inline-flex min-h-11 items-center text-sm">← 더 고치기</Link>
      <h1 className="break-keep text-[28px] font-bold leading-tight">우리의 책, 마지막으로 확인해요.</h1>
      <p className="mb-6 mt-2 break-keep text-muted-foreground [overflow-wrap:anywhere]">{book.title} · A5 · {document.data.pageCount}쪽</p>
      <BookReader book={document.data} />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-5">
        <p className="max-w-xl break-keep leading-relaxed text-muted-foreground">지금 모습 그대로 책장에 꽂아 둬요. 나중에 이 책을 고쳐도 완성한 책은 바뀌지 않고, 고친 책은 새로 완성할 수 있어요. 아직은 나만 볼 수 있어요.</p>
        <FinishButton bookId={bookId} revision={book.revision} />
      </div>
    </>
  );
}

export default function FinishPage({ params }: { params: Params }) {
  return <div className={editorFonts}><AppShell path="/library"><Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">책을 가져오는 중이에요…</p>}><Finish params={params} /></Suspense></AppShell></div>;
}
