import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppShell, Notice } from "@/components/app-shell";
import { BookCover } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import { PURPOSES } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "내 책장" };

const grid = "mt-10 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-10";
const newAlbum = <Button asChild className="h-12 px-6 text-base font-bold"><Link href="/albums/new">새 앨범 만들기</Link></Button>;

async function Shelf() {
  const { supabase, userId } = await requireUser("/library");
  const { data, error } = await supabase
    .from("albums")
    .select("id,title,purpose,cover_color,owner_id")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error("library", error.code, error.message);
    return <Notice title="책장을 불러오지 못했어요." action={<Button asChild className="h-12 px-6"><a href="/library">다시 불러오기</a></Button>}>앨범은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  if (!data.length) return <Notice title="아직 책장이 비어 있어요." action={newAlbum}>함께한 사람들과 추억을 모을 첫 앨범을 만들어 보세요.</Notice>;
  return (
    <ul className={grid}>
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
  );
}

function ShelfSkeleton() {
  return (
    <div role="status" className={grid}>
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
        <Link href="/albums/new" className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">+ 새 앨범</Link>
      </div>
      <Suspense fallback={<ShelfSkeleton />}><Shelf /></Suspense>
    </AppShell>
  );
}
