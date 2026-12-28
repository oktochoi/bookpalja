"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogHead } from "@/components/ui/dialog";
import { PAGE_LAYOUTS, type PageLayout, arrange } from "@/lib/print/page-layouts";
import { layoutText } from "@/lib/print/text-layout";
import { THEMES } from "@/lib/print/themes";
import { cn } from "@/lib/utils";
import { type AlbumPhoto, PhotoGrid } from "./photo-grid";

const LAYOUTS = Object.keys(PAGE_LAYOUTS) as PageLayout[];

const SHAPES = [[3, 2], [4, 3], [1, 1], [3, 4]];
const SAMPLE = SHAPES.map(([width, height], i) => ({ id: String(i), width, height }));
/** What the layout really makes, with grey photos and lines for words. */
const SKETCHES = Object.fromEntries(LAYOUTS.map((layout) => {
  const photos = layout === "polaroid" ? SAMPLE.slice(0, 2) : layout === "story" ? SAMPLE.slice(0, 1) : SAMPLE;
  return [layout, arrange(layout, THEMES.minimal, 3, photos, PAGE_LAYOUTS[layout].words ? { text: "가나다라 마바사 ".repeat(layout === "letter" || layout === "story" ? 40 : 6), date: null } : null)];
}));
function Sketch({ layout }: { layout: PageLayout }) {
  const both = layout === "spread";
  return (
    <svg aria-hidden viewBox={both ? "0 0 296 210" : "148 0 148 210"} className={cn("mx-auto block border bg-white text-primary/30", both ? "my-3 w-full md:my-4" : "h-24 md:h-28")}>
      {SKETCHES[layout].map((el) => (
        <g key={el.id} transform={`rotate(${el.rotation} ${el.x + el.w / 2} ${el.y + el.h / 2}) translate(${el.x} ${el.y})`}>
          {el.type === "image" && <rect width={el.w} height={el.h} fill="currentColor" />}
          {el.type === "shape" && el.color === "#ffffff" && <rect width={el.w} height={el.h} fill="#fff" stroke="currentColor" />}
          {el.type === "text" && layoutText(el).lines.map((line, i) => line.width > 0 && <rect key={i} x={line.x} y={line.baseline - 2} width={line.width} height={1.6} fill="currentColor" />)}
        </g>
      ))}
      {both && <path d="M148 0V210" stroke="#22241f" strokeOpacity={0.3} />}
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
  const [layout, setLayout] = useState<PageLayout>("one");
  const [page, setPage] = useState(firstPage);
  const [chosen, setChosen] = useState<AlbumPhoto[]>([]);
  const { photos: room, least } = PAGE_LAYOUTS[layout];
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
    <Dialog kind="pick" label="쪽 배치 고르기" onClose={onClose}>
      <DialogHead onClose={onClose}>
        <h2 className="text-lg font-bold">어떻게 놓을까요?</h2>
      </DialogHead>
      <div className="min-h-0 space-y-5 overflow-y-auto p-5">
        <fieldset>
          <legend className="sr-only">배치</legend>
          <div className="grid grid-cols-3 gap-2 md:grid-cols-5">
            {LAYOUTS.map((value) => (
              <label key={value} className={choice(layout === value)}>
                <input type="radio" name="layout" className="sr-only" checked={layout === value} onChange={() => setLayout(value)} />
                <Sketch layout={value} />
                <span className="mt-2 block break-keep text-sm">{PAGE_LAYOUTS[value].name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset hidden={layout === "spread"}>
          <legend className="text-sm font-bold">어느 쪽에 놓을까요?</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {pages.map((option) => layout !== "spread" && (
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
            <h3 className="mb-2 text-sm font-bold">사진 고르기 ({picked.length}/{room}{least && least < room ? `, ${least}장부터` : ""})</h3>
            <PhotoGrid photos={photos} used={used} chosen={picked.map(({ id }) => id)} onPhoto={toggle} />
          </section>
        )}
      </div>
      <footer className="flex shrink-0 justify-end border-t p-3">
        <Button size="lg" className="w-full px-8 md:w-auto" disabled={picked.length < least} onClick={() => onPlace(layout, page, picked)}>{room ? "사진 놓기" : "편지 쓰기"}</Button>
      </footer>
    </Dialog>
  );
}
