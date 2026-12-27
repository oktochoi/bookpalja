"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PAGE_LAYOUTS, type PageLayout } from "@/lib/print/page-layouts";
import { cn } from "@/lib/utils";
import { type AlbumPhoto, PhotoGrid } from "./photo-grid";

const LAYOUTS = Object.keys(PAGE_LAYOUTS) as PageLayout[];

function Sketch({ layout }: { layout: PageLayout }) {
  return (
    <svg aria-hidden viewBox="0 0 148 210" className="mx-auto block h-24 border bg-white text-primary/30 md:h-32">
      {layout === "one" && <rect x="24" y="22" width="100" height="134" fill="currentColor" />}
      {layout === "four" && [0, 1, 2, 3].map((i) => <rect key={i} x={14 + (i % 2) * 62} y={20 + Math.floor(i / 2) * 76} width="58" height="72" fill="currentColor" />)}
      {layout === "letter" && [0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x="14" y={34 + i * 18} width={i === 5 ? 64 : 120} height="5" fill="currentColor" />)}
    </svg>
  );
}

/** Puts chosen photos, or a letter, on one page. Used only when asked for. */
export function LayoutPicker({ photos, used, pages, firstPage, onPlace, onClose }: {
  photos: AlbumPhoto[];
  used: ReadonlySet<string>;
  /** The pages on screen. */
  pages: { page: number; name: string; blank: boolean }[];
  firstPage: number;
  onPlace: (layout: PageLayout, page: number, photos: AlbumPhoto[]) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [layout, setLayout] = useState<PageLayout>("one");
  const [page, setPage] = useState(firstPage);
  const [chosen, setChosen] = useState<AlbumPhoto[]>([]);
  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const room = PAGE_LAYOUTS[layout].photos;
  const picked = chosen.slice(0, room);
  const toggle = (photo: AlbumPhoto) =>
    setChosen(
      picked.some(({ id }) => id === photo.id) ? picked.filter(({ id }) => id !== photo.id)
      : room === 1 ? [photo]
      : picked.length < room ? [...picked, photo]
      : picked,
    );
  const choice = (active: boolean) => cn("cursor-pointer rounded-[10px] border p-3 text-center has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary", active ? "border-primary bg-secondary font-bold text-primary" : "bg-card");
  return (
    <dialog ref={dialogRef} aria-label="쪽 배치 고르기" onCancel={(event) => { event.preventDefault(); onClose(); }} className="max-h-[88dvh] w-[min(760px,calc(100vw-24px))] flex-col overflow-hidden rounded-[20px] bg-background p-0 text-foreground backdrop:bg-black/45 open:flex">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b p-2 pl-5">
        <h2 className="text-lg font-bold">어떻게 놓을까요?</h2>
        <Button variant="ghost" className="h-11" onClick={onClose}><X />닫기</Button>
      </header>
      <div className="min-h-0 space-y-5 overflow-y-auto p-5">
        <fieldset>
          <legend className="sr-only">배치</legend>
          <div className="grid grid-cols-3 gap-2">
            {LAYOUTS.map((value) => (
              <label key={value} className={choice(layout === value)}>
                <input type="radio" name="layout" className="sr-only" checked={layout === value} onChange={() => setLayout(value)} />
                <Sketch layout={value} />
                <span className="mt-2 block">{PAGE_LAYOUTS[value].name}</span>
                <span className="block break-keep text-xs font-normal text-muted-foreground">{PAGE_LAYOUTS[value].hint}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-bold">어느 쪽에 놓을까요?</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {pages.map((option) => (
              <label key={option.page} className={choice(page === option.page)}>
                <input type="radio" name="page" className="sr-only" checked={page === option.page} onChange={() => setPage(option.page)} />
                {option.name}
                {!option.blank && <span className="block break-keep text-xs font-normal text-muted-foreground">이미 있는 것 위에 놓여요</span>}
              </label>
            ))}
          </div>
        </fieldset>
        {room > 0 && (
          <section aria-label="사진 고르기">
            <h3 className="mb-2 text-sm font-bold">사진 고르기 ({picked.length}/{room})</h3>
            <PhotoGrid photos={photos} used={used} chosen={picked.map(({ id }) => id)} onPhoto={toggle} />
          </section>
        )}
      </div>
      <footer className="flex shrink-0 justify-end border-t p-3">
        <Button className="h-12 w-full px-8 text-base font-bold md:w-auto" disabled={room > 0 && !picked.length} onClick={() => onPlace(layout, page, picked)}>{room ? "사진 놓기" : "편지 쓰기"}</Button>
      </footer>
    </dialog>
  );
}
