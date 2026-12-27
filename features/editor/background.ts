import { fillFrame } from "@/lib/print/book";
import { type Design, PAPERS } from "@/lib/print/materials";
import { PAGE_WIDTH_MM, type PageElement, type ShapeElement } from "@/lib/print/page-schema";

/** The paper under everything else: an ordinary part of the book, but never in the way of the others. */
export type Side = "both" | "left" | "right";
export type Paper = { design: Design; color: string };
const LOWEST = -1_000_000;

export const isBackground = (element: PageElement): boolean => element.type === "shape" && PAPERS.includes(element.design);
const covers = (element: PageElement, side: "left" | "right") => (side === "left" ? element.x < 0 : element.x + element.w > PAGE_WIDTH_MM + 10);

/** What a page has under it. The last one wins, should two people have chosen at once. */
export function paperOf(elements: PageElement[], side: "left" | "right"): Paper | null {
  const found = elements.findLast((element) => isBackground(element) && covers(element, side));
  return found?.type === "shape" ? { design: found.design, color: found.color } : null;
}

/** Gives one page or both other paper; null takes it away. One part covers both where they are the same. */
export function withPaper(elements: PageElement[], side: Side, paper: Paper | null, newId: () => string): PageElement[] {
  const left = side === "right" ? paperOf(elements, "left") : paper;
  const right = side === "left" ? paperOf(elements, "right") : paper;
  const part = (area: Side, look: Paper): ShapeElement => {
    const frame = fillFrame(area);
    // The same part as before where there is one, so that a new colour is a small change.
    const old = elements.find((element) => isBackground(element) && element.x === frame.x && element.w === frame.w);
    return { type: "shape", id: old?.id ?? newId(), ...frame, zIndex: LOWEST, locked: true, lineMm: 0, ...look };
  };
  const same = left && right && left.design === right.design && left.color === right.color;
  return [
    ...(same ? [part("both", left)] : [...(left ? [part("left", left)] : []), ...(right ? [part("right", right)] : [])]),
    ...elements.filter((element) => !isBackground(element)),
  ];
}
