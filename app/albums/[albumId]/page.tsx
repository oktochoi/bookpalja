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
import { DayList } from "@/features/memories/day-list";
import { PhotoViewer } from "@/features/memories/photo-viewer";
import { SeeAlbum } from "@/features/albums/see-album";
import { BookCover } from "@/components/book-cover";
import { AlbumLoading, bookGrid } from "@/components/loading";
import { albumCovers } from "@/features/albums/covers";
import { photoAddresses } from "@/features/albums/photo-addresses";
import { purposeName } from "@/lib/albums";
import { PrintAsks } from "@/features/friends/consent-tools";
import { NewsAboutPeople } from "@/features/friends/news-about-people";
import { requireUser } from "@/lib/auth/user";
import { myDefaults } from "@/lib/consent";
import { MEMORY_COLUMNS, formatDay, formatPeriod } from "@/lib/memories";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "앨범" };

const PAGE = 30;
type Props = { params: Promise<{ albumId: string }>; searchParams: Promise<{ tab?: string; sort?: string; show?: string }> };

async function Album({ params, searchParams }: Props) {
  const [{ albumId }, { tab, sort, show }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const onBooks = tab === "books";
  const oldestFirst = sort === "old";
  const count = Math.min(Math.max(Math.trunc(Number(show)) || PAGE, PAGE), 600);

  const { supabase, userId } = await requireUser(`/albums/${albumId}`);
  const [album, members, feed, books, shared, hidden, coverOf, answers, asks, all, photoCount, first, last] = await Promise.all([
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
    supabase.from("memories").select("id", { count: "exact", head: true }).eq("album_id", albumId),
    supabase.from("memory_assets").select("asset_id", { count: "exact", head: true }).eq("album_id", albumId),
    supabase.from("memories").select("occurred_on").eq("album_id", albumId).not("occurred_on", "is", null).order("occurred_on", { ascending: true }).limit(1),
    supabase.from("memories").select("occurred_on").eq("album_id", albumId).not("occurred_on", "is", null).order("occurred_on", { ascending: false }).limit(1),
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
  const [from, to] = [first.data?.[0]?.occurred_on, last.data?.[0]?.occurred_on];
  const period = from && to && formatPeriod(from, to);
  const facts = [!!photoCount.count && `사진 ${photoCount.count}장`, !!all.count && `기록 ${all.count}개`].filter(Boolean);
  const tabs = [
    { name: "추억 모음", count: all.count ?? 0, href: address(oldestFirst, count), on: !onBooks },
    { name: "우리의 책", count: bookCount, href: `/albums/${albumId}?tab=books`, on: onBooks },
  ];
  return (
    <>
      <NewsAboutPeople userId={userId} />
      <SeeAlbum albumId={albumId} latest={memories.map(({ id }) => id).join()} />
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="flex min-w-0 max-w-full items-center gap-5 md:gap-7">
          <div aria-hidden className="w-[76px] shrink-0 md:w-24"><BookCover title={title} color={cover_color} style={cover.style} layout={cover.layout} photos={photoAddresses(cover.photos)} /></div>
          <div className="min-w-0">
            <h1 className="break-keep text-[28px] font-bold leading-tight [overflow-wrap:anywhere] lg:text-4xl">{title}</h1>
            {facts.length > 0 && <p className="mt-2 break-keep">{period && <>{period}<span className="max-md:hidden"> · </span></>}<span className="max-md:block">{facts.join(" · ")}</span></p>}
            <div className="mt-1 flex flex-wrap items-center gap-x-5">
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
          <Button asChild variant="outline" size="lg" className="bg-card px-5 max-md:w-full"><Link href={friendsHref}><UserPlus />{!isOwner ? "함께하는 사람" : alone ? "멤버 초대" : "멤버 초대·관리"}</Link></Button>
          <Button asChild size="lg" className="px-6 max-md:hidden"><Link href={bookHref}><BookOpen />책 만들기</Link></Button>
        </div>
      </div>

      {!!asks.data?.length && <PrintAsks albumId={albumId} asks={asks.data} />}

      <nav aria-label="앨범" className="mt-8 flex gap-6 border-b lg:mt-10">
        {tabs.map(({ name, count, href, on }) => (
          <Link key={name} href={href} scroll={false} aria-current={on ? "page" : undefined} className={cn("-mb-px inline-flex min-h-12 items-center gap-1.5 border-b-2 text-lg", on ? "border-primary font-bold text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {name}{count > 0 && <span className="text-sm font-normal tabular-nums">{count}</span>}
          </Link>
        ))}
      </nav>

      {onBooks ? (
        <section aria-label="우리의 책" className="mt-8">
          {books.error ? <p className="text-muted-foreground">책을 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p> : bookCount ? (
            <ul className={bookGrid}>
              {shared.data?.map((book) => <li key={book.id}><SharedCard book={book} /></li>)}
              {books.data?.map((book) => <li key={book.id}><BookCard book={book} /></li>)}
            </ul>
          ) : (
            <div className="py-10 text-center">
              <p className="text-muted-foreground">아직 만든 책이 없어요.</p>
              <Button asChild size="lg" className="mt-5 px-6"><Link href={bookHref}><BookOpen />첫 책 만들기</Link></Button>
            </div>
          )}
        </section>
      ) : (
        <section aria-label="추억 모음">
          {memories.length > 0 && (
            <div className="mt-4 flex min-h-12 flex-wrap items-center justify-end gap-x-5 gap-y-2">
              {memories.length > 1 && <Link href={address(!oldestFirst, count)} replace scroll={false} className="mr-auto inline-flex min-h-11 items-center text-sm">{oldestFirst ? "오래된순" : "최신순"} ↕</Link>}
              <Shutter className="bg-card px-5 max-md:[@media(pointer:coarse)]:hidden" />
              <Button asChild variant="outline" size="lg" className="bg-card px-5 max-md:hidden"><Link href={addHref}><ImagePlus />사진 추가</Link></Button>
            </div>
          )}
          {!!hidden.data?.length && (
            <div className="flex flex-wrap items-center gap-x-4 text-sm">
              <p className="break-keep text-muted-foreground">내 기록 {hidden.data.length}개는 아직 함께 쓰지 않아요.</p>
              <ShareAllMine albumId={albumId} />
            </div>
          )}
          {memories.length ? (
            <>
              <DayList memories={memories} />
              {feed.data.length > count && (
                <div className="mt-6 text-center"><Button asChild variant="outline" size="lg" className="px-8"><Link href={address(oldestFirst, count + PAGE)} replace scroll={false}>더 보기</Link></Button></div>
              )}
              <PhotoViewer memories={memories} userId={userId} />
            </>
          ) : (
            <div className="py-10 text-center">
              <p className="text-muted-foreground">아직 기록이 없어요.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Shutter className="bg-card px-6" />
                <Button asChild size="lg" className="px-6"><Link href={addHref}><ImagePlus />첫 사진 추가하기</Link></Button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Empty tabs ask for the first one themselves. */}
      {(onBooks ? bookCount : memories.length) > 0 && (
        <div className="sticky bottom-0 z-10 -mx-5 mt-10 flex gap-2 border-t bg-background px-5 pt-3 [padding-bottom:max(12px,env(safe-area-inset-bottom))] md:hidden">
          <Shutter picture className="w-12 shrink-0 bg-card px-0" />
          <Button asChild variant={onBooks ? "outline" : "default"} size="lg" className={cn("flex-1 px-3", onBooks && "bg-card")}><Link href={addHref}><ImagePlus />사진 추가</Link></Button>
          <Button asChild variant={onBooks ? "default" : "outline"} size="lg" className={cn("flex-1 px-3", !onBooks && "bg-card")}><Link href={bookHref}><BookOpen />책 만들기</Link></Button>
        </div>
      )}
      <ShotLayer key="shot" albumId={albumId} answers={answers} />
    </>
  );
}

export default function AlbumPage(props: Props) {
  return (
    <AppShell path="/library">
      <Link href="/library" className="mb-4 inline-flex min-h-11 items-center text-sm">← 내 책장</Link>
      <Suspense fallback={<AlbumLoading />}><Album {...props} /></Suspense>
    </AppShell>
  );
}
