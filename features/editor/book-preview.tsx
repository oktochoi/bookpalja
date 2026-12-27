"use client";

import { X } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { type BookDocument, pageOffset, printSheets, spreadOfPage } from "@/lib/print/book";
import { type Spread, bookletSpreads } from "@/lib/print/booklet";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, paintOrder } from "@/lib/print/page-schema";
import { cn } from "@/lib/utils";
import { ElementView, type PhotoUrl, elementTransform } from "./element-view";
import { pageEdges } from "./open-book";
import { pageName } from "./spread-strip";

export type Shown = { book: BookDocument; photoUrl: PhotoUrl };

/** One finished A5 page, cut from its spread. */
export function PageView({ book, page, photoUrl }: Shown & { page: number }) {
  return (
    <svg
      role="img"
      aria-label={pageName(page, book.pageCount)}
      data-preview-page={page}
      viewBox={`${pageOffset(page)} 0 ${PAGE_WIDTH_MM} ${PAGE_HEIGHT_MM}`}
      className="block h-full w-full overflow-hidden bg-white"
    >
      {paintOrder(book.spreads[spreadOfPage(page, book.pageCount)].elements).map((element) => (
        <g key={element.id} transform={elementTransform(element)}><ElementView element={element} photoUrl={photoUrl} /></g>
      ))}
    </svg>
  );
}

function Side({ book, photoUrl, page, shade }: Shown & { page: number | null; shade: boolean }) {
  if (page === null) return null;
  const isLeft = page % 2 === 0;
  return (
    <div className="absolute inset-0">
      <PageView book={book} photoUrl={photoUrl} page={page} />
      {shade && <div aria-hidden className={cn("absolute inset-y-0 w-[10%] from-black/20 to-transparent", isLeft ? "right-0 bg-gradient-to-l" : "left-0 bg-gradient-to-r")} />}
    </div>
  );
}

/** The bound book as a reader holds it: closed cover, open pages, closed back. */
export function BoundBook({ book, photoUrl }: Shown) {
  const { pageCount } = book;
  const views = bookletSpreads(pageCount);
  const [view, setView] = useState<{ at: number; from: number | null }>({ at: 0, from: null });
  // The maker may take pages out while someone is reading.
  const at = Math.min(view.at, views.length - 1);
  const from = view.from !== null && view.from < views.length ? view.from : null;
  const turnTo = (next: number) => {
    if (next < 0 || next >= views.length) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setView({ at: next, from: still ? null : at });
  };

  // Fetch the next photos early, so a turning page is not blank.
  useEffect(() => {
    for (const page of views[at + 1] ?? []) {
      if (page === null) continue;
      for (const el of book.spreads[spreadOfPage(page, pageCount)].elements) if (el.type === "image") new Image().src = photoUrl(el.assetId);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the page turns
  }, [at]);

  const forward = from !== null && at > from;
  // While a leaf turns, one side already shows the new page and the other still the old one.
  const left = from !== null && forward ? views[from][0] : views[at][0];
  const right = from !== null && !forward ? views[from][1] : views[at][1];
  const leaf: Spread | null = from === null ? null : forward ? [views[from][1], views[at][0]] : [views[from][0], views[at][1]];
  const [shownLeft, shownRight] = views[at];
  const name = shownLeft && shownRight ? `${shownLeft}–${shownRight}쪽` : pageName((shownLeft ?? shownRight)!, pageCount);

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") turnTo(at + 1);
    if (event.key === "ArrowLeft") turnTo(at - 1);
  };

  return (
    <div className="flex h-full min-h-0 flex-col" onKeyDown={onKey}>
      <div className="grid min-h-0 flex-1 place-items-center p-4 [container-type:size] md:p-10">
        <div
          data-testid="bound-book"
          className="relative flex w-[min(92cqw,calc(92cqh*296/210))] transition-transform duration-500 [perspective:2400px] motion-reduce:transition-none"
          // A closed book is only one page wide, so keep it in the middle.
          style={{ aspectRatio: "296 / 210", transform: `translateX(${shownLeft === null ? -25 : shownRight === null ? 25 : 0}%)` }}
        >
          {[left, right].map((page, i) => (
            <button
              key={i}
              type="button"
              tabIndex={-1}
              aria-hidden
              onClick={() => turnTo(at + (i ? 1 : -1))}
              className="relative flex-1"
              style={page === null ? undefined : { boxShadow: pageEdges(i ? (pageCount - page - 1) / 2 : page / 2 - 1, i ? 1 : -1) }}
            >
              <Side book={book} photoUrl={photoUrl} page={page} shade={page !== 1 && page !== pageCount} />
            </button>
          ))}
          {leaf && (
            <div
              key={`${from}-${at}`}
              className={cn("leaf pointer-events-none absolute inset-y-0 w-1/2 [transform-style:preserve-3d]", forward ? "left-1/2 origin-left" : "left-0 origin-right")}
              style={{ animationName: forward ? "leaf-forward" : "leaf-back" }}
              onAnimationEnd={() => setView({ at, from: null })}
            >
              <div className="absolute inset-0 [backface-visibility:hidden]"><Side book={book} photoUrl={photoUrl} page={leaf[0]} shade /></div>
              <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]"><Side book={book} photoUrl={photoUrl} page={leaf[1]} shade /></div>
            </div>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-center gap-1 pb-4 text-sm">
        <Button variant="ghost" size="icon" className="size-11" aria-label="이전 장" disabled={at === 0} onClick={() => turnTo(at - 1)}>←</Button>
        <span aria-live="polite" className="min-w-24 text-center">{name}</span>
        <Button variant="ghost" size="icon" className="size-11" aria-label="다음 장" disabled={at === views.length - 1} onClick={() => turnTo(at + 1)}>→</Button>
      </div>
    </div>
  );
}

/** The flat A4 sheets as they come off the press, before folding. */
function PrintedSheets({ book, photoUrl }: Shown) {
  return (
    <div className="h-full overflow-y-auto p-4 md:p-10">
      <p className="mx-auto max-w-5xl break-keep text-sm leading-relaxed">
        A4 {book.pageCount / 4}장을 앞뒤로 인쇄해 겹친 다음, 점선을 접고 가운데를 철하면 책이 돼요. 그래서 종이에는 쪽 순서가 섞여 보여요.
      </p>
      <ol className="mx-auto mt-6 max-w-5xl space-y-8">
        {printSheets(book.pageCount).map((sheet, index) => (
          <li key={index}>
            <h3 className="font-bold">종이 {index + 1}{index === 0 && " (겉장)"}</h3>
            <div className="mt-3 grid gap-5 md:grid-cols-2">
              {([["앞면", sheet.front], ["뒷면", sheet.back]] as const).map(([label, pages]) => (
                <figure key={label}>
                  <div className="relative flex shadow-md" style={{ aspectRatio: "296 / 210" }}>
                    {pages.map((page) => <div key={page} className="min-w-0 flex-1"><PageView book={book} photoUrl={photoUrl} page={page} /></div>)}
                    <div aria-hidden className="absolute inset-y-0 left-1/2 border-l border-dashed border-primary" />
                  </div>
                  <figcaption className="mt-2 text-xs">{label}: {pages.map((page) => pageName(page, book.pageCount)).join(" | ")}</figcaption>
                </figure>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

const TABS = [["book", "완성된 책"], ["sheets", "인쇄된 종이"]] as const;

export function BookPreview({ book, photoUrl, onClose, action, instead }: Shown & {
  onClose: () => void;
  /** What to do when it looks right. */
  action?: ReactNode;
  /** Shown in place of the book. */
  instead?: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("book");
  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={dialogRef} aria-label="책 미리보기" onCancel={(event) => { event.preventDefault(); onClose(); }} className="m-0 h-dvh max-h-none w-screen max-w-none bg-[#e4dfd2] text-foreground">
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b bg-background p-2 md:px-4">
          <div role="group" aria-label="미리보기 방법" className={cn("flex gap-1", instead && "invisible")}>
            {TABS.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)} className={cn("min-h-11 cursor-pointer rounded-lg px-4 text-sm focus-visible:ring-2 focus-visible:ring-primary", tab === value ? "bg-secondary font-bold text-primary" : "hover:bg-muted")}>{label}</button>
            ))}
          </div>
          <Button variant="ghost" className="h-11" onClick={onClose}><X />닫기</Button>
        </header>
        <div className="min-h-0 flex-1">{instead || (tab === "book" ? <BoundBook book={book} photoUrl={photoUrl} /> : <PrintedSheets book={book} photoUrl={photoUrl} />)}</div>
        {action && <footer className="flex shrink-0 justify-center border-t bg-background p-2 [padding-bottom:max(8px,env(safe-area-inset-bottom))]">{action}</footer>}
      </div>
    </dialog>
  );
}
