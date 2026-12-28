import { BackLink } from "@/components/ui/text-link";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { FormLoading } from "@/components/loading";
import { MemoryText, OwnMemoryText } from "@/features/memories/memory-owner-tools";
import { PhotoImage } from "@/features/memories/photo";
import { Enlarge, PhotoViewer } from "@/features/memories/photo-viewer";
import { requireUser } from "@/lib/auth/user";
import { MEMORY_COLUMNS } from "@/lib/memories";

export const metadata: Metadata = { title: "기록" };
type Params = Promise<{ albumId: string; memoryId: string }>;
const paramsSchema = z.object({ albumId: z.uuid(), memoryId: z.uuid() });

async function Detail({ params }: { params: Params }) {
  const input = paramsSchema.safeParse(await params);
  if (!input.success) return <Notice title="이 기록을 볼 수 없어요." action={<ToLibrary />} />;
  const { albumId, memoryId } = input.data;
  const { supabase, userId } = await requireUser(`/albums/${albumId}/memories/${memoryId}`);
  const { data: memory, error } = await supabase
    .from("memory_feed")
    .select(MEMORY_COLUMNS)
    .eq("id", memoryId)
    .eq("album_id", albumId)
    .maybeSingle();
  if (error) console.error("memory", error.code);
  if (!memory) {
    const toAlbum = <Button asChild variant="outline" size="lg"><Link href={`/albums/${albumId}`}>앨범으로</Link></Button>;
    return error
      ? <Notice title="기록을 불러오지 못했어요." action={toAlbum}>기록은 그대로 있어요. 잠시 후 다시 시도해 주세요.</Notice>
      : <Notice title="이 기록을 볼 수 없어요." action={toAlbum}>지워졌거나 나에게 공개되지 않은 기록이에요.</Notice>;
  }
  // Fails before the SQL that keeps it; then it is not asked about.
  const gift = memory.author_id === userId ? (await supabase.from("memories").select("gift_consent").eq("id", memoryId).maybeSingle()).data : null;
  const words = memory.author_id === userId ? <OwnMemoryText key={memory.revision} memory={memory} gift={gift ? (gift.gift_consent ?? memory.digital_consent) : undefined} /> : <MemoryText memory={memory} />;
  return (
    <>
      <BackLink href={`/albums/${albumId}`}>앨범으로</BackLink>
      {memory.photos.length ? (
        <div className="grid gap-8 md:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] md:gap-14">
          <div className="space-y-4">
            {memory.photos.map((photo, i) => (
              <Enlarge key={photo.id} id={photo.id} label={`사진 ${i + 1} 크게 보기`} className="mx-auto w-fit max-w-full">
                <PhotoImage photo={photo} size="view" eager={i === 0} alt={`${memory.author_name ?? ""}의 사진 ${i + 1}`.trim()} className="h-auto max-h-[85dvh] w-auto max-w-full" />
              </Enlarge>
            ))}
          </div>
          <div className="md:sticky md:top-8 md:self-start">{words}</div>
          <PhotoViewer memories={[memory]} userId={userId} linked={false} />
        </div>
      ) : (
        <div className="mx-auto max-w-xl bg-card px-6 py-10 md:px-12 md:py-14">{words}</div>
      )}
    </>
  );
}

export default function MemoryPage({ params }: { params: Params }) {
  return (
    <AppShell path="/library">
      <Suspense fallback={<FormLoading heading />}><Detail params={params} /></Suspense>
    </AppShell>
  );
}
