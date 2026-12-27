import { useId } from "react";
import { type ImageElement, type PageElement, type TextElement, photoEdge } from "@/lib/print/page-schema";
import { strokeToPath } from "@/lib/print/stroke-path";
import { layoutText } from "@/lib/print/text-layout";
import { ptToMm } from "@/lib/print/units";

/** Where a photo's pixels come from. */
export type PhotoUrl = (assetId: string) => string;
export const labPhoto: PhotoUrl = (id) => `/api/lab/assets/${id}`;
export const albumPhoto: PhotoUrl = (id) => `/api/photos/${id}/view`;
export const albumThumb: PhotoUrl = (id) => `/api/photos/${id}/thumb`;

const FONT_FAMILY: Record<TextElement["fontId"], string> = {
  "pretendard-regular": "var(--font-pretendard-regular)",
  "pretendard-bold": "var(--font-pretendard-bold)",
};
// Browsers may clamp tiny font sizes, so draw text large and scale it to mm.
const TEXT_SCALE = 20;

export const elementTransform = ({ x, y, w, h, rotation }: PageElement) =>
  `rotate(${rotation} ${x + w / 2} ${y + h / 2}) translate(${x} ${y})`;

function Photo({ element, photoUrl }: { element: ImageElement; photoUrl: PhotoUrl }) {
  const clip = useId();
  const { w, h, crop, opacity } = element;
  const { border, radius, color } = photoEdge(element);
  return (
    <>
      {radius > 0 && <clipPath id={clip}><rect width={w} height={h} rx={radius} /></clipPath>}
      <g clipPath={radius > 0 ? `url(#${clip})` : undefined}>
        <svg width={w} height={h} viewBox={[crop.x, crop.y, crop.w, crop.h].map((v) => v * 1000).join(" ")} preserveAspectRatio="none">
          <image href={photoUrl(element.assetId)} width={1000} height={1000} preserveAspectRatio="none" opacity={opacity} />
        </svg>
      </g>
      {/* See-through on its own, as in the PDF, so the photo shows under its edge there too. */}
      {border > 0 && <rect x={border / 2} y={border / 2} width={w - border} height={h - border} rx={Math.max(0, radius - border / 2)} fill="none" stroke={color} strokeWidth={border} opacity={opacity} />}
    </>
  );
}

/** Draws one element in millimetres, relative to its frame. */
export function ElementView({ element, photoUrl }: { element: PageElement; photoUrl: PhotoUrl }) {
  if (element.type === "image") return <Photo element={element} photoUrl={photoUrl} />;
  if (element.type === "stroke") {
    return <path d={strokeToPath(element)} fill={element.color} opacity={element.opacity} />;
  }
  return (
    <g
      transform={`scale(${1 / TEXT_SCALE})`}
      fill={element.color}
      opacity={element.opacity}
      style={{
        fontFamily: FONT_FAMILY[element.fontId],
        fontSize: ptToMm(element.sizePt) * TEXT_SCALE,
        // Only small covers outside the editor, drawn with the UI font, set this.
        fontWeight: element.fontId === "pretendard-bold" ? "var(--cover-bold, 400)" : 400,
        // The shared layout adds up plain advances; keep shaping off.
        fontKerning: "none",
        fontFeatureSettings: '"liga" 0, "clig" 0, "calt" 0, "ccmp" 0',
        letterSpacing: (element.letterSpacing ?? 0) * ptToMm(element.sizePt) * TEXT_SCALE,
        textRendering: "geometricPrecision",
        whiteSpace: "pre",
        userSelect: "none",
      }}
    >
      {layoutText(element).lines.map((line, index) => (
        <text key={index} x={line.x * TEXT_SCALE} y={line.baseline * TEXT_SCALE}>
          {line.text}
        </text>
      ))}
    </g>
  );
}
