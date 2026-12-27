import { ArrowLeft, ArrowRight, Copy, Minus, Plus, Trash2 } from "lucide-react";
import { type ReactNode, memo, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { type BookDocument, SPREAD_WIDTH_MM, type Sides, bookSpreads } from "@/lib/print/book";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement, paintOrder } from "@/lib/print/page-schema";
import { cn } from "@/lib/utils";
import { PeerDots } from "./peers";
import type { Peer } from "./use-room";
import { ElementView, type PhotoUrl, elementTransform } from "./element-view";

export const pageName = (page: number, count: number) =>
  page === 1 ? "앞표지" : page === count ? "뒤표지" : `${page}쪽`;
export const spreadName = ([left, right]: Sides) => (right === 1 ? "뒤표지–앞표지" : `${left}–${right}쪽`);

const Thumbnail = memo(function Thumbnail({ elements, clipId, photoUrl }: { elements: PageElement[]; clipId: string; photoUrl: PhotoUrl }) {
  return (
    <svg aria-hidden viewBox={`0 0 ${SPREAD_WIDTH_MM} ${PAGE_HEIGHT_MM}`} className="block w-full">
      <clipPath id={clipId}><rect width={SPREAD_WIDTH_MM} height={PAGE_HEIGHT_MM} /></clipPath>
      <g clipPath={`url(#${clipId})`} pointerEvents="none">
        <rect width={SPREAD_WIDTH_MM} height={PAGE_HEIGHT_MM} fill="#fff" />
        {paintOrder(elements).map((element) => (
          <g key={element.id} transform={elementTransform(element)}><ElementView element={element} photoUrl={photoUrl} /></g>
        ))}
        <path d={`M${PAGE_WIDTH_MM} 0V${PAGE_HEIGHT_MM}`} stroke="#22241f" strokeOpacity={0.25} />
      </g>
    </svg>
  );
});

type Actions = {
  onMove: (from: number, to: number) => void;
  onCopy: (() => void) | null;
  onTakeOut: () => void;
  onAddSheet: (() => void) | null;
  /** Null while the last sheet has something on it. */
  onRemoveSheet: (() => void) | null;
};

const Action = ({ label, icon, disabled, danger, onClick }: { label: string; icon: ReactNode; disabled?: boolean; danger?: boolean; onClick?: () => void }) => (
  <Button variant="ghost" className={cn("h-11 gap-1.5 px-3 text-sm", danger && "text-destructive hover:text-destructive")} disabled={disabled} onClick={onClick}>{icon}{label}</Button>
);

/** All spreads of the book, side by side under the paper; in a sheet on phones. */
export function SpreadStrip({ spreads, peers = [], current, photoUrl, sheet, onSelect, onMove, onCopy, onTakeOut, onAddSheet, onRemoveSheet }: {
  spreads: BookDocument["spreads"];
  peers?: Peer[];
  photoUrl: PhotoUrl;
  current: number;
  /** Laid out as a grid that scrolls down. */
  sheet?: boolean;
  onSelect: (index: number) => void;
} & Actions) {
  const clip = useId();
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const currentRef = useRef<HTMLLIElement>(null);
  const sides = bookSpreads(spreads.length * 2);
  useEffect(() => {
    if (!sheet) currentRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current, sheet]);
  return (
    <div className={cn("flex gap-x-3 gap-y-3", sheet ? "flex-col" : "flex-row items-stretch px-3 py-2")}>
      <ol className={cn(sheet ? "grid grid-cols-2 gap-4" : "flex min-w-0 flex-1 gap-3 overflow-x-auto p-1")}>
        {sides.map((side, index) => (
          <li
            key={spreads[index].id}
            ref={index === current ? currentRef : undefined}
            // The cover stays outside, so it is neither dragged nor dropped on.
            draggable={!sheet && index > 0}
            onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", spreads[index].id); setDragged(index); }}
            onDragOver={(event) => { if (dragged === null || index === 0) return; event.preventDefault(); setOver(index); }}
            onDrop={(event) => { event.preventDefault(); if (dragged !== null && index > 0 && index !== dragged) onMove(dragged, index); setDragged(null); setOver(null); }}
            onDragEnd={() => { setDragged(null); setOver(null); }}
            className={cn(!sheet && "w-[116px] shrink-0", index === dragged && "opacity-40", index === over && index !== dragged && "rounded-sm outline outline-2 outline-offset-2 outline-primary")}
          >
            <button type="button" aria-current={index === current ? "true" : undefined} onClick={() => onSelect(index)} className="w-full cursor-pointer rounded-sm text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <span className={cn("block border", index === current ? "border-primary ring-1 ring-primary" : "border-border")}>
                <Thumbnail elements={spreads[index].elements} clipId={`${clip}-${index}`} photoUrl={photoUrl} />
              </span>
              <span className={cn("mt-1 flex min-h-4 items-center gap-1.5 whitespace-nowrap", index === current && "font-bold text-primary")}>{spreadName(side)}<PeerDots peers={peers.filter((peer) => peer.spread === spreads[index].id)} /></span>
            </button>
          </li>
        ))}
      </ol>
      <div className={cn("flex shrink-0", sheet ? "flex-wrap border-t pt-3" : "items-center border-l pl-3")}>
        <div role="group" aria-label={`${spreadName(sides[current])} 관리`} className={cn(sheet ? "flex flex-wrap" : "grid grid-cols-2")}>
          <Action label="앞으로" icon={<ArrowLeft />} disabled={current < 2} onClick={() => onMove(current, current - 1)} />
          <Action label="뒤로" icon={<ArrowRight />} disabled={current === 0 || current === spreads.length - 1} onClick={() => onMove(current, current + 1)} />
          <Action label="복제" icon={<Copy />} disabled={!onCopy} onClick={onCopy ?? undefined} />
          <Action label="빼기" icon={<Trash2 />} danger disabled={current === 0} onClick={onTakeOut} />
        </div>
        <div className={cn(sheet ? "flex flex-wrap" : "grid content-center")}>
          <Action label="4쪽 추가" icon={<Plus />} disabled={!onAddSheet} onClick={onAddSheet ?? undefined} />
          {onRemoveSheet && <Action label="빈 4쪽 빼기" icon={<Minus />} onClick={onRemoveSheet} />}
        </div>
      </div>
      {sheet && <p className="break-keep text-xs leading-relaxed text-muted-foreground">A4 한 장을 접어 끼우면 앞뒤로 펼친 면이 두 개 늘어나요.</p>}
    </div>
  );
}
