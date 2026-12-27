import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from "./page-schema";

/**
 * Saddle-stitched A5 booklet: A4 sheets folded once, bound on the left.
 * Every sheet carries four pages, covers included. Page 1 is the front cover.
 */
export const PAGES_PER_SHEET = 4;
export const SAFE_MARGIN_MM = 8;
export const BINDING_MARGIN_MM = 12;

export const isValidPageCount = (count: number) =>
  Number.isInteger(count) && count > 0 && count % PAGES_PER_SHEET === 0;

/** Blank pages needed to fill the last sheet. */
export const blankPagesNeeded = (count: number) =>
  (PAGES_PER_SHEET - (count % PAGES_PER_SHEET)) % PAGES_PER_SHEET;

/** What the reader sees at once; null is the outside of a closed cover. */
export type Spread = [left: number | null, right: number | null];

export function bookletSpreads(pageCount: number): Spread[] {
  if (!isValidPageCount(pageCount)) {
    throw new RangeError(`page count must be a multiple of ${PAGES_PER_SHEET}`);
  }
  const spreads: Spread[] = [[null, 1]];
  for (let page = 2; page < pageCount; page += 2) spreads.push([page, page + 1]);
  spreads.push([pageCount, null]);
  return spreads;
}

/** Odd pages lie on the right, so their fold is on the left edge. */
export const bindingEdge = (page: number): "left" | "right" => (page % 2 === 1 ? "left" : "right");

export function safeArea(page: number) {
  return {
    x: bindingEdge(page) === "left" ? BINDING_MARGIN_MM : SAFE_MARGIN_MM,
    y: SAFE_MARGIN_MM,
    w: PAGE_WIDTH_MM - SAFE_MARGIN_MM - BINDING_MARGIN_MM,
    h: PAGE_HEIGHT_MM - SAFE_MARGIN_MM * 2,
  };
}
