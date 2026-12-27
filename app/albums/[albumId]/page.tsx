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
import { MemoryCard } from "@/features/memories/memory-card";
import { BookCover } from "@/components/book-cover";
import { albumCovers } from "@/features/albums/covers";
import { photoAddresses } from "@/features/albums/photo-addresses";
import { purposeName } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";
import { MEMORY_COLUMNS, formatDay } from "@/lib/memories";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "앨범" };

const PAGE = 30;
type Props = { params: Promise<{ albumId: string }>; searchParams: Promise<{ sort?: string; show?: string; tab?: string }> };

async function Album({ params, searchParams }: Props) {
  const [{ albumId }, { sort, show, tab }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const oldestFirst = sort === "old";
  const count = Math.min(Math.max(Math.trunc(Number(show)) || PAGE, PAGE), 600);

  const { supabase, userId } = await requireUser(`/albums/${albumId}`);
  const [album, members, feed, books, shared, hidden, coverOf] = await Promise.all([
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
    supabase.from("memories").select("id").eq("album_id", albumId).eq("author_id", userId).eq("visibility", "private").limit(1000),
    albumCovers(supabase, albumId),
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
  const showBooks = tab === "books";
  const bookCount = (books.data?.length ?? 0) + (shared.data?.length ?? 0);
  const tabs = [["추억", `/albums/${albumId}`, !showBooks], [bookCount ? `책 ${bookCount}` : "책", `/albums/${albumId}?tab=books`, showBooks]] as const;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="flex min-w-0 max-w-full items-center gap-5 md:gap-7">
          <div aria-hidden className="w-[76px] shrink-0 md:w-24"><BookCover title={title} color={cover_color} style={cover.style} layout={cover.layout} photos={photoAddresses(cover.photos)} /></div>
          <div className="min-w-0">
            <h1 className="break-keep text-[28px] font-bold leading-tight [overflow-wrap:anywhere] lg:text-4xl">{title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-5">
              <Link href={friendsHref} className="inline-flex min-w-0 min-h-11 items-center gap-3 text-sm">
                <Avatars names={approved.map((id) => nameOf.get(id) ?? "?")} />
                <span className="break-keep text-muted-foreground">{[alone ? "아직 나만 있어요" : `${approved.length}명이 함께해요`, purposeName(purpose, cover.custom), closes_on && `${formatDay(closes_on)}까지 기록`].filter(Boolean).join(" · ")}</span>
              </Link>
              {isOwner && <Link href={`/albums/${albumId}/edit`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-primary"><Palette aria-hidden className="size-4" />앨범 꾸미기</Link>}
            </div>
          </div>
        </div>
        <div className="flex w-full gap-2 md:w-auto">
          {memories.length > 0 && <Button asChild size="lg" className="hidden md:inline-flex"><Link href={addHref}><ImagePlus />사진 추가</Link></Button>}
          <Button asChild variant="outline" size="lg" className="flex-1 bg-card px-5 md:flex-none"><Link href={friendsHref}><UserPlus />{!isOwner ? "함께하는 친구" : alone ? "친구 초대" : "친구 초대·관리"}</Link></Button>
          <Button asChild variant="outline" size="lg" className="flex-1 bg-card px-5 md:flex-none"><Link href={bookHref}><BookOpen />책 만들기</Link></Button>
        </div>
      </div>
      {requests > 0 && (
        <Link href={friendsHref} className="mt-6 flex min-h-14 items-center justify-between gap-4 rounded-[10px] bg-secondary px-5 font-bold text-primary"><span>참여 요청이 {requests}개 있어요</span><span aria-hidden>→</span></Link>
      )}

      {!!hidden.data?.length && (
        <section aria-label="나만 보기 기록" className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[10px] bg-card px-5 py-4">
          <p className="break-keep leading-relaxed">내 기록 {hidden.data.length}개는 ‘나만 보기’라서 친구에게 보이지 않고 책에도 넣을 수 없어요.</p>
          <ShareAllMine albumId={albumId} />
        </section>
      )}

      <nav aria-label="앨범 보기" className="mt-6 flex items-center gap-6 border-b">
        {tabs.map(([label, href, on]) => (
          <Link key={href} href={href} replace scroll={false} aria-current={on ? "page" : undefined} className={cn("-mb-px inline-flex min-h-12 items-center border-b-2 text-lg", on ? "border-foreground font-bold" : "border-transparent text-muted-foreground")}>{label}</Link>
        ))}
        {!showBooks && memories.length > 1 && <Link href={address(!oldestFirst, count)} replace scroll={false} className="ml-auto inline-flex min-h-11 items-center text-sm">{oldestFirst ? "오래된순" : "최신순"} ↕</Link>}
      </nav>

      {showBooks ? (
        books.error ? <p className="mt-6 text-muted-foreground">책을 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p> : bookCount ? (
          <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4 lg:grid-cols-5">
            {shared.data?.map((book) => <li key={book.id}><SharedCard book={book} /></li>)}
            {books.data?.map((book) => <li key={book.id}><BookCard book={book} /></li>)}
          </ul>
        ) : (
          <Notice title="아직 만든 책이 없어요." action={<Button asChild size="lg"><Link href={bookHref}>첫 책 만들기</Link></Button>}>모은 사진과 글을 A5 책으로 묶어 보세요.</Notice>
        )
      ) : memories.length ? (
        <section aria-label="추억" className="pb-20 pt-6 md:pb-0">
          <div className="grid items-start gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-3 lg:gap-x-8">
            {memories.map((memory, i) => <MemoryCard key={memory.id} memory={memory} eager={i < 3} />)}
          </div>
          {feed.data.length > count && (
            <div className="mt-12 text-center"><Button asChild variant="outline" size="lg" className="px-8"><Link href={address(oldestFirst, count + PAGE)} replace scroll={false}>더 보기</Link></Button></div>
          )}
          {isOwner && alone && !requests && (
            <div className="mt-14 flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-secondary p-6 md:p-8">
              <p className="break-keep text-lg font-bold leading-relaxed">친구 휴대폰에도 그날의 사진이 있을 거예요.</p>
              <Button asChild size="lg"><Link href={friendsHref}>친구에게 링크 보내기</Link></Button>
            </div>
          )}
          <div className="fixed inset-x-0 bottom-0 border-t bg-background px-5 pt-3 [padding-bottom:max(12px,env(safe-area-inset-bottom))] md:hidden">
            <Button asChild size="lg" className="w-full"><Link href={addHref}><ImagePlus />사진 추가</Link></Button>
          </div>
        </section>
      ) : (
        <Notice title="아직 첫 장면이 없어요." action={<Button asChild size="lg"><Link href={addHref}>첫 사진 추가하기</Link></Button>}>사진 한 장과 짧은 글부터 남겨 보세요.</Notice>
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
