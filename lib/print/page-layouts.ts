import { newId } from "@/lib/new-id";
import { bounds, fillFrame, pageOffset } from "./book";
import { type Frame, rotate, roundMm } from "./frame";
import { coverCrop } from "./image-fit";
import { type Design, FIRST_LINE_MM, LINES_MM } from "./materials";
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

/** Where a text has to begin, at `y` or just below, for its words to stand on the lines of lined paper. */
export function onLines(y: number, letters: Letters): number {
  const ABOVE_MM = 1;
  const down = layoutText({ text: "가", w: 100, h: 1, align: "left", ...letters }).lines[0].baseline + ABOVE_MM;
  return roundMm(FIRST_LINE_MM + Math.ceil((y + down - FIRST_LINE_MM) / LINES_MM - 0.01) * LINES_MM - down);
}
/** Paper that a letter gives up so that it can stand on lines. */
export const linedLoss = (theme: Theme) => (theme.letterPaper?.design === "paper-lines" ? LINES_MM * 2 : 0);

/** Date and words, from the top of a box down. */
function wordsPart(theme: Theme, words: PageWords | null, letters: Letters, box: { x: number; y: number; w: number }, lined = false): { elements: PageElement[]; height: number } {
  const elements: PageElement[] = [];
  let y = box.y;
  const more = words?.memoryId ? { memoryId: words.memoryId } : {};
  if (words?.date) {
    const { as, color, ...style } = theme.date;
    if (lined) y = onLines(y, style);
    const date = textPart(dateText(words.date, as), style, color ?? (as === "big" ? theme.ink : theme.soft), { ...box, y }, theme.align, more);
    elements.push(date);
    // On lined paper the words take the very next line.
    y += lined ? 1.5 : date.h + (as === "big" ? 1 : 1.5);
  }
  if (words?.text) {
    if (lined) y = onLines(y, letters);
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
/**
 * Two photos the way a magazine has them: a wide one to the edges at the top, or at
 * the foot where it comes second, and the other one whole in what is left.
 */
function largeAndWhole([first, second]: PagePhoto[], area: Box, page: number, foot: number): Box[] | null {
  const WIDE = 1.3;
  const LEAST_MM = 70;
  const fill = pageFill(page);
  const wide = ratioOf(first) >= WIDE ? first : !foot && ratioOf(second) >= WIDE ? second : null;
  if (!wide) return null;
  const h = roundMm(fill.w / ratioOf(wide));
  const GAP_MM = 6;
  const top = wide === first ? fill.y + h + GAP_MM : area.y;
  const bottom = wide === first ? area.y + area.h - foot : fill.y + fill.h - h - GAP_MM;
  if (bottom - top < LEAST_MM) return null;
  const [other] = inRows([wide === first ? second : first], { ...area, y: top, h: bottom - top }, 0, false);
  const whole = { ...other, x: roundMm(page % 2 ? area.x + area.w - other.w : area.x) };
  return wide === first ? [{ x: fill.x, y: fill.y, w: fill.w, h }, whole] : [whole, { x: fill.x, y: roundMm(fill.y + fill.h - h), w: fill.w, h }];
}
/** To the cut edges and beyond, on one page. */
export const pageFill = (page: number) => fillFrame(page % 2 ? "right" : "left");
/** Less than this of a photo is never shown without being asked. */
export const KEEP = 0.75;

/** Everything on one page, or on both for "spread". Turning and order are set; the ids are new. */
export function arrange(layout: PageLayout, theme: Theme, page: number, photos: PagePhoto[], words: PageWords | null, nth = 0, /** Kept free under the photos, for words that are there already. */ foot = 0): PageElement[] {
  const shown = photos.slice(0, PAGE_LAYOUTS[layout].photos);
  const area = clearArea(theme, page);
  const stacked = (elements: PageElement[]) => elements.map((element, i) => ({ ...element, zIndex: i + 1 }));
  if (layout === "spread") return stacked(shown.map((photo) => photoPart(photo, fillFrame("both"))));
  if (layout === "full") return stacked(shown.map((photo) => photoPart(photo, pageFill(page))));
  if (layout === "letter") {
    const long = words && wordsHeight(theme, words, theme.body, area.w) > area.h * 0.45;
    const y = area.y + (long ? 0 : area.h * 0.22);
    return stacked(wordsPart(theme, words, theme.body, { ...area, y }, linedLoss(theme) > 0).elements);
  }
  const letters = layout === "story" ? theme.body : theme.note;
  const GAP_MM = 6;
  const under = (w: number) => (words ? wordsHeight(theme, words, letters, w) + GAP_MM : foot);
  const height = under(area.w);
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
  if (theme.photo === "bleed" && shown.length === 2 && layout !== "story") {
    const frames = largeAndWhole(shown, area, page, height);
    if (frames) return stacked([...frames.map((frame, i) => photoPart(shown[i], frame)), ...wordsPart(theme, words, letters, { ...area, y: Math.max(...frames.map(({ y, h }) => y + h)) + GAP_MM }).elements]);
  }
  // Narrow photos lie at the outer edge of their page, so that what is left over is at the fold on both.
  // The words under them begin where they do.
  const outer = theme.align === "left" && page % 2 === 1 && layout !== "story";
  const NARROW_MM = 70;
  let column = area.w;
  let frames: Box[] = [];
  for (let i = 0; i < 6; i++) {
    const space = Math.max(40, area.h - under(column));
    frames = inRows(shown, { ...area, h: Math.min(space, layout === "story" ? 80 : space) }, theme.gap, false);
    const wide = Math.max(...frames.map(({ x, w }) => x + w)) - Math.min(...frames.map(({ x }) => x));
    const next = outer ? Math.max(NARROW_MM, wide) : area.w;
    if (Math.abs(next - column) < 0.5) break;
    column = next;
  }
  const right = area.x + area.w;
  const used = Math.max(...frames.map((frame) => frame.y + frame.h)) - area.y;
  // Photos and words are one block, a little above the middle.
  const down = layout === "story" ? 0 : (area.h - used - under(column)) * (words || foot ? 0.4 : 0.5);
  const start = Math.min(...frames.map(({ x }) => x));
  const across = theme.align !== "left" ? 0 : outer ? right - Math.max(...frames.map(({ x, w }) => x + w)) : area.x - start;
  const placed = frames.map((frame) => ({ ...frame, x: roundMm(frame.x + across), y: roundMm(frame.y + down) }));
  return stacked([
    ...placed.flatMap((frame, i) => (theme.photo === "framed" ? framed(shown[i], frame) : [photoPart(shown[i], frame)])),
    ...wordsPart(theme, words, letters, { x: outer ? Math.min(start + across, right - column) : area.x, w: column, y: area.y + down + used + GAP_MM }).elements,
  ]);
}

type Block = { parts: PageElement[]; area: Box };
/** Moves everything on a page, if it stays on the clear paper. */
function moved({ parts, area }: Block, by: number): PageElement[] | null {
  const boxes = parts.map(bounds);
  const [start, end] = [Math.min(...boxes.map(({ top }) => top)), Math.max(...boxes.map(({ bottom }) => bottom))];
  if (start + by < Math.min(start, area.y) - 0.05 || end + by > Math.max(end, area.y + area.h) + 0.05) return null;
  return Math.abs(by) < 0.05 ? parts : parts.map((part) => ({ ...part, y: roundMm(part.y + by) }));
}
/** The top of the first letters, not of the box around them. */
function lettersTop(parts: PageElement[]): number {
  const text = parts.find((part): part is TextElement => part.type === "text")!;
  const CAP = 0.72;
  return text.y + layoutText(text).lines[0].baseline - CAP * text.sizePt * (25.4 / 72);
}
/**
 * Two facing pages as one picture: photos of about the same height begin on one line,
 * others end on one, and a letter begins where the photo beside it does.
 */
export function levelled(theme: Theme, left: Block, right: Block): [PageElement[], PageElement[]] {
  const pair = [left, right];
  const same: [PageElement[], PageElement[]] = [left.parts, right.parts];
  if (!left.parts.length || !right.parts.length) return same;
  const looks = pair.map(({ parts }) => {
    const photos = parts.filter((part) => part.type === "image" || (part.type === "shape" && theme.photo === "framed")).map(bounds);
    return photos.length ? { top: Math.min(...photos.map(({ top }) => top)), bottom: Math.max(...photos.map(({ bottom }) => bottom)) } : null;
  });
  // Photos to the edges of the paper have their line already.
  if (looks.some((look) => look && (look.top < 0 || look.bottom > PAGE_HEIGHT_MM))) return same;
  const [a, b] = looks;
  /** Moves one page so that its line comes to that of the other; the second choice is the other way around. */
  const meet = (lines: number[], first: 0 | 1, step = 0): [PageElement[], PageElement[]] | null => {
    for (const which of [first, 1 - first]) {
      const by = lines[1 - which] - lines[which];
      const done = moved(pair[which], step ? Math.round(by / step) * step : by);
      if (done) return which ? [left.parts, done] : [done, right.parts];
    }
    return null;
  };
  if (!a || !b) {
    const lines = looks.map((look, i) => look?.top ?? lettersTop(pair[i].parts));
    // The words move, and only by whole lines where the paper has them.
    return meet(lines, a ? 1 : !b && lines[0] < lines[1] ? 1 : 0, linedLoss(theme) ? LINES_MM : 0) ?? same;
  }
  const words = pair.map(({ parts }) => parts.some((part) => part.type === "text"));
  if (theme.photo === "polaroid") return meet([(a.top + a.bottom) / 2, (b.top + b.bottom) / 2], words[0] && !words[1] ? 1 : 0) ?? same;
  const [high, low] = [a.bottom - a.top, b.bottom - b.top];
  const upper = meet([a.top, b.top], a.top > b.top ? 0 : 1) ?? same;
  return Math.abs(high - low) < Math.max(high, low) * 0.12 ? upper : (meet([a.bottom, b.bottom], high < low ? 0 : 1) ?? upper);
}

/**
 * Puts what is on a page into another layout. Photos lose their old frames and tape;
 * words stay as they are and go under them; everything else is left where it is.
 */
export function rearranged(elements: PageElement[], layout: PageLayout, theme: Theme, page: number, photos: PagePhoto[], known: ReadonlySet<string>): PageElement[] {
  const pages = layout === "spread" ? [page - (page % 2), page - (page % 2) + 1] : [page];
  const here = (element: PageElement) => {
    const box = bounds(element);
    return pages.some((one) => Math.min(box.right, pageOffset(one) + PAGE_WIDTH_MM) - Math.max(box.left, pageOffset(one)) > Math.min(element.w, PAGE_WIDTH_MM) * 0.3);
  };
  const old = elements.filter((element) => element.type === "image" && known.has(element.assetId) && here(element));
  const groups = new Set(old.flatMap(({ groupId }) => groupId ?? []));
  const gone = new Set([...old, ...elements.filter((element) => element.type === "shape" && element.groupId && groups.has(element.groupId))].map(({ id }) => id));
  const rest = elements.filter(({ id }) => !gone.has(id)).map((element) => (element.groupId && groups.has(element.groupId) ? { ...element, groupId: undefined } : element));
  const GAP_MM = 6;
  const BETWEEN_MM = 1.5;
  const words = layout === "spread" || layout === "full" ? [] : rest.filter((element): element is TextElement => element.type === "text" && !element.groupId && !element.locked && here(element)).sort((a, b) => a.y - b.y);
  const foot = words.reduce((sum, { h }) => sum + h + BETWEEN_MM, words.length ? GAP_MM - BETWEEN_MM : 0);
  const placed = arrange(layout, theme, page, photos, null, page, foot);
  const area = clearArea(theme, page);
  let y = Math.max(...placed.map((element) => bounds(element).bottom)) + GAP_MM;
  // Too many words to go under the photos stay where they were.
  const fits = y - GAP_MM + foot <= PAGE_HEIGHT_MM - 8;
  const start = Math.min(...placed.filter(({ type }) => type === "image").map(({ x }) => x));
  const at = new Map(words.map((text) => {
    const x = theme.align === "center" ? area.x + (area.w - text.w) / 2 : Math.min(Math.max(area.x, start), area.x + area.w - text.w);
    const next = [text.id, { x: roundMm(x), y: roundMm(y) }] as const;
    y += text.h + BETWEEN_MM;
    return next;
  }));
  const top = Math.max(0, ...rest.filter(({ zIndex }) => zIndex > 0).map(({ zIndex }) => zIndex));
  // Under the words and drawings that stay.
  const lift = placed.length + 1;
  return [
    ...rest.map((element) => (element.zIndex <= 0 ? element : { ...element, zIndex: element.zIndex + lift, ...(fits && at.get(element.id)) })),
    ...placed.map((element) => ({ ...element, zIndex: Math.min(element.zIndex, top + lift) })),
  ] as PageElement[];
}
