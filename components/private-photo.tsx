"use client";

import { X } from "lucide-react";
import { type ComponentProps, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** One try is made without asking; after that the photo waits here for the button of PhotoTrouble. */
const SOON_MS = 1500;
let waiting: ReadonlySet<() => void> = new Set();
const NONE: ReadonlySet<() => void> = new Set();
const watchers = new Set<() => void>();
const change = (next: Set<() => void>) => { waiting = next; watchers.forEach((tell) => tell()); };
const watch = (tell: () => void) => {
  watchers.add(tell);
  return () => { watchers.delete(tell); };
};
const nothing = () => () => {};

/** `round`: goes into the key of the picture, which asks for it anew. */
function useTries() {
  const [{ broken, round }, set] = useState({ broken: false, round: 0 });
  // A photo can fail before the page is ready to hear of it.
  const early = useSyncExternalStore(nothing, () => false, () => true);
  const [hydrated] = useState(early);
  const fail = useCallback(() => set((now) => (now.broken ? now : { ...now, broken: true })), []);
  const again = useCallback(() => set((now) => ({ broken: false, round: now.round + 1 })), []);
  useEffect(() => {
    if (!broken) return;
    if (!round) {
      const timer = setTimeout(again, SOON_MS);
      return () => clearTimeout(timer);
    }
    change(new Set(waiting).add(again));
    return () => change(new Set([...waiting].filter((one) => one !== again)));
  }, [broken, round, again]);
  return { broken, round, fail, again, hydrated };
}

const MOUNTAIN = "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5h.01M3 3l18 18";
const icon = `<path d="${MOUNTAIN}" fill="none" stroke="#6d6870" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`;
/** As large as the photo, so that everything around it keeps its place. */
function emptyPlace(w: number, h: number) {
  const size = Math.min(w, h) * 0.22;
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#ebe4d8"/><svg x="${(w - size) / 2}" y="${(h - size) / 2}" width="${size}" height="${size}" viewBox="0 0 24 24">${icon}</svg></svg>`)}`;
}

type Img = Omit<ComponentProps<"img">, "src" | "onError"> & { src: string; /** With its own button, where that of PhotoTrouble is out of reach: over a dialog. */ offer?: boolean };
function TryImg({ src, alt, offer, ...rest }: Img) {
  const { broken, round, fail, again } = useTries();
  const ref = useCallback((img: HTMLImageElement | null) => { if (img?.complete && !img.naturalWidth) fail(); }, [fail]);
  // Private photos are checked per viewer, which the shared image optimizer cannot do.
  /* eslint-disable @next/next/no-img-element */
  if (!broken) return <img key={round} {...rest} ref={ref} src={src} alt={alt} onError={fail} />;
  const place = <img {...rest} src={emptyPlace(Number(rest.width) || 100, Number(rest.height) || 100)} alt="불러오지 못한 사진" data-broken />;
  if (!offer) return place;
  return (
    <span className="relative block size-full">
      {place}
      <button type="button" onClick={again} className="absolute left-1/2 top-[68%] min-h-11 -translate-x-1/2 cursor-pointer rounded-full bg-black/70 px-5 text-sm font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">다시 불러오기</button>
    </span>
  );
  /* eslint-enable @next/next/no-img-element */
}
/** A photo of an album. When it does not arrive its place is kept, and it can be asked for again. */
export const PrivatePhoto = (props: Img) => <TryImg key={props.src} {...props} />;

type Drawn = { href: string; w: number; h: number; crop: { x: number; y: number; w: number; h: number }; opacity?: number };
function TryDrawn({ href, w, h, crop, opacity }: Drawn) {
  const { broken, round, fail, hydrated } = useTries();
  const ref = useRef<SVGImageElement>(null);
  useEffect(() => {
    const image = ref.current as (SVGImageElement & { decode?: () => Promise<void> }) | null;
    if (hydrated && !round) image?.decode?.().catch(() => { if (image.isConnected) fail(); });
  }, [hydrated, round, fail]);
  if (broken) {
    const size = Math.min(w, h) * 0.22;
    return (
      <g data-broken>
        <rect width={w} height={h} fill="#ebe4d8" />
        <svg x={(w - size) / 2} y={(h - size) / 2} width={size} height={size} viewBox="0 0 24 24"><path d={MOUNTAIN} fill="none" stroke="#6d6870" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" /></svg>
      </g>
    );
  }
  return (
    <svg width={w} height={h} viewBox={[crop.x, crop.y, crop.w, crop.h].map((v) => v * 1000).join(" ")} preserveAspectRatio="none">
      <image key={round} ref={ref} href={href} width={1000} height={1000} preserveAspectRatio="none" opacity={opacity} onError={fail} />
    </svg>
  );
}
/** The same for a photo drawn on the page of a book, in millimetres. */
export const DrawnPhoto = (props: Drawn) => <TryDrawn key={props.href} {...props} />;

/** One for the whole app: most photos lie in buttons, which cannot hold another one. */
export function PhotoTrouble() {
  const photos = useSyncExternalStore(watch, () => waiting, () => NONE);
  const again = () => [...waiting].forEach((ask) => ask());
  useEffect(() => {
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, []);
  return (
    <div aria-live="polite">
      {photos.size > 0 && (
        <div className="fixed inset-x-0 top-[76px] z-50 mx-auto flex w-fit max-w-[calc(100vw-32px)] items-center gap-1 rounded-[10px] bg-foreground py-1 pl-4 pr-1 text-sm text-background shadow-lg">
          <p className="break-keep py-2">사진을 불러오지 못했어요.</p>
          <button type="button" onClick={again} className="min-h-11 shrink-0 cursor-pointer rounded-md px-3 font-bold underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-background">다시 불러오기</button>
          <button type="button" aria-label="닫기" onClick={() => change(new Set())} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-background [&>svg]:size-4"><X /></button>
        </div>
      )}
    </div>
  );
}
