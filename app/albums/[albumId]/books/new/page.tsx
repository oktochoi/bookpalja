import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AlbumHidden } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { NewBookForm } from "@/features/books/new-book-form";
import { requireUser } from "@/lib/auth/user";
import { bookMemories } from "@/lib/books";

export const metadata: Metadata = { title: "책 만들기" };
type Params = Promise<{ albumId: string }>;

async function Form({ params }: { params: Params }) {
  const { albumId } = await params;
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const { supabase, userId } = await requireUser(`/albums/${albumId}/books/new`);
  const { data: album } = await supabase.from("albums").select("title,owner_id").eq("id", albumId).maybeSingle();
  if (!album) return <AlbumHidden />;
  const toAlbum = <Button asChild variant="outline" className="h-12 px-6"><Link href={`/albums/${albumId}`}>앨범으로</Link></Button>;
  if (album.owner_id !== userId) return <Notice title="책은 앨범을 만든 사람이 만들어요." action={toAlbum}>내 기록이 책에 담기길 바라면 기록에서 책 동의를 켜 주세요.</Notice>;
  const memories = await bookMemories(supabase, albumId);
  return (
    <>
      <Link href={`/albums/${albumId}`} className="inline-flex min-h-11 items-center text-sm [overflow-wrap:anywhere]">← {album.title}</Link>
      <h1 className="mb-8 mt-2 break-keep text-[28px] font-bold leading-tight lg:text-4xl">어떤 책을 만들까요?</h1>
      <NewBookForm albumId={albumId} albumTitle={album.title} photos={memories?.flatMap((memory) => memory.photos).reverse() ?? []} />
    </>
  );
}

export default function NewBookPage({ params }: { params: Params }) {
  return <AppShell path="/library"><Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">잠시만 기다려 주세요…</p>}><Form params={params} /></Suspense></AppShell>;
}
