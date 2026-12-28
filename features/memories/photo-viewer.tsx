"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { type ReactNode, type TouchEvent, useEffect, useEffectEvent, useRef, useSyncExternalStore } from "react";
import { Dialog } from "@/components/ui/dialog";
import { type Memory, formatDay } from "@/lib/memories";
import { cn } from "@/lib/utils";

/** The address keeps which photo is open, so that going back closes it. */
const KEY = "photo";
const address = (id: string | null) => {
  const query = new URLSearchParams(window.location.search);
  if (id) query.set(KEY, id);
  else query.delete(KEY);
  return `${window.location.pathname}${query.size ? `?${query}` : ""}`;
};

/**
 * Which photo is open. The address alone will not do: when news arrives just then, the
 * page is loaded again with the address it had before.
 */
let open: string | null = null;
/** A step in the history was made for it, so closing takes that step back. */
let stepped = false;
const watchers = new Set<() => void>();
const set = (id: string | null) => {
  open = id;
  if (!id) stepped = false;
  watchers.forEach((tell) => tell());
};
const watch = (tell: () => void) => {
  watchers.add(tell);
  return () => { watchers.delete(tell); };
};

/** A photo on the page that opens large in the PhotoViewer of the same page. */
export const Enlarge = ({ id, label, className, children }: { id: string; label: string; className?: string; children: ReactNode }) => (
  <button type="button" aria-label={label} onClick={() => { window.history.pushState({ viewer: true }, "", address(id)); stepped = true; set(id); }} className={cn("block cursor-zoom-in rounded-[2px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", className)}>
    {children}
  </button>
);

const round = "grid size-12 cursor-pointer place-items-center rounded-full bg-black/45 text-white hover:bg-black/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white [&>svg]:size-6";
const SWIPE_PX = 50;

/** The photos of these memories one by one, each with its day, who added it and what they wrote. */
export function PhotoViewer({ memories, userId, linked = true }: { memories: Memory[]; userId: string; /** Offer the way to the memory; not on its own page. */ linked?: boolean }) {
  const shownId = useSyncExternalStore(watch, () => open, () => null);
  useEffect(() => {
    const follow = () => set(new URLSearchParams(window.location.search).get(KEY));
    follow();
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, []);
  const photos = memories.flatMap((memory) => memory.photos.map((photo) => ({ photo, memory })));
  const at = photos.findIndex(({ photo }) => photo.id === shownId);
  const go = (by: number) => {
    const next = photos[at + by];
    if (!next) return;
    window.history.replaceState({ viewer: window.history.state?.viewer }, "", address(next.photo.id));
    set(next.photo.id);
  };
  // Opened by its address, there is no page of ours to go back to.
  const close = () => {
    if (stepped || window.history.state?.viewer) window.history.back();
    else window.history.replaceState(null, "", address(null));
    set(null);
  };

  const shown = at >= 0;
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "ArrowLeft") go(-1);
    if (event.key === "ArrowRight") go(1);
  });
  useEffect(() => {
    if (!shown) return;
    const hear = (event: KeyboardEvent) => press(event);
    window.addEventListener("keydown", hear);
    return () => window.removeEventListener("keydown", hear);
  }, [shown]);

  const from = useRef<{ x: number; y: number } | null>(null);
  const touch = (event: TouchEvent) => {
    // Two fingers, or a photo that is already zoomed in, are for looking closer.
    from.current = event.touches.length === 1 && (window.visualViewport?.scale ?? 1) < 1.05 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  };
  const lift = (event: TouchEvent) => {
    if (!from.current) return;
    const x = event.changedTouches[0].clientX - from.current.x;
    const y = event.changedTouches[0].clientY - from.current.y;
    from.current = null;
    if (Math.abs(x) > SWIPE_PX && Math.abs(x) > Math.abs(y) * 1.5) go(x < 0 ? 1 : -1);
  };

  if (!shown) return null;
  const { photo, memory } = photos[at];
  const day = formatDay(memory.occurred_on);
  const author = memory.author_name ?? "알 수 없음";
  return (
    <Dialog kind="full" label="사진 크게 보기" onClose={close} className="bg-[#17161a] text-white">
      <div className="flex h-full flex-col" onTouchStart={touch} onTouchEnd={lift}>
        <div className="flex items-center justify-between p-2 md:p-4">
          <p aria-live="polite" className="pl-3 text-sm tabular-nums">{at + 1} / {photos.length}</p>
          <button type="button" aria-label="닫기" onClick={close} className={round}><X /></button>
        </div>
        <div className="relative min-h-0 flex-1 md:px-20">
          {/* eslint-disable-next-line @next/next/no-img-element -- private photo */}
          <img key={photo.id} src={`/api/photos/${photo.id}/view`} width={photo.width} height={photo.height} alt={`${author}의 사진, ${day}`} className="size-full object-contain" />
          {at > 0 && <button type="button" aria-label="이전 사진" onClick={() => go(-1)} className={cn(round, "absolute left-2 top-1/2 -translate-y-1/2 md:left-4")}><ChevronLeft /></button>}
          {at < photos.length - 1 && <button type="button" aria-label="다음 사진" onClick={() => go(1)} className={cn(round, "absolute right-2 top-1/2 -translate-y-1/2 md:right-4")}><ChevronRight /></button>}
        </div>
        <div className="mx-auto w-full max-w-3xl px-5 pt-4 [padding-bottom:max(20px,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-4 text-sm">
            <p>{day} · {author}</p>
            {linked && <Link href={`/albums/${memory.album_id}/memories/${memory.id}`} className="inline-flex min-h-11 shrink-0 items-center font-bold underline underline-offset-4">{memory.author_id === userId ? "수정·삭제" : "기록 보기"}</Link>}
          </div>
          {memory.caption && <p className="max-h-[22dvh] overflow-y-auto whitespace-pre-line break-keep leading-relaxed [overflow-wrap:anywhere]">{memory.caption}</p>}
        </div>
        {/* The ones on either side are there before they are asked for. */}
        {[at - 1, at + 1].map((n) => photos[n] && (
          // eslint-disable-next-line @next/next/no-img-element -- private photo
          <img key={photos[n].photo.id} src={`/api/photos/${photos[n].photo.id}/view`} alt="" hidden />
        ))}
      </div>
    </Dialog>
  );
}
