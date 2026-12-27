import { z } from "zod";
import { type Spread, bookletSpreads, isValidPageCount } from "./booklet";
import {
  BLEED_MM,
  FONT_VERSION,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  type PageDocument,
  type PageElement,
  elementsSchema,
} from "./page-schema";

/** Two facing A5 pages: one landscape A4 sheet, folded in the middle. */
export const SPREAD_WIDTH_MM = PAGE_WIDTH_MM * 2;
const MAX_PAGES = 64;
const MIN_PAGES = 4;

/**
 * Elements belong to a spread, in millimetres from the left page's top-left
 * corner, so photos and ink may cross the fold. A5 pages are cut out on export.
 */
export const bookSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    fontVersion: z.literal(FONT_VERSION),
    pageCount: z.number().min(MIN_PAGES).max(MAX_PAGES).refine(isValidPageCount),
    spreads: z.array(z.strictObject({ elements: elementsSchema })),
  })
  .refine((book) => book.spreads.length === book.pageCount / 2 + 1, {
    message: "spread count must match page count",
  })
  .refine(
    (book) => {
      const ids = book.spreads.flatMap((spread) => spread.elements.map((el) => el.id));
      return new Set(ids).size === ids.length;
    },
    { message: "element ids must be unique in the book" },
  );

export type BookDocument = z.infer<typeof bookSchema>;

export const createBook = (pageCount: number): BookDocument => ({
  schemaVersion: 1,
  fontVersion: FONT_VERSION,
  pageCount,
  spreads: bookletSpreads(pageCount).map(() => ({ elements: [] })),
});

export const canAddSheet = (book: BookDocument) => book.pageCount + 4 <= MAX_PAGES;

/** Adds one folded sheet: four blank pages just before the back cover. */
export const addSheet = (book: BookDocument): BookDocument => ({
  ...book,
  pageCount: book.pageCount + 4,
  spreads: [...book.spreads.slice(0, -1), { elements: [] }, { elements: [] }, ...book.spreads.slice(-1)],
});

export const spreadOfPage = (page: number) => Math.floor(page / 2);
/** Where a page starts inside its spread. */
export const pageOffset = (page: number) => (page % 2 === 1 ? PAGE_WIDTH_MM : 0);

/** Visible horizontal range; covers show a single page. */
export function spreadRange([left, right]: Spread) {
  return {
    start: left === null ? PAGE_WIDTH_MM : 0,
    end: right === null ? PAGE_WIDTH_MM : SPREAD_WIDTH_MM,
  };
}

function bounds({ x, y, w, h, rotation }: PageElement) {
  const a = (rotation * Math.PI) / 180;
  const halfW = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2;
  const halfH = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2;
  const cx = x + w / 2;
  const cy = y + h / 2;
  return { left: cx - halfW, right: cx + halfW, top: cy - halfH, bottom: cy + halfH };
}

/** Cuts the spreads into single A5 pages in reading order. */
export function bookToPages(book: BookDocument, bleedMm: number): PageDocument[] {
  return Array.from({ length: book.pageCount }, (_, index) => {
    const page = index + 1;
    const offset = pageOffset(page);
    const elements = book.spreads[spreadOfPage(page)].elements
      .map((element) => ({ ...element, x: element.x - offset }))
      .filter((element) => {
        const box = bounds(element);
        return (
          box.right > -bleedMm && box.left < PAGE_WIDTH_MM + bleedMm &&
          box.bottom > -bleedMm && box.top < PAGE_HEIGHT_MM + bleedMm
        );
      });
    return {
      schemaVersion: 1,
      page: { widthMm: PAGE_WIDTH_MM, heightMm: PAGE_HEIGHT_MM, bleedMm: BLEED_MM },
      fontVersion: book.fontVersion,
      elements,
    };
  });
}

/** Frame that covers a page, or both, including the bleed beyond the cut edges. */
export function fillFrame(area: "left" | "right" | "both") {
  const x = area === "right" ? PAGE_WIDTH_MM : -BLEED_MM;
  const w = (area === "both" ? SPREAD_WIDTH_MM : PAGE_WIDTH_MM) + BLEED_MM * (area === "both" ? 2 : 1);
  return { x, y: -BLEED_MM, w, h: PAGE_HEIGHT_MM + BLEED_MM * 2, rotation: 0 };
}

/**
 * True when a straight photo reaches a cut edge but not the bleed beyond it,
 * which can leave a thin white line after trimming.
 */
export function hasShortBleed(element: PageElement, spread: Spread): boolean {
  if (element.type !== "image" || element.rotation % 180 !== 0) return false;
  const NEAR_MM = 1;
  const { start, end } = spreadRange(spread);
  const box = bounds(element);
  const short = (gapInside: number) => gapInside < NEAR_MM && gapInside > -BLEED_MM + 1e-6;
  return (
    short(box.top) || short(PAGE_HEIGHT_MM - box.bottom) ||
    // The fold is not cut, so it needs no bleed.
    (start === 0 && short(box.left)) || (end === SPREAD_WIDTH_MM && short(end - box.right))
  );
}
