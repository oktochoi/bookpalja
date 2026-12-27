"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { BookDocument } from "@/lib/print/book";
import { cn } from "@/lib/utils";
import { BoundBook, PageView, type Shown } from "./book-preview";
import { albumPhoto } from "./element-view";
import { pageName } from "./spread-thumbnails";
import { WIDE, useMedia } from "./use-media";

/** One page after another, for phones; swiping is the browser's own scrolling. */
function PageStrip({ book, photoUrl }: Shown) {
  const stripRef = useRef<HTMLDivElement>(null);
  const [scrolledTo, setAt] = useState(0);
  const at = Math.min(scrolledTo, book.pageCount - 1); // pages can be taken out while reading
  const turnTo = (next: number) => {
    const strip = stripRef.current!;
    strip.scrollTo({ left: next * strip.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        ref={stripRef}
        tabIndex={0}
        role="group"
        aria-label="책 쪽"
        onScroll={(event) => setAt(Math.round(event.currentTarget.scrollLeft / event.currentTarget.clientWidth))}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
      >
        {Array.from({ length: book.pageCount }, (_, i) => (
          <div key={i} className="grid h-full w-full shrink-0 snap-center snap-always place-items-center p-4 [container-type:size]">
            <div className="w-[min(100cqw,calc(100cqh*148/210))] bg-white shadow-md" style={{ aspectRatio: "148 / 210" }}>
              {/* Far pages wait, so a phone does not fetch every photo at once. */}
              {Math.abs(i - at) <= 2 && <PageView book={book} photoUrl={photoUrl} page={i + 1} />}
            </div>
          </div>
        ))}
      </div>
      <div className="flex shrink-0 items-center justify-center gap-1 pb-3 text-sm">
        <Button variant="ghost" size="icon" className="size-11" aria-label="이전 쪽" disabled={at === 0} onClick={() => turnTo(at - 1)}>←</Button>
        <span aria-live="polite" className="min-w-24 text-center">{pageName(at + 1, book.pageCount)}</span>
        <Button variant="ghost" size="icon" className="size-11" aria-label="다음 쪽" disabled={at === book.pageCount - 1} onClick={() => turnTo(at + 1)}>→</Button>
      </div>
    </div>
  );
}

const WAYS = [["spread", "펼쳐 보기"], ["page", "한 쪽씩"]] as const;

/** A book to leaf through: open like a real one, or page by page. */
export function BookReader({ book }: { book: BookDocument }) {
  const [chosen, setChosen] = useState<(typeof WAYS)[number][0] | null>(null);
  const wide = useMedia(WIDE);
  const way = chosen ?? (wide ? "spread" : "page");
  return (
    <section aria-label="책 보기" className="overflow-hidden rounded-[20px] bg-[#e4dfd2]">
      <div role="group" aria-label="보는 방법" className="flex justify-center gap-1 pt-2">
        {WAYS.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={way === value} onClick={() => setChosen(value)} className={cn("min-h-11 cursor-pointer rounded-lg px-4 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary", way === value ? "font-bold text-primary underline underline-offset-4" : "hover:bg-black/5")}>{label}</button>
        ))}
      </div>
      <div className="h-[min(72dvh,720px)] min-h-[360px]">
        {way === "spread" ? <BoundBook book={book} photoUrl={albumPhoto} /> : <PageStrip book={book} photoUrl={albumPhoto} />}
      </div>
    </section>
  );
}
