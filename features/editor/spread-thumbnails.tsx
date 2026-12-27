import { memo } from "react";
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

export function SpreadThumbnails({ spreads, peers = [], current, photoUrl, onSelect }: { spreads: BookDocument["spreads"]; peers?: Peer[]; photoUrl: PhotoUrl; current: number; onSelect: (index: number) => void }) {
  return (
    <ol className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-1">
      {bookSpreads(spreads.length * 2).map((spread, index) => (
        <li key={index}>
          <button type="button" aria-current={index === current ? "true" : undefined} onClick={() => onSelect(index)} className="w-full rounded-sm text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
            <span className={cn("block border", index === current ? "border-primary ring-1 ring-primary" : "border-border")}>
              <Thumbnail elements={spreads[index].elements} clipId={`thumb-${index}`} photoUrl={photoUrl} />
            </span>
            <span className={cn("mt-1.5 flex min-h-4 items-center gap-1.5", index === current && "font-bold text-primary")}>{spreadName(spread)}<PeerDots peers={peers.filter((peer) => peer.spread === spreads[index].id)} /></span>
          </button>
        </li>
      ))}
    </ol>
  );
}
