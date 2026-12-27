import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AlbumWireframe } from "@/features/wireframes/album";
import { BookEditorWireframe } from "@/features/wireframes/book-editor";
import { LandingWireframe } from "@/features/wireframes/landing";
import { MemoryNewWireframe } from "@/features/wireframes/memory-new";
import { isScreenId, resolveState, screens, wireframeHref } from "@/features/wireframes/screens";

type Props = {
  params: Promise<{ screen: string }>;
  searchParams: Promise<{ state?: string | string[] }>;
};

async function Wireframe({ params, searchParams }: Props) {
  const { screen } = await params;
  if (!isScreenId(screen)) notFound();
  const state = resolveState(screen, (await searchParams).state);
  const View = {
    landing: LandingWireframe,
    album: AlbumWireframe,
    "memory-new": MemoryNewWireframe,
    "book-editor": BookEditorWireframe,
  }[screen];
  return (
    <>
      <nav aria-label="와이어프레임 검토" className="flex h-[49px] items-center gap-4 overflow-x-auto whitespace-nowrap border-b-4 border-double border-neutral-400 bg-neutral-100 px-4 text-xs">
        <Link href="/lab/wireframes" className="font-bold">목록</Link>
        <span>{screens[screen].code} 예시</span>
        {Object.entries(screens[screen].states).map(([id, name]) => (
          <Link key={id} href={wireframeHref(screen, id)} aria-current={id === state ? "page" : undefined} className="py-3 aria-[current]:font-bold aria-[current]:underline">{name}</Link>
        ))}
      </nav>
      <View key={state} state={state} />
    </>
  );
}

export default function WireframePage(props: Props) {
  return (
    <Suspense fallback={<p className="p-5">불러오는 중…</p>}>
      <Wireframe {...props} />
    </Suspense>
  );
}
