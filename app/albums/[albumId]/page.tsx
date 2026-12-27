import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AlbumHidden, ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { BookCover } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import { BookCard, FinishedCard, SHELF_COLUMNS } from "@/features/books/book-shelf";
import { MemoryCard } from "@/features/memories/memory-card";
import { PURPOSES } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";
import { MEMORY_COLUMNS, formatDay } from "@/lib/memories";

export const metadata: Metadata = { title: "앨범" };

const PAGE = 30;
type Props = { params: Promise<{ albumId: string }>; searchParams: Promise<{ sort?: string; show?: string }> };

async function Album({ params, searchParams }: Props) {
  const [{ albumId }, { sort, show }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const oldestFirst = sort === "old";
  const count = Math.min(Math.max(Math.trunc(Number(show)) || PAGE, PAGE), 600);

  const { supabase, userId } = await requireUser(`/albums/${albumId}`);
  const [album, members, feed, books, finished] = await Promise.all([
    supabase.from("albums").select("title,purpose,cover_color,closes_on,owner_id").eq("id", albumId).maybeSingle(),
    supabase.from("album_members").select("status").eq("album_id", albumId).in("status", ["pending", "approved"]),
    supabase
      .from("memory_feed")
      .select(MEMORY_COLUMNS)
      .eq("album_id", albumId)
      .order("occurred_on", { ascending: oldestFirst, nullsFirst: false })
      .order("created_at", { ascending: oldestFirst })
      .limit(count + 1), // one extra tells whether there is more
    supabase.from("book_shelf").select(SHELF_COLUMNS).eq("album_id", albumId).order("created_at", { ascending: false }).limit(50),
    supabase.rpc("finished_shelf", { only_album: albumId }),
  ]);
  const error = album.error ?? members.error ?? feed.error;
  if (error || !feed.data) {
    console.error("album", error?.code, error?.message);
    return <Notice title="앨범을 불러오지 못했어요." action={<ToLibrary />}>기록은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  if (!album.data) return <AlbumHidden />;
  if (finished.error) console.error("finished books", finished.error.code, finished.error.message);
  if (books.error) console.error("books", books.error.code, books.error.message);

  const { title, purpose, cover_color, closes_on, owner_id } = album.data;
  const isOwner = owner_id === userId;
  const people = members.data?.filter((member) => member.status === "approved").length ?? 1;
  // Friends see only their own row while it is pending, so this counts for the owner.
  const requests = isOwner ? (members.data?.length ?? 0) - people : 0;
  const memories = feed.data.slice(0, count);
  const address = (sorted: boolean, shown: number) => {
    const query = new URLSearchParams({ ...(sorted && { sort: "old" }), ...(shown > PAGE && { show: String(shown) }) }).toString();
    return `/albums/${albumId}${query && `?${query}`}`;
  };
  const addHref = `/albums/${albumId}/memories/new`;
  const bookHref = `/albums/${albumId}/books/new`;
  const actions = (
    <>
      {memories.length > 0 && <Button asChild className="hidden h-12 px-6 text-base font-bold md:inline-flex"><Link href={addHref}>사진 추가</Link></Button>}
      <Button asChild variant="outline" className="h-12 flex-1 px-6 text-base md:flex-none"><Link href={`/albums/${albumId}/friends`}>{isOwner ? "친구 초대" : "함께하는 친구"}</Link></Button>
    </>
  );
  return (
    <>
      <div className="flex items-end gap-6 md:gap-10">
        <BookCover title={title} color={cover_color} className="w-28 shrink-0 md:w-48" />
        <div className="min-w-0 pb-1">
          <h1 className="break-keep text-2xl font-bold leading-tight [overflow-wrap:anywhere] md:text-4xl">{title}</h1>
          <p className="mt-3 break-keep text-sm text-muted-foreground md:text-base">
            {[purpose && PURPOSES[purpose], people > 1 ? `함께한 사람 ${people}명` : "아직 나만 있어요", closes_on && `${formatDay(closes_on)}까지 기록`].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-6 hidden gap-3 md:flex">{actions}</div>
        </div>
      </div>
      <div className="mt-6 flex gap-2 md:hidden">{actions}</div>
      {requests > 0 && (
        <Link href={`/albums/${albumId}/friends`} className="mt-8 flex min-h-14 items-center justify-between gap-4 rounded-[10px] bg-secondary px-5 font-bold text-primary"><span>참여 요청이 {requests}개 있어요</span><span aria-hidden>→</span></Link>
      )}

      {!!finished.data?.length && (
        <section aria-labelledby="finished" className="mt-10 border-t pt-6">
          <h2 id="finished" className="text-xl font-bold">완성한 책</h2>
          <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4 lg:grid-cols-5">{finished.data.map((book) => <li key={book.id}><FinishedCard book={book} /></li>)}</ul>
        </section>
      )}

      {isOwner && (memories.length > 0 || !!books.data?.length) && (
        <section aria-labelledby="books" className="mt-10 border-t pt-6">
          <div className="flex items-center justify-between gap-4">
            <h2 id="books" className="text-xl font-bold">이 앨범으로 만드는 책</h2>
            {!!books.data?.length && <Link href={bookHref} className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">+ 새 책</Link>}
          </div>
          {books.error ? <p className="mt-3 text-muted-foreground">책을 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p> : books.data?.length ? (
            <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4 lg:grid-cols-5">{books.data.map((book) => <li key={book.id}><BookCard book={book} /></li>)}</ul>
          ) : (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-[20px] bg-card p-6">
              <p className="break-keep leading-relaxed">모은 사진과 글을 A5 책으로 묶어 보세요.<br /><span className="text-sm text-muted-foreground">빈 책에 원하는 사진과 글, 손글씨를 자유롭게 놓을 수 있어요.</span></p>
              <Button asChild className="h-12 px-6 text-base font-bold"><Link href={bookHref}>책 만들기</Link></Button>
            </div>
          )}
        </section>
      )}

      {memories.length ? (
        <section aria-labelledby="memories" className="mt-10 border-t pb-20 pt-4 md:pb-0">
          <div className="flex items-center justify-between text-sm">
            <h2 id="memories" className="text-xl font-bold">추억</h2>
            <Link href={address(!oldestFirst, count)} replace scroll={false} className="inline-flex min-h-11 items-center">{oldestFirst ? "오래된순" : "최신순"} ↕</Link>
          </div>
          <div className="mt-2 grid items-start gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-3 lg:gap-x-8">
            {memories.map((memory, i) => <MemoryCard key={memory.id} memory={memory} eager={i < 3} />)}
          </div>
          {feed.data.length > count && (
            <div className="mt-12 text-center"><Button asChild variant="outline" className="h-12 px-8"><Link href={address(oldestFirst, count + PAGE)} replace scroll={false}>더 보기</Link></Button></div>
          )}
          <div className="fixed inset-x-0 bottom-0 border-t bg-background px-5 pt-3 [padding-bottom:max(12px,env(safe-area-inset-bottom))] md:hidden">
            <Button asChild className="h-12 w-full text-base font-bold"><Link href={addHref}>사진 추가</Link></Button>
          </div>
        </section>
      ) : (
        <div className="mt-10 border-t">
          <Notice title="아직 첫 장면이 없어요." action={<Button asChild className="h-12 px-6 text-base font-bold"><Link href={addHref}>첫 사진 추가하기</Link></Button>}>사진 한 장과 짧은 글부터 남겨 보세요.</Notice>
        </div>
      )}
    </>
  );
}

export default function AlbumPage(props: Props) {
  return (
    <AppShell path="/library">
      <Link href="/library" className="mb-4 inline-flex min-h-11 items-center text-sm">← 내 책장</Link>
      <Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">앨범을 펼치는 중이에요…</p>}><Album {...props} /></Suspense>
    </AppShell>
  );
}
