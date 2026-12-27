import { memo } from "react";
import { SPREAD_WIDTH_MM, spreadRange } from "@/lib/print/book";
import { type Spread, bookletSpreads } from "@/lib/print/booklet";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement, paintOrder } from "@/lib/print/page-schema";
import { cn } from "@/lib/utils";
import { ElementView, elementTransform } from "./element-view";

export const pageName = (page: number, count: number) =>
  page === 1 ? "앞표지" : page === count ? "뒤표지" : `${page}쪽`;
export const spreadName = ([left, right]: Spread, count: number) =>
  left && right ? `${left}–${right}쪽` : pageName((left ?? right)!, count);

const Thumbnail = memo(function Thumbnail({ elements, start, end, clipId }: { elements: PageElement[]; start: number; end: number; clipId: string }) {
  return (
    <svg aria-hidden viewBox={`0 0 ${SPREAD_WIDTH_MM} ${PAGE_HEIGHT_MM}`} className="block w-full">
      <clipPath id={clipId}><rect x={start} width={end - start} height={PAGE_HEIGHT_MM} /></clipPath>
      <g clipPath={`url(#${clipId})`} pointerEvents="none">
        <rect x={start} width={end - start} height={PAGE_HEIGHT_MM} fill="#fff" />
        {paintOrder(elements).map((element) => (
          <g key={element.id} transform={elementTransform(element)}><ElementView element={element} /></g>
        ))}
        {end - start > PAGE_WIDTH_MM && <path d={`M${PAGE_WIDTH_MM} 0V${PAGE_HEIGHT_MM}`} stroke="#22241f" strokeOpacity={0.25} />}
      </g>
    </svg>
  );
});

export function SpreadThumbnails({ spreads, current, onSelect }: { spreads: { elements: PageElement[] }[]; current: number; onSelect: (index: number) => void }) {
  const pageCount = (spreads.length - 1) * 2;
  return (
    <ol className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-1">
      {bookletSpreads(pageCount).map((spread, index) => (
        <li key={index}>
          <button type="button" aria-current={index === current ? "true" : undefined} onClick={() => onSelect(index)} className="w-full rounded-sm text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
            <span className={cn("block border", index === current ? "border-primary ring-1 ring-primary" : "border-border")}>
              <Thumbnail elements={spreads[index].elements} clipId={`thumb-${index}`} {...spreadRange(spread)} />
            </span>
            <span className={cn("mt-1.5 block", index === current && "font-bold text-primary")}>{spreadName(spread, pageCount)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
