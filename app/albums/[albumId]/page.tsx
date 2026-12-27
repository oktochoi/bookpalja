import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AppShell, Notice } from "@/components/app-shell";
import { BookCover } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import { PURPOSES } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "앨범" };

const toLibrary = <Button asChild variant="outline" className="h-12 px-6"><Link href="/library">내 책장으로</Link></Button>;
const formatDay = (day: string) =>
  new Intl.DateTimeFormat("ko", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(day));

async function Album({ params }: { params: Promise<{ albumId: string }> }) {
  const { albumId } = await params;
  // The same answer for "does not exist" and "not yours", so ids reveal nothing.
  const hidden = <Notice title="이 앨범을 볼 수 없어요." action={toLibrary}>초대받은 앨범이라면 방장에게 확인해 주세요.</Notice>;
  if (!z.uuid().safeParse(albumId).success) return hidden;

  const { supabase } = await requireUser(`/albums/${albumId}`);
  const [album, members] = await Promise.all([
    supabase.from("albums").select("title,purpose,cover_color,closes_on").eq("id", albumId).maybeSingle(),
    supabase.from("album_members").select("user_id", { count: "exact", head: true }).eq("album_id", albumId).eq("status", "approved"),
  ]);
  if (album.error || members.error) {
    console.error("album", album.error?.code ?? members.error?.code);
    return <Notice title="앨범을 불러오지 못했어요." action={toLibrary}>기록은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  if (!album.data) return hidden;

  const { title, purpose, cover_color, closes_on } = album.data;
  const people = members.count ?? 1;
  return (
    <>
      <div className="flex items-end gap-6 md:gap-10">
        <BookCover title={title} color={cover_color} className="w-28 shrink-0 md:w-52" />
        <div className="min-w-0 pb-1">
          <h1 className="break-keep text-2xl font-bold leading-tight [overflow-wrap:anywhere] md:text-4xl">{title}</h1>
          <p className="mt-3 break-keep text-muted-foreground">
            {[purpose && PURPOSES[purpose], people > 1 ? `함께한 사람 ${people}명` : "아직 나만 있어요", closes_on && `${formatDay(closes_on)}까지 기록`].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      <div className="mt-12 border-t">
        <Notice title="아직 첫 장면이 없어요.">사진 추가와 친구 초대는 지금 만들고 있어요. 준비되면 여기에서 바로 시작할 수 있어요.</Notice>
      </div>
    </>
  );
}

export default function AlbumPage({ params }: { params: Promise<{ albumId: string }> }) {
  return (
    <AppShell path="/library">
      <Link href="/library" className="mb-4 inline-flex min-h-11 items-center text-sm">← 내 책장</Link>
      <Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">앨범을 펼치는 중이에요…</p>}><Album params={params} /></Suspense>
    </AppShell>
  );
}
