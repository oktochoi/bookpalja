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
import { bookMemories, offered } from "@/lib/books";

export const metadata: Metadata = { title: "책 만들기" };
type Params = Promise<{ albumId: string }>;

async function Form({ params }: { params: Params }) {
  const { albumId } = await params;
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const { supabase } = await requireUser(`/albums/${albumId}/books/new`);
  const { data: album } = await supabase.from("albums").select("title").eq("id", albumId).maybeSingle();
  if (!album) return <AlbumHidden />;
  const memories = await bookMemories(supabase, albumId);
  return (
    <>
      <Link href={`/albums/${albumId}`} className="inline-flex min-h-11 items-center text-sm [overflow-wrap:anywhere]">← {album.title}</Link>
      <h1 className={`${displayFont.className} mb-8 mt-2 break-keep text-[28px] leading-snug lg:text-4xl`}>어떤 책을 만들까요?</h1>
      <NewBookForm albumId={albumId} albumTitle={album.title} photos={offered(memories ?? []).flatMap((memory) => memory.photos.map((photo) => ({ ...photo, printOk: memory.print_ok }))).reverse()} />
    </>
  );
}

export default function NewBookPage({ params }: { params: Params }) {
  return <AppShell path="/library"><Suspense fallback={<FormLoading heading />}><Form params={params} /></Suspense></AppShell>;
}
