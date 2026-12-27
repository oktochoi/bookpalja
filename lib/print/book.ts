import { z } from "zod";
import { isValidPageCount } from "./booklet";
import { layoutText } from "./text-layout";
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

/** One side of an open sheet: always a full landscape A4, folded in the middle. */
export type Sides = [left: number, right: number];

/**
 * The outside of the book comes first, with the back cover left of the front
 * cover as on the real sheet; then the inside spreads in reading order.
 */
export const bookSpreads = (pageCount: number): Sides[] =>
  Array.from({ length: pageCount / 2 }, (_, i) => (i === 0 ? [pageCount, 1] : [i * 2, i * 2 + 1]));

/**
 * How pages lie on the A4 sheets, outermost first. Only the cover and the
 * middle spread are one piece of paper; other facing pages are two sheets.
 */
export const printSheets = (pageCount: number): { front: Sides; back: Sides }[] =>
  Array.from({ length: pageCount / 4 }, (_, i) => ({
    front: [pageCount - i * 2, i * 2 + 1],
    back: [i * 2 + 2, pageCount - i * 2 - 1],
  }));

export const isOneSheet = ([left, right]: Sides, pageCount: number) =>
  right === 1 || left === pageCount / 2;

// Not strict: books saved for a short while also carried a `layout` choice, dropped here.
const spreadSchema = z.object({ elements: elementsSchema });

/**
 * Elements belong to a spread, in millimetres from the left page's top-left
 * corner, so photos and ink may cross the fold. A5 pages are cut out on export.
 */
export const bookSchema = z
  .strictObject({
    schemaVersion: z.literal(2),
    fontVersion: z.literal(FONT_VERSION),
    pageCount: z.number().min(MIN_PAGES).max(MAX_PAGES).refine(isValidPageCount),
    spreads: z.array(spreadSchema),
  })
  .refine((book) => book.spreads.length === book.pageCount / 2, {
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

const blankSpread = (): BookDocument["spreads"][number] => ({ elements: [] });

const firstVersionSchema = z.object({
  schemaVersion: z.literal(1),
  spreads: z.array(z.object({ elements: z.array(z.unknown()) })).min(2),
});

/** Version 1 kept the two covers apart; joins them into one sheet. Other input is returned as is. */
export function upgradeBook(input: unknown): unknown {
  const old = firstVersionSchema.safeParse(input);
  if (!old.success) return input;
  const { spreads } = old.data;
  const cover = { elements: [...spreads[0].elements, ...spreads.at(-1)!.elements] };
  return {
    ...(input as object),
    schemaVersion: 2,
    spreads: [cover, ...spreads.slice(1, -1)].map(({ elements }) => ({ elements })),
  };
}

export const createBook = (pageCount: number): BookDocument => ({
  schemaVersion: 2,
  fontVersion: FONT_VERSION,
  pageCount,
  spreads: bookSpreads(pageCount).map(blankSpread),
});

export const canAddSheet = (book: BookDocument) => book.pageCount + 4 <= MAX_PAGES;

/** Adds one folded sheet: two blank spreads at the end of the inside. */
export const addSheet = (book: BookDocument): BookDocument => ({
  ...book,
  pageCount: book.pageCount + 4,
  spreads: [...book.spreads, blankSpread(), blankSpread()],
});

/** The last sheet can go while its two spreads are blank. */
export const canRemoveSheet = (book: BookDocument) =>
  book.pageCount - 4 >= MIN_PAGES && book.spreads.slice(-2).every((spread) => spread.elements.length === 0);
export const removeSheet = (book: BookDocument): BookDocument => ({ ...book, pageCount: book.pageCount - 4, spreads: book.spreads.slice(0, -2) });

/** Inside spreads can trade places; the cover (0) stays outside. */
export const canMoveSpread = (book: BookDocument, index: number, by: 1 | -1) =>
  index > 0 && index + by > 0 && index + by < book.spreads.length;
export function moveSpread(book: BookDocument, index: number, by: 1 | -1): BookDocument {
  if (!canMoveSpread(book, index, by)) return book;
  const spreads = [...book.spreads];
  [spreads[index], spreads[index + by]] = [spreads[index + by], spreads[index]];
  return { ...book, spreads };
}
/** Takes out an inside spread. Paper comes in fours, so a blank one fills up the end. */
export const takeOutSpread = (book: BookDocument, index: number): BookDocument =>
  index > 0 ? { ...book, spreads: [...book.spreads.filter((_, i) => i !== index), blankSpread()] } : book;

export const spreadOfPage = (page: number, pageCount: number) => (page === pageCount ? 0 : Math.floor(page / 2));
/** Where a page starts inside its spread. */
export const pageOffset = (page: number) => (page % 2 === 1 ? PAGE_WIDTH_MM : 0);

/** The upright box around a turned element. */
export function bounds({ x, y, w, h, rotation }: PageElement) {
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
    const elements = book.spreads[spreadOfPage(page, book.pageCount)].elements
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
export function hasShortBleed(element: PageElement): boolean {
  if (element.type !== "image" || element.rotation % 180 !== 0) return false;
  const NEAR_MM = 1;
  const box = bounds(element);
  const short = (gapInside: number) => gapInside < NEAR_MM && gapInside > -BLEED_MM + 1e-6;
  return (
    short(box.top) || short(PAGE_HEIGHT_MM - box.bottom) ||
    // The fold is not cut, so it needs no bleed.
    short(box.left) || short(SPREAD_WIDTH_MM - box.right)
  );
}

/** True when letters, not just the empty part of their box, sit on the fold. */
export function textOnFold(element: PageElement): boolean {
  if (element.type !== "text") return false;
  if (element.rotation !== 0) {
    const box = bounds(element);
    return box.left < PAGE_WIDTH_MM && box.right > PAGE_WIDTH_MM;
  }
  const fold = PAGE_WIDTH_MM - element.x;
  return layoutText(element).lines.some((line) => line.x < fold && line.x + line.width > fold);
}
