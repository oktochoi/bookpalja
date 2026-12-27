import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { BookReader } from "@/features/editor/book-reader";
import { editorFonts } from "@/features/editor/fonts";
import { requireUser } from "@/lib/auth/user";
import { bookSchema } from "@/lib/print/book";

export const metadata: Metadata = { title: "책 보기", robots: { index: false } };
type Params = Promise<{ sharedId: string }>;

async function Read({ params }: { params: Params }) {
  const { sharedId } = await params;
  const hidden = <Notice title="이 책을 볼 수 없어요." action={<ToLibrary />}>지워졌거나 나에게 공개되지 않은 책이에요.</Notice>;
  if (!z.uuid().safeParse(sharedId).success) return hidden;
  const { supabase } = await requireUser(`/read/${sharedId}`);
  const { data: book, error } = await supabase.rpc("read_shared_book", { target: sharedId });
  if (!book && !error) return hidden;
  const document = bookSchema.safeParse(book?.document);
  if (!book || !document.success) {
    console.error("read book", error?.code, error?.message, document.error?.issues[0]);
    return <Notice title="책을 열지 못했어요." action={<ToLibrary />}>책은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  return (
    <>
      <Link href={book.my_book ? `/books/${book.my_book}/share` : "/library"} className="mb-2 inline-flex min-h-11 items-center text-sm">← {book.my_book ? "공유로 돌아가기" : "내 책장"}</Link>
      <h1 className="break-keep text-[28px] font-bold leading-tight [overflow-wrap:anywhere]">{book.title}</h1>
      <p className="mb-6 mt-2 break-keep text-muted-foreground">{book.creator_name}님이 선물한 책</p>
      <BookReader book={document.data} />
    </>
  );
}

export default function ReadPage({ params }: { params: Params }) {
  return <div className={editorFonts}><AppShell path="/library"><Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">책을 펼치는 중이에요…</p>}><Read params={params} /></Suspense></AppShell></div>;
}
