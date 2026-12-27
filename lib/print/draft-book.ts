import { type BookDocument, createBook, fillFrame, pageOffset, spreadOfPage } from "./book";
import { PAGES_PER_SHEET, safeArea } from "./booklet";
import { roundMm } from "./frame";
import { coverCrop } from "./image-fit";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement, type TextElement } from "./page-schema";
import { layoutText } from "./text-layout";
import { ptToMm } from "./units";

type Photo = { id: string; width: number; height: number };
export type DraftMemory = { id: string; caption: string; byline: string; photos: Photo[] };
type Box = { x: number; y: number; w: number; h: number };
type Drawn = Omit<Extract<PageElement, { type: "image" }>, "id" | "zIndex"> | Omit<TextElement, "id" | "zIndex">;
/** Draws one page; `left` is the page's own left edge within the spread. */
type DraftPage = (page: number, left: number) => Drawn[];

export const DRAFT_MAX_PAGES = 64;
const DRAFT_MIN_PAGES = 8;
const PHOTOS_PER_PAGE = 4;
const GAP = 3;
const INK = "#22241f";
const SOFT = "#686a63";
const TOP = 14;
const BOTTOM = PAGE_HEIGHT_MM - 12;
const WIDTH = safeArea(1).w;
const BYLINE_H = 6;
const CAPTION_MAX_H = 62;

const image = (photo: Photo, box: Box): Drawn => {
  const frame = { x: roundMm(box.x), y: roundMm(box.y), w: roundMm(box.w), h: roundMm(box.h) };
  return { type: "image", ...frame, rotation: 0, assetId: photo.id, crop: coverCrop(photo, frame) };
};
const text = (value: string, box: Box, style: Partial<TextElement>): Drawn => ({
  type: "text", rotation: 0, text: value, fontId: "pretendard-regular", sizePt: 11, lineHeight: 1.6, color: INK, align: "left",
  x: roundMm(box.x), y: roundMm(box.y), w: roundMm(box.w), h: roundMm(box.h), ...style,
});
const byline = (memory: DraftMemory, x: number, y: number) =>
  text(memory.byline, { x, y, w: WIDTH, h: BYLINE_H }, { memoryId: memory.id, sizePt: 8.5, lineHeight: 1.4, color: SOFT });

const wrap = (caption: string, sizePt: number) =>
  layoutText({ text: caption, sizePt, w: WIDTH, h: PAGE_HEIGHT_MM, lineHeight: 1.6, fontId: "pretendard-regular", align: "left" });

/** One photo keeps its shape unless it is very long; more photos share the space. */
function arrange(photos: Photo[], x: number, height: number): Drawn[] {
  const half = (WIDTH - GAP) / 2;
  const ratio = (photo: Photo) => photo.width / photo.height;
  if (photos.length === 1) {
    const [photo] = photos;
    const natural = WIDTH / ratio(photo);
    // Trim up to a quarter to use the full width; beyond that show it whole.
    const whole = height / natural < 0.75;
    const w = whole ? height * ratio(photo) : WIDTH;
    return [image(photo, { x: x + (WIDTH - w) / 2, y: TOP, w, h: Math.min(height, natural) })];
  }
  if (photos.length === 2 && photos.every((photo) => ratio(photo) < 1)) {
    const h = Math.min(height, half / Math.min(...photos.map(ratio)));
    return photos.map((photo, i) => image(photo, { x: x + i * (half + GAP), y: TOP, w: half, h }));
  }
  const h = (height - GAP) / 2;
  const lower = TOP + h + GAP;
  if (photos.length === 2) return photos.map((photo, i) => image(photo, { x, y: i ? lower : TOP, w: WIDTH, h }));
  const boxes = photos.length === 3
    ? [{ x, y: TOP, w: WIDTH }, { x, y: lower, w: half }, { x: x + half + GAP, y: lower, w: half }]
    : [0, 1, 2, 3].map((i) => ({ x: x + (i % 2) * (half + GAP), y: i < 2 ? TOP : lower, w: half }));
  return photos.map((photo, i) => image(photo, { ...boxes[i], h }));
}

function photoPage(memory: DraftMemory, photos: Photo[], caption: string): DraftPage {
  return (page, left) => {
    const x = left + safeArea(page).x;
    const [only] = photos;
    // A lone upright photo without words gets the whole page.
    if (photos.length === 1 && !caption && only.width < only.height && only.height / only.width < 1.8) {
      return [image(only, fillFrame(left ? "right" : "left"))];
    }
    const captionH = caption ? wrap(caption, 11).heightMm + 1 : 0;
    const drawn = arrange(photos, x, BOTTOM - TOP - 5 - BYLINE_H - captionH);
    const under = Math.max(...drawn.map((element) => element.y + element.h)) + 5;
    return [
      ...drawn,
      ...(caption ? [text(caption, { x, y: under, w: WIDTH, h: captionH }, { memoryId: memory.id })] : []),
      byline(memory, x, under + captionH),
    ];
  };
}

/** Long letters run over as many pages as they need. */
function letterPages(memory: DraftMemory): DraftPage[] {
  const sizePt = [...memory.caption].length <= 200 ? 13 : 11;
  const lines = wrap(memory.caption, sizePt).lines.map((line) => line.text);
  const y = TOP + 16;
  const perPage = Math.floor((BOTTOM - y) / ptToMm(sizePt * 1.6));
  // A short letter keeps its own line breaks, so it can still be reworded easily.
  const parts = lines.length <= perPage
    ? [memory.caption]
    : Array.from({ length: Math.ceil(lines.length / perPage) }, (_, i) => lines.slice(i * perPage, (i + 1) * perPage).join("\n"));
  return parts.map((part, i) => (page, left) => {
    const x = left + safeArea(page).x;
    return [
      ...(i === 0 ? [byline(memory, x, TOP)] : []),
      text(part, { x, y, w: WIDTH, h: BOTTOM - y }, { memoryId: memory.id, sizePt }),
    ];
  });
}

function pagesOf(memory: DraftMemory): DraftPage[] {
  if (!memory.photos.length) return letterPages(memory);
  // Words too long to sit under a photo get their own page after it.
  const under = wrap(memory.caption, 11).heightMm <= CAPTION_MAX_H;
  const pages = Array.from({ length: Math.ceil(memory.photos.length / PHOTOS_PER_PAGE) }, (_, i) =>
    photoPage(memory, memory.photos.slice(i * PHOTOS_PER_PAGE, (i + 1) * PHOTOS_PER_PAGE), i === 0 && under ? memory.caption : ""),
  );
  return under ? pages : [...pages, ...letterPages(memory)];
}

function cover(title: string, photo: Photo | undefined): Drawn[] {
  const x = PAGE_WIDTH_MM + safeArea(1).x;
  const style = { fontId: "pretendard-bold", sizePt: 25, lineHeight: 1.3 } as const;
  const back = text("책팔자.", { x: 0, y: 188, w: PAGE_WIDTH_MM, h: 6 }, { sizePt: 9, lineHeight: 1.4, align: "center", fontId: "pretendard-bold" });
  if (!photo) return [text(title, { x, y: 30, w: WIDTH, h: 60 }, style), back];
  const frame = { ...fillFrame("right"), h: 143 };
  return [image(photo, frame), text(title, { x, y: 150, w: WIDTH, h: 48 }, style), back];
}

export const draftPageCount = (memories: DraftMemory[]) => {
  const pages = memories.flatMap(pagesOf).length + 2; // the two covers
  return Math.max(DRAFT_MIN_PAGES, Math.ceil(pages / PAGES_PER_SHEET) * PAGES_PER_SHEET);
};

/** A first version of the book, in the given order; null when it would be too thick. */
export function draftBook(title: string, memories: DraftMemory[]): BookDocument | null {
  const pageCount = draftPageCount(memories);
  if (pageCount > DRAFT_MAX_PAGES) return null;
  const book = createBook(pageCount);
  let n = 0;
  const put = (spread: number, drawn: Drawn[]) => {
    const { elements } = book.spreads[spread];
    elements.push(...drawn.filter((element) => element.type !== "text" || element.text).map((element) => ({ ...element, id: `el-${++n}`, zIndex: elements.length }) as PageElement));
    elements.forEach((element, i) => { element.zIndex = i; });
  };
  put(0, cover(title, memories.flatMap((memory) => memory.photos)[0]));
  memories.flatMap(pagesOf).forEach((draw, i) => {
    const page = i + 2;
    put(spreadOfPage(page, pageCount), draw(page, pageOffset(page)));
  });
  return book;
}

type Usable = { assets: ReadonlySet<string>; memories: ReadonlySet<string> };
const allowed = ({ assets, memories }: Usable) => (element: PageElement) =>
  element.type === "image" ? assets.has(element.assetId)
  : element.type === "text" && element.memoryId ? memories.has(element.memoryId)
  : true;

/** Takes out photos and words that were deleted or may no longer be in the book. */
export function withoutLost(book: BookDocument, usable: Usable): { book: BookDocument; removed: number } {
  let removed = 0;
  const spreads = book.spreads.map((spread) => {
    const elements = spread.elements.filter(allowed(usable));
    removed += spread.elements.length - elements.length;
    return elements.length === spread.elements.length ? spread : { ...spread, elements };
  });
  return { book: removed ? { ...book, spreads } : book, removed };
}

