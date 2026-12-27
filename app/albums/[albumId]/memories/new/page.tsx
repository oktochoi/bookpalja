import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AlbumHidden } from "@/components/album-hidden";
import { AppShell } from "@/components/app-shell";
import { NewMemoryForm } from "@/features/memories/new-memory-form";
import { todayInKorea } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "추억 남기기" };
type Params = Promise<{ albumId: string }>;

async function Form({ params }: { params: Params }) {
  const { albumId } = await params;
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const { supabase, userId } = await requireUser(`/albums/${albumId}/memories/new`);
  const [{ data }, members] = await Promise.all([
    supabase.from("albums").select("title,owner_id").eq("id", albumId).maybeSingle(),
    supabase.from("album_members").select("user_id", { count: "exact", head: true }).eq("album_id", albumId).eq("status", "approved"),
  ]);
  if (!data) return <AlbumHidden />;
  return (
    <>
      <Link href={`/albums/${albumId}`} className="inline-flex min-h-11 items-center text-sm [overflow-wrap:anywhere]">← {data.title}</Link>
      <h1 className="mb-8 mt-2 break-keep text-[28px] font-bold leading-tight lg:text-4xl">어떤 순간을 기억하고 싶나요?</h1>
      <NewMemoryForm albumId={albumId} today={todayInKorea()} hasFriends={members.count !== 1} askConsent={data.owner_id !== userId} />
    </>
  );
}

export default function NewMemoryPage({ params }: { params: Params }) {
  return <AppShell path="/library"><Suspense fallback={<div className="h-96" />}><Form params={params} /></Suspense></AppShell>;
}
