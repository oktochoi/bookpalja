import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AlbumHidden, ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { BookCover } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import { MemoryCard } from "@/features/memories/memory-card";
import { PURPOSES } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";
import { formatDay } from "@/lib/memories";

export const metadata: Metadata = { title: "앨범" };

const PAGE = 30;
type Props = { params: Promise<{ albumId: string }>; searchParams: Promise<{ sort?: string; show?: string }> };

async function Album({ params, searchParams }: Props) {
  const [{ albumId }, { sort, show }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const oldestFirst = sort === "old";
  const count = Math.min(Math.max(Math.trunc(Number(show)) || PAGE, PAGE), 600);

  const { supabase } = await requireUser(`/albums/${albumId}`);
  const [album, members, feed] = await Promise.all([
    supabase.from("albums").select("title,purpose,cover_color,closes_on").eq("id", albumId).maybeSingle(),
    supabase.from("album_members").select("user_id", { count: "exact", head: true }).eq("album_id", albumId).eq("status", "approved"),
    supabase
      .from("memory_feed")
      .select("id,album_id,author_id,author_name,caption,occurred_on,visibility,revision,created_at,photos")
      .eq("album_id", albumId)
      .order("occurred_on", { ascending: oldestFirst, nullsFirst: false })
      .order("created_at", { ascending: oldestFirst })
      .limit(count + 1), // one extra tells whether there is more
  ]);
  const error = album.error ?? members.error ?? feed.error;
  if (error || !feed.data) {
    console.error("album", error?.code, error?.message);
    return <Notice title="앨범을 불러오지 못했어요." action={<ToLibrary />}>기록은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  if (!album.data) return <AlbumHidden />;

  const { title, purpose, cover_color, closes_on } = album.data;
  const people = members.count ?? 1;
  const memories = feed.data.slice(0, count);
  const address = (sorted: boolean, shown: number) => {
    const query = new URLSearchParams({ ...(sorted && { sort: "old" }), ...(shown > PAGE && { show: String(shown) }) }).toString();
    return `/albums/${albumId}${query && `?${query}`}`;
  };
  const addHref = `/albums/${albumId}/memories/new`;
  return (
    <>
      <div className="flex items-end gap-6 md:gap-10">
        <BookCover title={title} color={cover_color} className="w-28 shrink-0 md:w-48" />
        <div className="min-w-0 pb-1">
          <h1 className="break-keep text-2xl font-bold leading-tight [overflow-wrap:anywhere] md:text-4xl">{title}</h1>
          <p className="mt-3 break-keep text-sm text-muted-foreground md:text-base">
            {[purpose && PURPOSES[purpose], people > 1 ? `함께한 사람 ${people}명` : "아직 나만 있어요", closes_on && `${formatDay(closes_on)}까지 기록`].filter(Boolean).join(" · ")}
          </p>
          {memories.length > 0 && <Button asChild className="mt-6 hidden h-12 px-6 text-base font-bold md:inline-flex"><Link href={addHref}>사진 추가</Link></Button>}
        </div>
      </div>

      {memories.length ? (
        <section aria-label="추억" className="mt-10 border-t pb-20 md:pb-0">
          <div className="flex justify-end text-sm">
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
