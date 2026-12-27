import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppShell, Notice } from "@/components/app-shell";
import { BookCover } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import { BookCard, FinishedCard, SHELF_COLUMNS } from "@/features/books/book-shelf";
import { PURPOSES } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "내 책장" };

const shelf = "mt-5 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-10";
const newAlbum = <Button asChild className="h-12 px-6 text-base font-bold"><Link href="/albums/new">새 앨범 만들기</Link></Button>;

async function Shelf() {
  const { supabase, userId, isGuest } = await requireUser("/library");
  const [{ data, error }, books, requests, finished] = await Promise.all([
    supabase.from("albums").select("id,title,purpose,cover_color,owner_id").order("created_at", { ascending: false }).limit(100),
    supabase.from("book_shelf").select(SHELF_COLUMNS).order("updated_at", { ascending: false }).limit(100),
    supabase.rpc("my_requests"),
    supabase.rpc("finished_shelf", {}),
  ]);
  const extra = books.error ?? requests.error ?? finished.error;
  if (extra) console.error("library extras", extra.code, extra.message);
  if (error) {
    console.error("library", error.code, error.message);
    return <Notice title="책장을 불러오지 못했어요." action={<Button asChild className="h-12 px-6"><a href="/library">다시 불러오기</a></Button>}>앨범은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  const guestNote = isGuest && (
    <p className="mt-8 break-keep rounded-[10px] bg-card px-5 py-4 leading-relaxed">지금은 계정 없이 쓰고 있어서 이 브라우저에서만 볼 수 있어요. <Link href="/account" className="font-bold text-primary underline underline-offset-4">계정을 만들어 두면</Link> 다른 기기에서도 이어 보고, 내 앨범도 만들 수 있어요.</p>
  );
  const waiting = !!requests.data?.length && (
    <p className="mt-8 break-keep rounded-[10px] bg-secondary px-5 py-4 leading-relaxed">승인을 기다리는 앨범: <b className="[overflow-wrap:anywhere]">{requests.data.map((request) => request.title).join(", ")}</b></p>
  );
  const finishedBooks = !!finished.data?.length && (
    <section aria-labelledby="finished" className="mb-14 mt-8">
      <h2 id="finished" className="text-xl font-bold">완성한 책</h2>
      <ul className={shelf}>{finished.data.map((book) => <li key={book.id}><FinishedCard book={book} /></li>)}</ul>
    </section>
  );
  if (!data.length && finishedBooks) return <>{guestNote}{waiting}{finishedBooks}</>;
  if (!data.length) return <>{guestNote}{waiting}{isGuest ? !waiting && <Notice title="아직 볼 수 있는 앨범이 없어요.">친구에게 받은 초대 링크를 다시 열어 주세요.</Notice> : <Notice title="아직 책장이 비어 있어요." action={newAlbum}>함께한 사람들과 추억을 모을 첫 앨범을 만들어 보세요.</Notice>}</>;
  return (
    <>
    {guestNote}
    {waiting}
    {finishedBooks}
    {!!books.data?.length && (
      <section aria-labelledby="books" className="mb-14 mt-8">
        <h2 id="books" className="text-xl font-bold">만들고 있는 책</h2>
        <ul className={shelf}>{books.data.map((book) => <li key={book.id}><BookCard book={book} /></li>)}</ul>
      </section>
    )}
    <section aria-labelledby="albums" className="mt-8">
    <h2 id="albums" className="text-xl font-bold">앨범</h2>
    <ul className={shelf}>
      {data.map((album) => (
        <li key={album.id}>
          <Link href={`/albums/${album.id}`} className="group block rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-primary">
            <BookCover title={album.title} color={album.cover_color} className="transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none" />
            <span className="mt-5 block truncate font-bold">{album.title}</span>
            <span className="text-sm text-muted-foreground">{[album.purpose && PURPOSES[album.purpose], album.owner_id === userId ? "내가 만든 앨범" : "초대받은 앨범"].filter(Boolean).join(" · ")}</span>
          </Link>
        </li>
      ))}
    </ul>
    </section>
    </>
  );
}

function ShelfSkeleton() {
  return (
    <div role="status" className={`${shelf} pt-10`}>
      <span className="sr-only">책장을 불러오는 중이에요</span>
      {[1, 2, 3, 4].map((n) => <div key={n} className="rounded-[3px] bg-muted [aspect-ratio:148/210] motion-safe:animate-pulse" />)}
    </div>
  );
}

export default function LibraryPage() {
  return (
    <AppShell path="/library">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[28px] font-bold lg:text-4xl">내 책장</h1>
        <div className="flex gap-6">
          <Link href="/orders" className="inline-flex min-h-11 items-center underline underline-offset-4">내 주문</Link>
          <Link href="/albums/new" className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">+ 새 앨범</Link>
        </div>
      </div>
      <Suspense fallback={<ShelfSkeleton />}><Shelf /></Suspense>
    </AppShell>
  );
}
