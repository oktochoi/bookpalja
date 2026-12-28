import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { ToLibrary } from "@/components/album-hidden";
import { Notice } from "@/components/app-shell";
import { BookLoading } from "@/components/loading";
import { BookEditor } from "@/features/editor/book-editor";
import { withState } from "@/features/editor/book-state";
import { editorFonts } from "@/features/editor/fonts";
import { requireUser } from "@/lib/auth/user";
import { bookMemories, offered, photoFrom } from "@/lib/books";
import { formatDay } from "@/lib/memories";

export const metadata: Metadata = { title: "책 만들기", robots: { index: false } };
type Params = Promise<{ bookId: string }>;
type Search = Promise<{ part?: string }>;

async function Editor({ params, searchParams }: { params: Params; searchParams: Search }) {
  const [{ bookId }, { part }] = await Promise.all([params, searchParams]);
  const hidden = <Notice title="이 책을 볼 수 없어요." action={<ToLibrary />}>지워졌거나 나에게 공개되지 않은 책이에요.</Notice>;
  if (!z.uuid().safeParse(bookId).success) return hidden;
  const { supabase } = await requireUser(`/books/${bookId}/edit`);
  const { data: state, error } = await supabase.rpc("book_state", { target_book: bookId, since: null });
  if (!state && !error) return hidden;
  const [memories, types] = await Promise.all([state && bookMemories(supabase, state.album_id), supabase.rpc("book_part_types")]);
  // Without the newest SQL a decoration would keep the whole book from being saved, so none are offered.
  if (types.error) console.error("materials are off until supabase/migrations/20261228060000_materials.sql is run", types.error.code);
  const document = state && withState(null, state);
  if (!memories || !document) {
    console.error("open book", error?.code, error?.message);
    return <Notice title="책을 열지 못했어요." action={<ToLibrary />}>책은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  const { mine, title, album_id: albumId } = state;
  const photosOf = (from: typeof memories) => from.flatMap((memory) => memory.photos.map((photo) => ({ ...photo, printOk: memory.print_ok, memoryId: memory.id, from: photoFrom(memory) })));
  const choices = offered(memories, mine);
  const words = choices.map((memory) => ({ memoryId: memory.id, caption: memory.caption, day: memory.occurred_on && formatDay(memory.occurred_on), date: memory.occurred_on }));
  return (
    <BookEditor
      // Another person may have become its maker while this page was kept.
      key={`${bookId} ${mine} ${part}`}
      startAt={typeof part === "string" ? part : undefined}
      bookId={bookId}
      initialBook={document}
      materials={!!types.data?.includes("shape")}
      initialRevision={state.revision}
      initialAssets={{ ...state.assets, ...Object.fromEntries(photosOf(memories).map(({ id, width, height, printOk }) => [id, { width, height, printOk }])) }}
      initialNotice={state.lost ? `앨범에서 지워졌거나 책에 담기 동의가 거두어진 부분 ${state.lost}개가 빠졌어요.` : undefined}
      album={{
        href: mine ? `/albums/${albumId}?tab=books` : `/books/${bookId}`,
        title, photos: photosOf(choices), words,
        maker: mine ? { albumId, orderHref: `/books/${bookId}/order`, shareHref: `/books/${bookId}/share` } : null,
      }}
    />
  );
}

export default function EditBookPage(props: { params: Params; searchParams: Search }) {
  return (
    <div className={`${editorFonts} bg-background text-foreground`}>
      <Suspense fallback={<BookLoading className="min-h-dvh" />}><Editor {...props} /></Suspense>
    </div>
  );
}
