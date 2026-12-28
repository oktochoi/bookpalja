import { displayFont } from "@/components/display-font";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AlbumHidden } from "@/components/album-hidden";
import { AppShell } from "@/components/app-shell";
import { FormLoading } from "@/components/loading";
import { NewMemoryForm } from "@/features/memories/new-memory-form";
import { todayInKorea } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";
import { myDefaults } from "@/lib/consent";

export const metadata: Metadata = { title: "추억 남기기" };
type Params = Promise<{ albumId: string }>;

async function Form({ params }: { params: Params }) {
  const { albumId } = await params;
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const { supabase, userId } = await requireUser(`/albums/${albumId}/memories/new`);
  const [{ data }, answers] = await Promise.all([supabase.from("albums").select("title").eq("id", albumId).maybeSingle(), myDefaults(supabase, albumId, userId)]);
  if (!data) return <AlbumHidden />;
  return (
    <>
      <Link href={`/albums/${albumId}`} className="inline-flex min-h-11 items-center text-sm [overflow-wrap:anywhere]">← {data.title}</Link>
      <h1 className={`${displayFont.className} mb-8 mt-2 break-keep text-[28px] leading-snug lg:text-4xl`}>어떤 순간을 기억하고 싶나요?</h1>
      <NewMemoryForm albumId={albumId} today={todayInKorea()} answers={answers} />
    </>
  );
}

export default function NewMemoryPage({ params }: { params: Params }) {
  return <AppShell path="/library" footer={false}><Suspense fallback={<FormLoading heading />}><Form params={params} /></Suspense></AppShell>;
}
