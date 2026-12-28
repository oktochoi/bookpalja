import { newId } from "@/lib/new-id";
import { bounds, fillFrame, pageOffset } from "./book";
import { type Frame, rotate, roundMm } from "./frame";
import { coverCrop } from "./image-fit";
import type { Design } from "./materials";
import { BLEED_MM, PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement, type ShapeElement, type TextElement } from "./page-schema";
import { layoutText } from "./text-layout";
import type { Letters, Theme } from "./themes";

export type PagePhoto = { id: string; width: number; height: number };
/** Words of a memory. `date` is YYYY-MM-DD. */
export type PageWords = { memoryId?: string; text: string; date: string | null };

/** Ready-made pages. They only place things; everything stays movable. */
export const PAGE_LAYOUTS = {
  one: { name: "사진 한 장", least: 1, photos: 1, words: false },
  two: { name: "사진 두 장", least: 2, photos: 2, words: false },
  three: { name: "사진 세 장", least: 3, photos: 3, words: false },
  four: { name: "사진 네 장", least: 4, photos: 4, words: false },
  full: { name: "가득 채우기", least: 1, photos: 1, words: false },
  spread: { name: "두 쪽 가득", least: 1, photos: 1, words: false },
  caption: { name: "사진과 짧은 글", least: 1, photos: 1, words: true },
  story: { name: "사진과 긴 글", least: 1, photos: 2, words: true },
  polaroid: { name: "폴라로이드", least: 1, photos: 4, words: true },
  letter: { name: "편지", least: 0, photos: 0, words: true },
} as const;
export type PageLayout = keyof typeof PAGE_LAYOUTS;

type Box = { x: number; y: number; w: number; h: number };
type Size = { w: number; h: number };
const ratioOf = ({ width, height }: PagePhoto) => width / height;
/** How much of a photo is left when it fills a frame. */
export const kept = (photo: PagePhoto, { w, h }: Size) => {
  const ratio = ratioOf(photo) / (w / h);
  return Math.min(ratio, 1 / ratio);
};

/** Every way to put them into rows without changing their order. */
const rowings = (count: number): number[][] => (count === 0 ? [[]] : Array.from({ length: count }, (_, i) => i + 1).flatMap((first) => rowings(count - first).map((rest) => [first, ...rest])));
/** Whole photos in rows of one width: the rows that make them largest without leaving one tiny. */
export function inRows(photos: PagePhoto[], box: Box, gap: number, middle = true): Box[] {
  let best: { score: number; frames: Box[]; height: number } = { score: -1, frames: [], height: 0 };
  for (const rows of rowings(photos.length)) {
    let at = 0;
    const lines = rows.map((count) => photos.slice(at, (at += count)));
    const heights = lines.map((line) => (box.w - gap * (line.length - 1)) / line.reduce((sum, photo) => sum + ratioOf(photo), 0));
    const room = box.h - gap * (rows.length - 1);
    const share = Math.min(1, room / heights.reduce((sum, height) => sum + height, 0));
    if (room <= 0) continue;
    const frames: Box[] = [];
    let y = 0;
    lines.forEach((line, i) => {
      const h = heights[i] * share;
      const width = line.reduce((sum, photo) => sum + ratioOf(photo) * h, 0) + gap * (line.length - 1);
      let x = (box.w - width) / 2;
      for (const photo of line) {
        frames.push({ x, y, w: ratioOf(photo) * h, h });
        x += ratioOf(photo) * h + gap;
      }
      y += h + gap;
    });
    const areas = frames.map(({ w, h }) => w * h);
    const area = areas.reduce((sum, one) => sum + one, 0);
    const score = area * Math.sqrt(Math.min(...areas) / (area / areas.length));
    if (score > best.score) best = { score, frames, height: y - gap };
  }
  const down = middle ? (box.h - best.height) / 2 : 0;
  return best.frames.map(({ x, y, w, h }) => ({ x: roundMm(box.x + x), y: roundMm(box.y + down + y), w: roundMm(w), h: roundMm(h) }));
}

export const heightOf = (text: string, letters: Letters, w: number) => layoutText({ text, w, h: 1, align: "left", ...letters }).heightMm;
const textPart = (text: string, letters: Letters, color: string, box: { x: number; y: number; w: number }, align: TextElement["align"], more: Partial<TextElement> = {}): TextElement => ({
  type: "text", id: newId(), zIndex: 0, rotation: 0, ...letters, text, color, align, x: roundMm(box.x), y: roundMm(box.y), w: roundMm(box.w), h: Math.ceil(heightOf(text, letters, box.w) * 10) / 10, ...more,
});
export const shapePart = (design: Design, color: string, box: Box, more: Partial<ShapeElement> = {}): ShapeElement => ({
  type: "shape", id: newId(), zIndex: 0, rotation: 0, design, color, lineMm: 0, x: roundMm(box.x), y: roundMm(box.y), w: roundMm(box.w), h: roundMm(box.h), ...more,
});
const photoPart = (photo: PagePhoto, box: Box, more: Partial<Frame> = {}): PageElement => ({ type: "image", id: newId(), zIndex: 0, rotation: 0, ...box, assetId: photo.id, crop: coverCrop(photo, box), ...more });
export const linePart = (color: string, x: number, y: number, w: number, lineMm = 0.4) => shapePart("line", color, { x, y: y - 1, w, h: 2 }, { lineMm });

/** Large enough to be a title, small enough that no word is cut and it fits. */
export function fitted(text: string, letters: Letters, w: number, h: number): Letters {
  const words = text.split(/\s+/);
  let { sizePt } = letters;
  const fits = () => heightOf(text, { ...letters, sizePt }, w) <= h && words.every((word) => layoutText({ text: word, w, h: 1, align: "left", ...letters, sizePt }).lines.length === 1);
  while (sizePt > 12 && !fits()) sizePt -= 1;
  return { ...letters, sizePt };
}

/** The paper of a page that is kept clear of its edges and of the fold. */
export function clearArea(theme: Theme, page: number): Box {
  const FOLD_MM = 3;
  const w = PAGE_WIDTH_MM - theme.side * 2 - FOLD_MM;
  return { x: pageOffset(page) + theme.side + (page % 2 ? FOLD_MM : 0), y: theme.top, w, h: PAGE_HEIGHT_MM - theme.top * 2 };
}
export function dateText(date: string, as: Theme["date"]["as"]) {
  const [year, month, day] = date.split("-").map(Number);
  return as === "numbers" ? `${year}. ${month}. ${day}` : as === "day" ? `${month}월 ${day}일` : as === "big" ? `${month}.${day}` : `${year}년 ${month}월 ${day}일`;
}

/** Date and words, from the top of a box down. */
function wordsPart(theme: Theme, words: PageWords | null, letters: Letters, box: { x: number; y: number; w: number }): { elements: PageElement[]; height: number } {
  const elements: PageElement[] = [];
  let y = box.y;
  const more = words?.memoryId ? { memoryId: words.memoryId } : {};
  if (words?.date) {
    const { as, color, ...style } = theme.date;
    const date = textPart(dateText(words.date, as), style, color ?? (as === "big" ? theme.ink : theme.soft), { ...box, y }, theme.align, more);
    elements.push(date);
    y += date.h + (as === "big" ? 1 : 1.5);
  }
  if (words?.text) {
    const text = textPart(words.text, letters, theme.ink, { ...box, y }, theme.align, more);
    elements.push(text);
    y += text.h;
  }
  return { elements, height: y - box.y };
}
export const wordsHeight = (theme: Theme, words: PageWords | null, letters: Letters, w: number) => wordsPart(theme, words, letters, { x: 0, y: 0, w }).height;

const TAPES = ["#9db8e8", "#f0b7a4", "#f4d27a", "#a9c3a0"];
const DOODLES: Design[] = ["heart", "sparkle", "flower", "star", "leaf"];
const TILTS = [-3, 2.5, 2, -2.5];
/** An instant photo: the whole picture on a white card, with tape over its top. The three stay together. */
function polaroid(photo: PagePhoto, cell: Box, nth: number): PageElement[] {
  const rotation = TILTS[nth % 4];
  const ratio = ratioOf(photo);
  // The card is drawn as wide or high as its cell allows when it is turned.
  const EDGE = 0.06;
  const FOOT = 0.2;
  const unit = Math.min((cell.w * 0.94) / (ratio + EDGE * 2), (cell.h * 0.9) / (1 + EDGE + FOOT));
  const [w, h] = [unit * (ratio + EDGE * 2), unit * (1 + EDGE + FOOT)];
  const centre = { x: cell.x + cell.w / 2, y: cell.y + cell.h / 2 + 2 };
  const groupId = newId();
  const on = (x: number, y: number, part: Size): Box => {
    const moved = rotate(x + part.w / 2 - w / 2, y + part.h / 2 - h / 2, rotation);
    return { x: roundMm(centre.x + moved.x - part.w / 2), y: roundMm(centre.y + moved.y - part.h / 2), w: roundMm(part.w), h: roundMm(part.h) };
  };
  const tape = { w: Math.min(26, w * 0.45), h: 6.5 };
  return [
    shapePart("rect", "#e4d9c3", on(0.7, 0.9, { w, h }), { rotation, groupId }),
    shapePart("rect", "#ffffff", on(0, 0, { w, h }), { rotation, groupId }),
    photoPart(photo, on(unit * EDGE, unit * EDGE, { w: unit * ratio, h: unit }), { rotation, ...({ groupId } as object) }),
    shapePart("tape-plain", TAPES[nth % 4], on((w - tape.w) / 2, -tape.h / 2, tape), { rotation: rotation - 3, groupId }),
  ];
}
function cells(count: number, box: Box): Box[] {
  const [half, high] = [box.w / 2, box.h / 2];
  if (count === 1) return [box];
  if (count === 2) return [{ ...box, w: box.w * 0.8, h: high }, { x: box.x + box.w * 0.2, y: box.y + high, w: box.w * 0.8, h: high }];
  if (count === 3) return [{ ...box, w: half, h: high }, { ...box, x: box.x + half, w: half, h: high }, { x: box.x + box.w * 0.15, y: box.y + high, w: box.w * 0.7, h: high }];
  return [0, 1, 2, 3].map((i) => ({ x: box.x + (i % 2) * half, y: box.y + Math.floor(i / 2) * high, w: half, h: high }));
}
/** White paper under a photo, a little larger than it. */
const framed = (photo: PagePhoto, box: Box): PageElement[] => {
  const EDGE_MM = 2.5;
  const groupId = newId();
  return [
    shapePart("rect", "#ffffff", box, { groupId }),
    { ...photoPart(photo, { x: roundMm(box.x + EDGE_MM), y: roundMm(box.y + EDGE_MM), w: roundMm(box.w - EDGE_MM * 2), h: roundMm(box.h - EDGE_MM * 2) }), groupId },
  ];
};
/** To the cut edges and beyond, on one page. */
export const pageFill = (page: number) => fillFrame(page % 2 ? "right" : "left");
/** Less than this of a photo is never shown without being asked. */
export const KEEP = 0.75;

/** Everything on one page, or on both for "spread". Turning and order are set; the ids are new. */
export function arrange(layout: PageLayout, theme: Theme, page: number, photos: PagePhoto[], words: PageWords | null, nth = 0): PageElement[] {
  const shown = photos.slice(0, PAGE_LAYOUTS[layout].photos);
  const area = clearArea(theme, page);
  const stacked = (elements: PageElement[]) => elements.map((element, i) => ({ ...element, zIndex: i + 1 }));
  if (layout === "spread") return stacked(shown.map((photo) => photoPart(photo, fillFrame("both"))));
  if (layout === "full") return stacked(shown.map((photo) => photoPart(photo, pageFill(page))));
  if (layout === "letter") {
    const long = words && wordsHeight(theme, words, theme.body, area.w) > area.h * 0.45;
    const y = area.y + (long ? 0 : area.h * 0.22);
    return stacked(wordsPart(theme, words, theme.body, { ...area, y }).elements);
  }
  const letters = layout === "story" ? theme.body : theme.note;
  const GAP_MM = 6;
  const height = words ? wordsHeight(theme, words, letters, area.w) + GAP_MM : 0;
  const room = Math.max(40, area.h - height);

  if (layout === "polaroid" || theme.photo === "polaroid") {
    const box = { ...area, h: Math.min(room, layout === "story" ? 80 : room) };
    const cards = cells(shown.length, box).flatMap((cell, i) => polaroid(shown[i], cell, nth + i));
    // Cards and words are one block in the middle, with something small beside the date.
    const end = Math.max(...cards.map((card) => bounds(card).bottom));
    const start = Math.min(...cards.map((card) => bounds(card).top));
    const down = roundMm(area.y + Math.max(0, (area.h - (end - start) - height) / 2) - start);
    const y = end + down + GAP_MM;
    const drawn = words?.date && theme.photo === "polaroid" ? [shapePart(DOODLES[nth % DOODLES.length], TAPES[(nth + 1) % 4], { x: area.x + area.w - 9, y: y - 1, w: 8, h: 8 }, { rotation: 10 })] : [];
    return stacked([...cards.map((card) => ({ ...card, y: roundMm(card.y + down) })), ...wordsPart(theme, words, letters, { ...area, y }).elements, ...drawn]);
  }
  // One photo to the edges, over its words.
  if (theme.photo === "bleed" && shown.length === 1 && words) {
    const fill = pageFill(page);
    const h = Math.min(fill.w / ratioOf(shown[0]), layout === "story" ? 90 : 150, PAGE_HEIGHT_MM - theme.top - height + BLEED_MM);
    if (kept(shown[0], { w: fill.w, h }) >= KEEP) {
      const box = { ...fill, h: roundMm(h) };
      return stacked([photoPart(shown[0], box), ...wordsPart(theme, words, letters, { ...area, y: box.y + box.h + GAP_MM }).elements]);
    }
  }
  const box = { ...area, h: Math.min(room, layout === "story" ? 80 : room) };
  // Photos and words are one block, a little above the middle.
  const frames = inRows(shown, box, theme.gap, false);
  const used = Math.max(...frames.map((frame) => frame.y + frame.h)) - box.y;
  const down = layout === "story" ? 0 : ((area.h - used - height) * (words ? 0.4 : 0.5));
  // The words under them begin at the left, so narrow photos do too.
  const left = theme.align === "left" ? Math.min(...frames.map((frame) => frame.x)) - area.x : 0;
  const placed = frames.map((frame) => ({ ...frame, x: roundMm(frame.x - left), y: roundMm(frame.y + down) }));
  return stacked([
    ...placed.flatMap((frame, i) => (theme.photo === "framed" ? framed(shown[i], frame) : [photoPart(shown[i], frame)])),
    ...wordsPart(theme, words, letters, { ...area, y: box.y + down + used + GAP_MM }).elements,
  ]);
}
