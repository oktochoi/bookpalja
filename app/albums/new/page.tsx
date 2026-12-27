import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { NewAlbumForm } from "@/features/albums/new-album-form";
import { todayInKorea } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "새 앨범" };

async function Form() {
  await requireUser("/albums/new");
  return <NewAlbumForm id={randomUUID()} today={todayInKorea()} />;
}

export default function NewAlbumPage() {
  return (
    <AppShell path="/albums/new">
      <Link href="/library" className="inline-flex min-h-11 items-center text-sm">← 내 책장</Link>
      <h1 className="mt-2 break-keep text-[28px] font-bold leading-tight lg:text-4xl">어떤 추억을 모을까요?</h1>
      <p className="mb-10 mt-3 text-muted-foreground">함께 기록할 공간을 만들어요.</p>
      <Suspense fallback={<div className="h-96" />}><Form /></Suspense>
    </AppShell>
  );
}
