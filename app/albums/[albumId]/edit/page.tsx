import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AlbumHidden, ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { displayFont } from "@/components/display-font";
import { AlbumForm } from "@/features/albums/album-form";
import { todayInKorea } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "앨범 꾸미기" };
type Params = Promise<{ albumId: string }>;

async function Edit({ params }: { params: Params }) {
  const { albumId } = await params;
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const { supabase, userId } = await requireUser(`/albums/${albumId}/edit`);
  const [album, styles] = await Promise.all([
    supabase.from("albums").select("title,purpose,cover_color,closes_on,owner_id").eq("id", albumId).maybeSingle(),
    supabase.rpc("album_cover_styles"),
  ]);
  const cover = styles.data ? await supabase.from("albums").select("cover_style,cover_layout,cover_photos,custom_category").eq("id", albumId).maybeSingle() : null;
  // Only a database without the SQL for covers may do without them: a form that does not
  // know the cover would save a plain one over it.
  const error = album.error ?? cover?.error ?? (styles.error?.code === "PGRST202" ? null : styles.error);
  if (error) {
    console.error("album edit", error.code, error.message);
    return <Notice title="앨범을 불러오지 못했어요." action={<ToLibrary />}>앨범은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>;
  }
  if (!album.data) return <AlbumHidden />;
  const { title, purpose, cover_color, closes_on, owner_id } = album.data;
  return (
    <>
      <Link href={`/albums/${albumId}`} className="inline-flex min-h-11 max-w-full items-center text-sm"><span className="truncate">← {title}</span></Link>
      <h1 className={`${displayFont.className} mb-6 mt-1 break-keep text-[28px] leading-snug lg:mb-8 lg:text-4xl`}>앨범 꾸미기</h1>
      {owner_id !== userId ? <p className="break-keep leading-relaxed">앨범을 만든 사람만 바꿀 수 있어요.</p> : (
        <AlbumForm
          today={todayInKorea()}
          styles={styles.data ?? []}
          album={{
            id: albumId, title, purpose, color: cover_color, closesOn: closes_on, custom: cover?.data?.custom_category ?? null,
            cover: { style: cover?.data?.cover_style ?? "classic", layout: cover?.data?.cover_layout ?? null, photos: cover?.data?.cover_photos ?? [] },
          }}
        />
      )}
    </>
  );
}

export default function EditAlbumPage({ params }: { params: Params }) {
  return <AppShell path="/library"><Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">앨범을 펼치는 중이에요…</p>}><Edit params={params} /></Suspense></AppShell>;
}
