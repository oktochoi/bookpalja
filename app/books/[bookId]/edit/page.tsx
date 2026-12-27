import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { ToLibrary } from "@/components/album-hidden";
import { Notice } from "@/components/app-shell";
import { BookTools } from "@/features/books/book-tools";
import { BookEditor } from "@/features/editor/book-editor";
import { editorFonts } from "@/features/editor/fonts";
import { requireUser } from "@/lib/auth/user";
import { bookMemories, offered, usableIn } from "@/lib/books";
import { formatDay } from "@/lib/memories";
import { bookSchema } from "@/lib/print/book";
import { withoutLost } from "@/lib/print/new-book";

export const metadata: Metadata = { title: "책 만들기", robots: { index: false } };
type Params = Promise<{ bookId: string }>;

async function Editor({ params }: { params: Params }) {
  const { bookId } = await params;
  const hidden = <Notice title="이 책을 볼 수 없어요." action={<ToLibrary />}>지워졌거나 나에게 공개되지 않은 책이에요.</Notice>;
  if (!z.uuid().safeParse(bookId).success) return hidden;
  const { supabase } = await requireUser(`/books/${bookId}/edit`);
  const { data: book, error } = await supabase.from("books").select("album_id,title,document,revision").eq("id", bookId).maybeSingle();
  if (!book && !error) return hidden;
  const memories = book && (await bookMemories(supabase, book.album_id));
  const document = bookSchema.safeParse(book?.document);
  // Without the list of usable photos, opening the book would empty it.
  if (!book || !memories || !document.success) {
    console.error("open book", error?.code, document.error?.issues[0]);
    return <Notice title="책을 열지 못했어요." action={<ToLibrary />}>책은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  const photosOf = (from: typeof memories) => from.flatMap((memory) => memory.photos.map((photo) => ({ ...photo, printOk: memory.print_ok })));
  const words = offered(memories).map((memory) => ({ memoryId: memory.id, caption: memory.caption, day: memory.occurred_on && formatDay(memory.occurred_on) }));
  const { book: usable, removed } = withoutLost(document.data, usableIn(memories));
  return (
    <BookEditor
      key={bookId}
      initialBook={usable}
      initialRevision={book.revision}
      initialAssets={Object.fromEntries(photosOf(memories).map(({ id, ...size }) => [id, size]))}
      initialNotice={removed ? `앨범에서 지워졌거나 책에 담기 동의가 거두어진 부분 ${removed}개가 빠졌어요.` : undefined}
      saveUrl={`/api/books/${bookId}`}
      pdfUrl={`/api/books/${bookId}/pdf`}
      album={{ href: `/albums/${book.album_id}?tab=books`, title: book.title, photos: photosOf(offered(memories)), words, orderHref: `/books/${bookId}/order`, shareHref: `/books/${bookId}/share` }}
      extra={<BookTools book={{ id: bookId, albumId: book.album_id, title: book.title }} />}
    />
  );
}

export default function EditBookPage({ params }: { params: Params }) {
  return (
    <div className={`${editorFonts} bg-background text-foreground`}>
      <Suspense fallback={<p role="status" className="p-6">책을 펼치는 중…</p>}><Editor params={params} /></Suspense>
    </div>
  );
}
