import { displayFont } from "@/components/display-font";
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppShell, Notice } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { AlbumCard } from "@/features/albums/album-card";
import { BookCard, SharedCard, SHELF_COLUMNS } from "@/features/books/book-shelf";
import { albumCovers } from "@/features/albums/covers";
import { purposeName } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "내 책장" };

const albumGrid = "mt-8 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3";
const shelf = "mt-6 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4 lg:grid-cols-5 lg:gap-x-8";
const newAlbum = <Button asChild size="lg"><Link href="/albums/new">새 앨범 만들기</Link></Button>;

async function Shelf() {
  const { supabase, userId, isGuest } = await requireUser("/library");
  const [{ data, error }, members, feed, books, requests, shared, coverOf] = await Promise.all([
    supabase.from("albums").select("id,title,purpose,cover_color,owner_id").order("created_at", { ascending: false }).limit(100),
    supabase.from("album_members").select("album_id,status").eq("status", "approved").limit(1000),
    supabase.from("memory_feed").select("album_id,photos").order("created_at", { ascending: false }).limit(200),
    supabase.from("book_shelf").select(SHELF_COLUMNS).order("updated_at", { ascending: false }).limit(100),
    supabase.rpc("my_requests"),
    supabase.rpc("shared_shelf", {}),
    albumCovers(supabase),
  ]);
  for (const extra of [members.error, feed.error, books.error, requests.error, shared.error]) if (extra) console.error("library extras", extra.code, extra.message);
  if (error) {
    console.error("library", error.code, error.message);
    return <Notice title="책장을 불러오지 못했어요." action={<Button asChild size="lg"><a href="/library">다시 불러오기</a></Button>}>앨범은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  const notes = (
    <>
      {isGuest && <p className="mt-8 break-keep rounded-[10px] bg-card px-5 py-4 leading-relaxed">지금은 계정 없이 쓰고 있어서 이 브라우저에서만 볼 수 있어요. <Link href="/account" className="font-bold text-primary underline underline-offset-4">계정을 만들어 두면</Link> 다른 기기에서도 이어 보고, 내 앨범도 만들 수 있어요.</p>}
      {!!requests.data?.length && <p className="mt-8 break-keep rounded-[10px] bg-secondary px-5 py-4 leading-relaxed">승인을 기다리는 앨범: <b className="[overflow-wrap:anywhere]">{requests.data.map((request) => request.title).join(", ")}</b></p>}
    </>
  );
  const hasBooks = !!books.data?.length || !!shared.data?.length;
  if (!data.length && !hasBooks) return <>{notes}{isGuest ? !requests.data?.length && <Notice title="아직 볼 수 있는 앨범이 없어요.">친구에게 받은 초대 링크를 다시 열어 주세요.</Notice> : <Notice title="아직 책장이 비어 있어요." action={newAlbum}>함께한 사람들과 추억을 모을 첫 앨범을 만들어 보세요.</Notice>}</>;
  const note = (album: (typeof data)[number]) => {
    const people = members.data?.filter((member) => member.album_id === album.id).length ?? 1;
    return [people > 1 ? `${people}명이 함께해요` : "아직 나만 있어요", purposeName(album.purpose, coverOf(album.id).custom), album.owner_id !== userId && "초대받은 앨범"].filter(Boolean).join(" · ");
  };
  return (
    <>
      {notes}
      {data.length > 0 && (
        <section aria-label="앨범">
          <ul className={albumGrid}>
            {data.map((album) => <li key={album.id}><AlbumCard album={album} cover={coverOf(album.id)} note={note(album)} photos={feed.data?.filter((memory) => memory.album_id === album.id).flatMap((memory) => memory.photos) ?? []} /></li>)}
          </ul>
        </section>
      )}
      {hasBooks && (
        <section aria-labelledby="books" className="mt-16">
          <h2 id="books" className="text-xl font-bold lg:text-2xl">책</h2>
          <ul className={shelf}>
            {shared.data?.map((book) => <li key={book.id}><SharedCard book={book} /></li>)}
            {books.data?.map((book) => <li key={book.id}><BookCard book={book} /></li>)}
          </ul>
        </section>
      )}
    </>
  );
}

function ShelfSkeleton() {
  return (
    <div role="status" className={albumGrid}>
      <span className="sr-only">책장을 불러오는 중이에요</span>
      {[1, 2, 3].map((n) => <div key={n} className="aspect-[4/3] rounded-xl bg-muted motion-safe:animate-pulse" />)}
    </div>
  );
}

export default function LibraryPage() {
  return (
    <AppShell path="/library">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className={`${displayFont.className} text-[28px] lg:text-4xl`}>내 책장</h1>
        <Button asChild size="lg" className="px-5"><Link href="/albums/new"><Plus />새 앨범</Link></Button>
      </div>
      <Suspense fallback={<ShelfSkeleton />}><Shelf /></Suspense>
    </AppShell>
  );
}
