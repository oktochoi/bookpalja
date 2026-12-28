import { PageTitle } from "@/components/page-title";
import { BackLink } from "@/components/ui/text-link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { AlbumHidden } from "@/components/album-hidden";
import { AppShell } from "@/components/app-shell";
import { FormLoading } from "@/components/loading";
import { NewMemoryForm } from "@/features/memories/new-memory-form";
import { todayInKorea } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";
import { myDefaults } from "@/lib/consent";

export const metadata: Metadata = { title: "기록 남기기" };
type Params = Promise<{ albumId: string }>;

async function Form({ params }: { params: Params }) {
  const { albumId } = await params;
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const { supabase, userId } = await requireUser(`/albums/${albumId}/memories/new`);
  const [{ data }, answers, last] = await Promise.all([supabase.from("albums").select("title").eq("id", albumId).maybeSingle(), myDefaults(supabase, albumId, userId),
    supabase.from("memory_feed").select("occurred_on").eq("album_id", albumId).not("occurred_on", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle()]);
  if (!data) return <AlbumHidden />;
  return (
    <>
      <BackLink href={`/albums/${albumId}`}>{data.title}</BackLink>
      <PageTitle className="mb-8">기록 남기기</PageTitle>
      <NewMemoryForm albumId={albumId} today={todayInKorea()} lastDay={last.data?.occurred_on ?? null} answers={answers} />
    </>
  );
}

export default function NewMemoryPage({ params }: { params: Params }) {
  return <AppShell path="/library" footer={false}><Suspense fallback={<FormLoading heading />}><Form params={params} /></Suspense></AppShell>;
}
