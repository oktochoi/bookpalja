import type { PageElement, TextElement } from "@/lib/print/page-schema";
import { strokeToPath } from "@/lib/print/stroke-path";
import { layoutText } from "@/lib/print/text-layout";
import { ptToMm } from "@/lib/print/units";

const FONT_FAMILY: Record<TextElement["fontId"], string> = {
  "pretendard-regular": "var(--font-pretendard-regular)",
  "pretendard-bold": "var(--font-pretendard-bold)",
};
// Browsers may clamp tiny font sizes, so draw text large and scale it to mm.
const TEXT_SCALE = 20;

export const elementTransform = ({ x, y, w, h, rotation }: PageElement) =>
  `rotate(${rotation} ${x + w / 2} ${y + h / 2}) translate(${x} ${y})`;

/** Draws one element in millimetres, relative to its frame. */
export function ElementView({ element }: { element: PageElement }) {
  if (element.type === "image") {
    const { crop } = element;
    return (
      <svg
        width={element.w}
        height={element.h}
        viewBox={[crop.x, crop.y, crop.w, crop.h].map((v) => v * 1000).join(" ")}
        preserveAspectRatio="none"
      >
        <image
          href={`/api/lab/assets/${element.assetId}`}
          width={1000}
          height={1000}
          preserveAspectRatio="none"
        />
      </svg>
    );
  }
  if (element.type === "stroke") {
    return <path d={strokeToPath(element)} fill={element.color} />;
  }
  return (
    <g
      transform={`scale(${1 / TEXT_SCALE})`}
      fill={element.color}
      style={{
        fontFamily: FONT_FAMILY[element.fontId],
        fontSize: ptToMm(element.sizePt) * TEXT_SCALE,
        fontWeight: "normal",
        // The shared layout adds up plain advances; keep shaping off.
        fontKerning: "none",
        fontFeatureSettings: '"liga" 0, "clig" 0, "calt" 0, "ccmp" 0',
        letterSpacing: 0,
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
