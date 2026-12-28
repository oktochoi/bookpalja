import { displayFont } from "@/components/display-font";
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppShell, Notice } from "@/components/app-shell";
import { ArrivalToast } from "@/components/ui/arrival-toast";
import { Button } from "@/components/ui/button";
import { ShelfLoading, albumGrid, bookGrid } from "@/components/loading";
import { AlbumCard, WaitingCard } from "@/features/albums/album-card";
import { BookCard, SharedCard, SHELF_COLUMNS } from "@/features/books/book-shelf";
import { albumCovers } from "@/features/albums/covers";
import { purposeName } from "@/lib/albums";
import { NewsAboutPeople } from "@/features/friends/news-about-people";
import { AnswerNotes } from "@/features/friends/answer-notes";
import { requireUser } from "@/lib/auth/user";
import { lastOrders } from "@/lib/orders";

export const metadata: Metadata = { title: "내 책장" };

const newAlbum = <Button asChild size="lg"><Link href="/albums/new">새 앨범 만들기</Link></Button>;

async function Shelf() {
  const { supabase, userId, isGuest } = await requireUser("/library");
  const [{ data, error }, members, feed, books, requests, shared, coverOf, news, answers, orderOf] = await Promise.all([
    supabase.from("albums").select("id,title,purpose,cover_color,owner_id").order("created_at", { ascending: false }).limit(100),
    supabase.from("album_members").select("album_id,status").in("status", ["approved", "pending"]).limit(1000),
    supabase.from("memory_feed").select("album_id,photos").order("created_at", { ascending: false }).limit(200),
    supabase.from("book_shelf").select(SHELF_COLUMNS).order("updated_at", { ascending: false }).limit(100),
    supabase.rpc("my_requests"),
    supabase.rpc("shared_shelf", {}),
    albumCovers(supabase),
    supabase.rpc("album_news"),
    supabase.rpc("my_answers"),
    lastOrders(supabase, userId),
  ]);
  if (news.error && news.error.code !== "PGRST202") console.error("album news", news.error.code, news.error.message);
  const fresh = new Map(news.data?.map((album) => [album.album_id, album.fresh]));
  for (const extra of [members.error, feed.error, books.error, requests.error, shared.error]) if (extra) console.error("library extras", extra.code, extra.message);
  if (error) {
    console.error("library", error.code, error.message);
    return <Notice title="책장을 불러오지 못했어요." action={<Button asChild size="lg"><a href="/library">다시 불러오기</a></Button>}>앨범은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  // Before the SQL that brings it there is nothing to tell.
  if (answers.error && answers.error.code !== "PGRST202") console.error("answers", answers.error.code, answers.error.message);
  const notes = (
    <>
      {isGuest && <p className="mt-2 break-keep text-sm leading-relaxed text-muted-foreground">계정을 만들기 전에는 이 브라우저에서만 볼 수 있어요.</p>}
      <AnswerNotes answers={answers.data ?? []} />
    </>
  );
  const albumName = new Map(data.map((album) => [album.id, album.title]));
  const waiting = requests.data ?? [];
  const asking = (albumId: string) => members.data?.filter((member) => member.album_id === albumId && member.status === "pending").length ?? 0;
  const listener = <NewsAboutPeople userId={userId} waiting={waiting.length > 0} />;
  const hasBooks = !!books.data?.length || !!shared.data?.length;
  if (!data.length && !hasBooks && !waiting.length) return <>{listener}{notes}{isGuest ? <Notice title="볼 수 있는 앨범이 없어요." /> : <Notice title="아직 책장이 비어 있어요." action={newAlbum} />}</>;
  const note = (album: (typeof data)[number]) => {
    const people = members.data?.filter((member) => member.album_id === album.id && member.status === "approved").length ?? 1;
    return [people > 1 ? `${people}명이 함께해요` : "아직 나만 있어요", purposeName(album.purpose, coverOf(album.id).custom), album.owner_id !== userId && "초대받은 앨범"].filter(Boolean).join(" · ");
  };
  return (
    <>
      {listener}
      {notes}
      {data.length + waiting.length > 0 && (
        <section aria-labelledby="albums" className="mt-8">
          <h2 id="albums" className="text-xl font-bold lg:text-2xl">앨범</h2>
          <ul className={`${albumGrid} mt-6`}>
            {waiting.map((album) => <li key={album.album_id}><WaitingCard album={album} /></li>)}
            {data.map((album) => <li key={album.id}><AlbumCard album={album} cover={coverOf(album.id)} note={note(album)} fresh={fresh.get(album.id)} photos={feed.data?.filter((memory) => memory.album_id === album.id).flatMap((memory) => memory.photos) ?? []} />{asking(album.id) > 0 && <Link href={`/albums/${album.id}/friends`} className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-primary"><span aria-hidden className="size-2 rounded-full bg-primary" />참여 요청 {asking(album.id)}개</Link>}</li>)}
          </ul>
        </section>
      )}
      {hasBooks && (
        <section aria-labelledby="books" className="mt-16">
          <h2 id="books" className="text-xl font-bold lg:text-2xl">책</h2>
          <ul className={`${bookGrid} mt-6`}>
            {shared.data?.map((book) => <li key={book.id}><SharedCard book={book} /></li>)}
            {books.data?.map((book) => <li key={book.id}><BookCard book={book} album={albumName.get(book.album_id)} order={orderOf(book.id)} /></li>)}
          </ul>
        </section>
      )}
    </>
  );
}

export default function LibraryPage() {
  return (
    <AppShell path="/library">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className={`${displayFont.className} text-[28px] lg:text-4xl`}>내 책장</h1>
        <Button asChild size="lg" className="px-5"><Link href="/albums/new"><Plus />새 앨범</Link></Button>
      </div>
      <ArrivalToast param="welcome" text="계정을 만들었어요." />
      <Suspense fallback={<ShelfLoading />}><Shelf /></Suspense>
    </AppShell>
  );
}
