import { memo, useId } from "react";
import { SPREAD_WIDTH_MM } from "@/lib/print/book";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement, paintOrder } from "@/lib/print/page-schema";
import { ElementView, type PhotoUrl, elementTransform } from "./element-view";

/** Two facing pages, only to be looked at. */
export const SpreadPicture = memo(function SpreadPicture({ elements, photoUrl }: { elements: PageElement[]; photoUrl: PhotoUrl }) {
  const clipId = useId();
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
