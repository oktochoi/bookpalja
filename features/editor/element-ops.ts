import { type Frame, roundMm } from "@/lib/print/frame";
import { cropFromView, viewFromCrop } from "@/lib/print/image-fit";
import type { PageElement, StrokeElement, TextElement } from "@/lib/print/page-schema";
import { layoutText } from "@/lib/print/text-layout";

/** `printOk` false: its owner agreed to a digital book only. */
export type AssetInfo = { width: number; height: number; printOk?: boolean };
export type Assets = Record<string, AssetInfo>;
export type Point = { x: number; y: number };
/** `opacity` below 1 is a highlighter. */
export type Pen = { color: string; widthMm: number; opacity?: number };
export type Tool = "select" | "pen" | "eraser";

export const KIND_LABEL = { image: "사진", text: "글", stroke: "손글씨", shape: "꾸밈" };

/** Moves or resizes an element, keeping photos unstretched and ink in proportion. */
export function withFrame(element: PageElement, frame: Partial<Frame>, assets: Assets): PageElement {
  const next: PageElement = { ...element, ...frame };
  if (next.type === "image" && element.type === "image") {
    const size = assets[next.assetId];
    if (size) next.crop = cropFromView(size, next, viewFromCrop(size, element, element.crop));
  }
  if (next.type === "stroke" && element.type === "stroke") {
    const kx = next.w / element.w;
    const ky = next.h / element.h;
    if (kx !== 1 || ky !== 1) {
      next.points = element.points.map(([x, y, p]) => [roundMm(x * kx), roundMm(y * ky), p]);
    }
  }
  return next;
}

/** As low as a box can be without cutting its words off. */
export const heightOfWords = (element: TextElement) => Math.ceil(layoutText(element).heightMm * 10) / 10;

/** A text box that was pulled at, never lower than its words. `up`: the top was pulled, so the bottom stays. */
export function withWordsInside(element: PageElement, up: boolean): PageElement {
  if (element.type !== "text") return element;
  const short = heightOfWords(element) - element.h;
  return short > 0 ? { ...element, h: roundMm(element.h + short), ...(up && { y: roundMm(element.y - short) }) } : element;
}

/** Changes words or their look; the box grows so that nothing is cut off. */
export function withText(element: TextElement, patch: Partial<TextElement>): TextElement {
  const next = { ...element, ...patch };
  return { ...next, h: Math.max(element.h, heightOfWords(next)) };
}

/** Turns spread-space pen points into a stroke whose frame hugs the ink. */
export function strokeFrom(
  points: StrokeElement["points"],
  base: Pick<StrokeElement, "id" | "zIndex" | "pressureSource" | "widthMm" | "color" | "opacity">,
): StrokeElement {
  const pad = base.widthMm;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  const x = roundMm(left - pad);
  const y = roundMm(top - pad);
  return {
    type: "stroke",
    ...base,
    x,
    y,
    w: roundMm(right + pad - x),
    h: roundMm(bottom + pad - y),
    rotation: 0,
    points: points.map(([px, py, p]) => [roundMm(px - x), roundMm(py - y), p]),
  };
}

function distanceToSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length2 = dx * dx + dy * dy;
  const t = length2 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

const side = (p: Point, a: Point, b: Point) =>
  Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));

/** True when an eraser of this radius touches the ink anywhere between two pointer positions. */
export function touchesStroke(stroke: StrokeElement, from: Point, to: Point, radius: number): boolean {
  const { x, y, w, h, rotation, widthMm } = stroke;
  const angle = (-rotation * Math.PI) / 180;
  // Undo the stroke's rotation, so its points can be used as they are.
  const toLocal = (p: Point) => {
    const dx = p.x - x - w / 2;
    const dy = p.y - y - h / 2;
    return {
      x: dx * Math.cos(angle) - dy * Math.sin(angle) + w / 2,
      y: dx * Math.sin(angle) + dy * Math.cos(angle) + h / 2,
    };
  };
  const start = toLocal(from);
  const end = toLocal(to);
  const reach = radius + widthMm / 2;
  const ink = stroke.points.map(([px, py]) => ({ x: px, y: py }));
  return ink.some((a, i) => {
    const b = ink[i + 1] ?? a;
    return (
      (side(start, a, b) * side(end, a, b) < 0 && side(a, start, end) * side(b, start, end) < 0) ||
      Math.min(
        distanceToSegment(a, start, end),
        distanceToSegment(b, start, end),
        distanceToSegment(start, a, b),
        distanceToSegment(end, a, b),
      ) <= reach
    );
  });
}
