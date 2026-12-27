import { PenLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { BookReader } from "@/features/editor/book-reader";
import { LiveBook } from "@/features/editor/live-book";
import { editorFonts } from "@/features/editor/fonts";
import { requireUser } from "@/lib/auth/user";
import { readBook } from "@/lib/print/book";

export const metadata: Metadata = { title: "책 보기", robots: { index: false } };
type Params = Promise<{ bookId: string }>;

/** A book of an album, for the people in it, as it is now. Its maker goes on to the editor. */
async function Read({ params }: { params: Params }) {
  const { bookId } = await params;
  const hidden = <Notice title="이 책을 볼 수 없어요." action={<ToLibrary />}>지워졌거나 나에게 공개되지 않은 책이에요.</Notice>;
  if (!z.uuid().safeParse(bookId).success) return hidden;
  const { supabase } = await requireUser(`/books/${bookId}`);
  const { data: book, error } = await supabase.rpc("read_album_book", { target_book: bookId });
  if (!book && !error) return hidden;
  if (book?.mine) redirect(`/books/${bookId}/edit`);
  const document = readBook(book?.document);
  if (!book || !document) {
    console.error("read album book", error?.code, error?.message);
    return <Notice title="책을 열지 못했어요." action={<ToLibrary />}>책은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  return (
    <>
      <Link href={`/albums/${book.album_id}?tab=books`} className="mb-2 inline-flex min-h-11 items-center text-sm">← 앨범으로</Link>
      <h1 className="break-keep text-[28px] font-bold leading-tight [overflow-wrap:anywhere]">{book.title}</h1>
      <p className="mb-2 mt-2 break-keep text-muted-foreground">{book.creator_name}님이 만드는 책</p>
      <Button asChild size="lg" className="mb-3"><Link href={`/books/${bookId}/edit`}><PenLine aria-hidden />함께 꾸미기</Link></Button>
      <LiveBook bookId={bookId} version={book.version} />
      <BookReader book={document} />
    </>
  );
}

export default function BookPage({ params }: { params: Params }) {
  return <div className={editorFonts}><AppShell path="/library" footer={false}><Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">책을 펼치는 중이에요…</p>}><Read params={params} /></Suspense></AppShell></div>;
}
