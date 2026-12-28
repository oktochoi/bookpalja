import { displayFont } from "@/components/display-font";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AlbumHidden } from "@/components/album-hidden";
import { AppShell } from "@/components/app-shell";
import { FormLoading } from "@/components/loading";
import { NewBookForm } from "@/features/books/new-book-form";
import { requireUser } from "@/lib/auth/user";
import { albumLook } from "@/lib/albums";
import { bookMemories, offered, photoFrom } from "@/lib/books";

export const metadata: Metadata = { title: "책 만들기" };
type Params = Promise<{ albumId: string }>;

async function Form({ params }: { params: Params }) {
  const { albumId } = await params;
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const { supabase } = await requireUser(`/albums/${albumId}/books/new`);
  const { data: album } = await supabase.from("albums").select("*").eq("id", albumId).maybeSingle();
  if (!album) return <AlbumHidden />;
  const [memories, types] = await Promise.all([bookMemories(supabase, albumId), supabase.rpc("book_part_types")]);
  const choices = offered(memories ?? []).map((memory) => ({ id: memory.id, from: photoFrom(memory), author: memory.author_name ?? "알 수 없음", caption: memory.caption, date: memory.occurred_on, photos: memory.photos, printOk: memory.print_ok }));
  return (
    <>
      <Link href={`/albums/${albumId}`} className="inline-flex min-h-11 items-center text-sm [overflow-wrap:anywhere]">← {album.title}</Link>
      <h1 className={`${displayFont.className} mb-8 mt-2 break-keep text-[28px] leading-snug lg:text-4xl`}>어떤 책을 만들까요?</h1>
      <NewBookForm albumId={albumId} albumTitle={album.title} look={albumLook(album)} memories={choices} decorated={!!types.data?.includes("shape")} />
    </>
  );
}

export default function NewBookPage({ params }: { params: Params }) {
  return <AppShell path="/library"><Suspense fallback={<FormLoading heading />}><Form params={params} /></Suspense></AppShell>;
}
