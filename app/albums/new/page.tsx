import { PageTitle } from "@/components/page-title";
import { BackLink } from "@/components/ui/text-link";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { FormLoading } from "@/components/loading";
import { AlbumForm } from "@/features/albums/album-form";
import { todayInKorea } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "새 앨범" };

async function Form() {
  const { supabase, isGuest } = await requireUser("/albums/new");
  if (isGuest) return <p className="max-w-[480px] break-keep leading-relaxed">앨범을 만들려면 계정이 필요해요. <Link href="/account" className="font-bold text-primary underline underline-offset-4">계정 만들기</Link>를 마치면 지금까지 남긴 기록도 그대로 이어져요.</p>;
  const { data: styles, error } = await supabase.rpc("album_cover_styles");
  // Without its SQL only what the database can hold is offered.
  if (error) console.error("cover styles", error.code, error.message);
  return <AlbumForm today={todayInKorea()} styles={styles ?? []} />;
}

export default function NewAlbumPage() {
  return (
    <AppShell path="/albums/new">
      <BackLink href="/library">내 책장</BackLink>
      <PageTitle className="mb-6 lg:mb-8">새로운 앨범</PageTitle>
      <Suspense fallback={<FormLoading />}><Form /></Suspense>
    </AppShell>
  );
}
