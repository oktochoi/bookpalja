import { BookOpen, ImagePlus, Palette, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AlbumHidden, ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { Avatars } from "@/components/avatars";
import { Button } from "@/components/ui/button";
import { ShareAllMine } from "@/features/friends/member-actions";
import { BookCard, SharedCard, SHELF_COLUMNS } from "@/features/books/book-shelf";
import { ShotLayer, Shutter } from "@/features/memories/camera";
import { MemoryCard } from "@/features/memories/memory-card";
import { BookCover } from "@/components/book-cover";
import { AlbumLoading, bookGrid } from "@/components/loading";
import { albumCovers } from "@/features/albums/covers";
import { photoAddresses } from "@/features/albums/photo-addresses";
import { purposeName } from "@/lib/albums";
import { PrintAsks } from "@/features/friends/consent-tools";
import { NewsAboutPeople } from "@/features/friends/news-about-people";
import { requireUser } from "@/lib/auth/user";
import { myDefaults } from "@/lib/consent";
import { MEMORY_COLUMNS, formatDay } from "@/lib/memories";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "앨범" };

const PAGE = 30;
type Props = { params: Promise<{ albumId: string }>; searchParams: Promise<{ sort?: string; show?: string }> };

async function Album({ params, searchParams }: Props) {
  const [{ albumId }, { sort, show }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const oldestFirst = sort === "old";
  const count = Math.min(Math.max(Math.trunc(Number(show)) || PAGE, PAGE), 600);

  const { supabase, userId } = await requireUser(`/albums/${albumId}`);
  const [album, members, feed, books, shared, hidden, coverOf, answers, asks] = await Promise.all([
    supabase.from("albums").select("title,purpose,cover_color,closes_on,owner_id").eq("id", albumId).maybeSingle(),
    supabase.from("album_members").select("user_id,status").eq("album_id", albumId).in("status", ["pending", "approved"]).order("created_at", { ascending: true }),
    supabase
      .from("memory_feed")
      .select(MEMORY_COLUMNS)
      .eq("album_id", albumId)
      .order("occurred_on", { ascending: oldestFirst, nullsFirst: false })
      .order("created_at", { ascending: oldestFirst })
      .limit(count + 1), // one extra tells whether there is more
    supabase.from("book_shelf").select(SHELF_COLUMNS).eq("album_id", albumId).order("created_at", { ascending: false }).limit(50),
    supabase.rpc("shared_shelf", { only_album: albumId }),
    supabase.from("memories").select("id").eq("album_id", albumId).eq("author_id", userId).eq("digital_consent", false).limit(1000),
    albumCovers(supabase, albumId),
    myDefaults(supabase, albumId, userId),
    supabase.rpc("asked_of_me", { target_album: albumId }),
  ]);
  const error = album.error ?? members.error ?? feed.error;
  if (error || !feed.data) {
    console.error("album", error?.code, error?.message);
    return <Notice title="앨범을 불러오지 못했어요." action={<ToLibrary />}>기록은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  if (!album.data) return <AlbumHidden />;
  if (shared.error) console.error("shared books", shared.error.code, shared.error.message);
  if (books.error) console.error("books", books.error.code, books.error.message);

  const { title, purpose, cover_color, closes_on, owner_id } = album.data;
  const cover = coverOf(albumId);
  const isOwner = owner_id === userId;
  const approved = members.data?.filter((member) => member.status === "approved").map((member) => member.user_id) ?? [];
  const profiles = await supabase.from("profiles").select("id,display_name").in("id", approved);
  const nameOf = new Map(profiles.data?.map((profile) => [profile.id, profile.display_name]));
  const alone = approved.length <= 1;
  // Friends see only their own row while it is pending, so this counts for the owner.
  const requests = isOwner ? (members.data?.length ?? 0) - approved.length : 0;
  const memories = feed.data.slice(0, count);
  const address = (sorted: boolean, shown: number) => {
    const query = new URLSearchParams({ ...(sorted && { sort: "old" }), ...(shown > PAGE && { show: String(shown) }) }).toString();
    return `/albums/${albumId}${query && `?${query}`}`;
  };
  const addHref = `/albums/${albumId}/memories/new`;
  const bookHref = `/albums/${albumId}/books/new`;
  const friendsHref = `/albums/${albumId}/friends`;
  const bookCount = (books.data?.length ?? 0) + (shared.data?.length ?? 0);
  return (
    <>
      <NewsAboutPeople userId={userId} />
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="flex min-w-0 max-w-full items-center gap-5 md:gap-7">
          <div aria-hidden className="w-[76px] shrink-0 md:w-24"><BookCover title={title} color={cover_color} style={cover.style} layout={cover.layout} photos={photoAddresses(cover.photos)} /></div>
          <div className="min-w-0">
            <h1 className="break-keep text-[28px] font-bold leading-tight [overflow-wrap:anywhere] lg:text-4xl">{title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-5">
              <div className="inline-flex min-h-11 min-w-0 items-center gap-3 text-sm">
                <Avatars names={approved.map((id) => nameOf.get(id) ?? "?")} />
                <span className="break-keep text-muted-foreground">{[alone ? "아직 나만 있어요" : `${approved.length}명이 함께해요`, purposeName(purpose, cover.custom), closes_on && `${formatDay(closes_on)}까지 기록`].filter(Boolean).join(" · ")}</span>
              </div>
              {requests > 0 && <Link href={friendsHref} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-primary"><span aria-hidden className="size-2 rounded-full bg-primary" />참여 요청 {requests}개</Link>}
              {isOwner && <Link href={`/albums/${albumId}/edit`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-primary"><Palette aria-hidden className="size-4" />앨범 꾸미기</Link>}
            </div>
          </div>
        </div>
        <div className="flex w-full gap-2 md:w-auto">
          <Button asChild variant="outline" size="lg" className="bg-card px-5 max-md:w-full"><Link href={friendsHref}><UserPlus />{!isOwner ? "함께하는 친구" : alone ? "친구 초대" : "친구 초대·관리"}</Link></Button>
          {/* An empty shelf offers the first book itself, and phones have this below. */}
          {bookCount > 0 && <Button asChild size="lg" className="px-6 max-md:hidden"><Link href={bookHref}><BookOpen />책 만들기</Link></Button>}
        </div>
      </div>

      {!!asks.data?.length && <PrintAsks albumId={albumId} asks={asks.data} />}

      <section aria-labelledby="books" className="mt-10 lg:mt-14">
        <h2 id="books" className="text-xl font-bold lg:text-2xl">책{bookCount > 0 && ` ${bookCount}`}</h2>
        {books.error ? <p className="mt-4 text-muted-foreground">책을 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p> : bookCount ? (
          <ul className={`${bookGrid} mt-6`}>
            {shared.data?.map((book) => <li key={book.id}><SharedCard book={book} /></li>)}
            {books.data?.map((book) => <li key={book.id}><BookCard book={book} /></li>)}
          </ul>
        ) : (
          <div className="mt-5 grid items-center gap-7 rounded-2xl bg-secondary px-6 py-8 md:grid-cols-2 md:px-12 md:py-10">
            <div className="max-md:text-center">
              <p className="break-keep text-2xl font-bold leading-snug lg:text-[32px]">아직 만든 책이 없어요.</p>
              <Button asChild size="xl" className="mt-6"><Link href={bookHref}><BookOpen />첫 책 만들기</Link></Button>
            </div>
            <BlankBook />
          </div>
        )}
      </section>

      <section aria-labelledby="memories" className="mt-14 border-t pt-8 lg:mt-20">
        <div className="flex min-h-12 flex-wrap items-center gap-x-5 gap-y-2">
          <h2 id="memories" className="mr-auto text-xl font-bold lg:text-2xl">사진과 글</h2>
          {memories.length > 1 && <Link href={address(!oldestFirst, count)} replace scroll={false} className="inline-flex min-h-11 items-center text-sm">{oldestFirst ? "오래된순" : "최신순"} ↕</Link>}
          {memories.length > 0 && <Shutter className={cn("bg-card px-5", bookCount > 0 && "max-md:[@media(pointer:coarse)]:hidden")} />}
          {memories.length > 0 && <Button asChild variant="outline" size="lg" className={cn("bg-card px-5", bookCount > 0 && "max-md:hidden")}><Link href={addHref}><ImagePlus />사진 추가</Link></Button>}
        </div>
        {!!hidden.data?.length && (
          <div className="flex flex-wrap items-center gap-x-4 text-sm">
            <p className="break-keep text-muted-foreground">내 기록 {hidden.data.length}개는 아직 함께 쓰지 않아요.</p>
            <ShareAllMine albumId={albumId} />
          </div>
        )}
        {memories.length ? (
          <>
            <div className="mt-6 grid items-start gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-3 lg:gap-x-8">
              {memories.map((memory, i) => <MemoryCard key={memory.id} memory={memory} eager={i < 3} />)}
            </div>
            {feed.data.length > count && (
              <div className="mt-12 text-center"><Button asChild variant="outline" size="lg" className="px-8"><Link href={address(oldestFirst, count + PAGE)} replace scroll={false}>더 보기</Link></Button></div>
            )}
          </>
        ) : (
          <div className="py-10 text-center">
            <p className="text-muted-foreground">아직 기록이 없어요.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Shutter className="bg-card px-6" />
              <Button asChild variant="outline" size="lg" className="bg-card px-6"><Link href={addHref}><ImagePlus />첫 사진 추가하기</Link></Button>
            </div>
          </div>
        )}
      </section>

      {/* Until there is a book, its own place above asks for it. */}
      {bookCount > 0 && (
        <div className="sticky bottom-0 z-10 -mx-5 mt-10 flex gap-2 border-t bg-background px-5 pt-3 [padding-bottom:max(12px,env(safe-area-inset-bottom))] md:hidden">
          <Shutter picture className="w-12 shrink-0 bg-card px-0" />
          <Button asChild variant="outline" size="lg" className="flex-1 bg-card px-3"><Link href={addHref}><ImagePlus />사진 추가</Link></Button>
          <Button asChild size="lg" className="flex-[1.4] px-3"><Link href={bookHref}><BookOpen />책 만들기</Link></Button>
        </div>
      )}
      <ShotLayer key="shot" albumId={albumId} answers={answers} />
    </>
  );
}

/** An open A5 book with nothing in it yet. */
const BlankBook = () => (
  <div aria-hidden className="mx-auto grid w-full max-w-[320px] grid-cols-2 rounded-[3px] bg-white shadow-[0_24px_40px_-20px_rgb(39_37_45/0.5)] [aspect-ratio:296/210] max-md:max-w-[180px]">
    <span className="border-r bg-gradient-to-l from-black/[0.06] to-transparent to-20% p-[12%]"><span className="block h-full rounded-[2px] border-2 border-dashed border-primary/25" /></span>
    <span className="grid grid-rows-[3fr_2fr] gap-[8%] bg-gradient-to-r from-black/[0.06] to-transparent to-20% p-[12%]"><span className="block rounded-[2px] border-2 border-dashed border-primary/25" /><span className="block rounded-[2px] border-2 border-dashed border-primary/25" /></span>
  </div>
);

export default function AlbumPage(props: Props) {
  return (
    <AppShell path="/library">
      <Link href="/library" className="mb-4 inline-flex min-h-11 items-center text-sm">← 내 책장</Link>
      <Suspense fallback={<AlbumLoading />}><Album {...props} /></Suspense>
    </AppShell>
  );
}
