import { type BookMemory, usableIn } from "@/lib/books";
import { type BookDocument, bookSpreads, bounds, hasShortBleed, pageOffset, spreadOfPage, textOnFold } from "./book";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement } from "./page-schema";
import { layoutText } from "./text-layout";
import { type PageWarning, imageWarnings, textWarnings } from "./warnings";

type Code = PageWarning["code"] | "text-outside" | "gone";
/** One thing about one part of the book. */
export type Found = { code: Code; id: string; page: number; /** The photo, or the first words. */ assetId?: string; memoryId?: string; words?: string; detail: string };
export type PrintProblems = {
  empty: boolean;
  /** The order is refused as long as there is one of these. */
  stops: Found[];
  /** Printed as they are when that is what is wanted. */
  looks: Found[];
  /** Inside pages with nothing on them. */
  blankPages: number[];
  blankCover: boolean;
};

const EPSILON = 0.1;
/** Letters that the cut takes away. */
function textOutside(element: PageElement): boolean {
  if (element.type !== "text" || !element.text.trim()) return false;
  if (element.rotation !== 0) {
    const box = bounds(element);
    return box.left < -EPSILON || box.top < -EPSILON || box.right > PAGE_WIDTH_MM * 2 + EPSILON || box.bottom > PAGE_HEIGHT_MM + EPSILON;
  }
  const { lines, heightMm } = layoutText(element);
  return element.y < -EPSILON || element.y + heightMm > PAGE_HEIGHT_MM + EPSILON
    || lines.some((line) => line.width > 0 && (element.x + line.x < -EPSILON || element.x + line.x + line.width > PAGE_WIDTH_MM * 2 + EPSILON));
}

/**
 * Everything to know before a book is printed, the same on whatever way an order starts
 * and again on the server when it is placed. `memories`: what the maker may use now.
 */
export function printProblems(book: BookDocument, memories: BookMemory[]): PrintProblems {
  const usable = usableIn(memories);
  const printable = usableIn(memories.filter((memory) => memory.print_ok));
  const sizes = new Map(memories.flatMap((memory) => memory.photos.map((photo) => [photo.id, photo] as const)));
  const spreads = bookSpreads(book.pageCount);
  const stops: Found[] = [];
  const looks: Found[] = [];
  book.spreads.forEach(({ elements }, i) => {
    for (const el of elements) {
      const page = spreads[i][el.x + el.w / 2 < PAGE_WIDTH_MM ? 0 : 1];
      const part = { id: el.id, page, ...(el.type === "image" && { assetId: el.assetId }), ...(el.type === "text" && { words: el.text.trim().slice(0, 40), memoryId: el.memoryId }) };
      const from = el.type === "image" ? (["assets", el.assetId] as const) : el.type === "text" && el.memoryId ? (["memories", el.memoryId] as const) : null;
      if (from && !usable[from[0]].has(from[1])) { stops.push({ ...part, code: "gone", detail: "" }); continue; }
      if (from && !printable[from[0]].has(from[1])) stops.push({ ...part, code: "no-print-consent", detail: "" });
      const size = el.type === "image" && sizes.get(el.assetId);
      const found: { code: Code; detail: string }[] = el.type === "text" ? textWarnings(el) : el.type === "image" && size ? imageWarnings(el, size) : [];
      if (hasShortBleed(el)) found.push({ code: "short-bleed", detail: "" });
      if (textOnFold(el)) found.push({ code: "text-on-fold", detail: "" });
      if (textOutside(el)) found.push({ code: "text-outside", detail: "" });
      looks.push(...found.map(({ code, detail }) => ({ ...part, code, detail })));
    }
  });
  const blank = (page: number) => !book.spreads[spreadOfPage(page, book.pageCount)].elements.some((el) => {
    const box = bounds(el);
    const left = pageOffset(page);
    return box.right > left + 1 && box.left < left + PAGE_WIDTH_MM - 1;
  });
  return {
    empty: book.spreads.every((spread) => !spread.elements.length),
    stops, looks,
    blankPages: Array.from({ length: book.pageCount - 2 }, (_, i) => i + 2).filter(blank),
    blankCover: blank(1),
  };
}
export const canPrint = (problems: PrintProblems) => !problems.empty && !problems.stops.length;
export const worthALook = (problems: PrintProblems) => problems.looks.length > 0 || problems.blankPages.length > 0 || problems.blankCover;
