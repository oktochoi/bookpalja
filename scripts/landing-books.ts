// Makes the sample books of the front page with the app's own book model and
// print renderer, so that they are what the editor really makes.
// Run with `npm run landing:books` after changing a photo or a page.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import sharp from "sharp";
import { type BookDocument, bookToPages, createBook, fillFrame } from "../lib/print/book";
import { THEME_COLORS, themeCover } from "../lib/print/covers";
import { draftBook } from "../lib/print/draft";
import { coverCrop } from "../lib/print/image-fit";
import type { ImageElement, PageElement, ShapeElement, StrokeElement, TextElement } from "../lib/print/page-schema";
import { renderPagesPdf } from "../lib/print/render-pdf";
import { type ThemeId, themeOf } from "../lib/print/themes";

const PHOTOS = "assets/landing/photos";
const OUT = "assets/landing";
const PAGE_PX = 1100;
const R = 148; // where the right page starts
const INK = "#22241f";

let count = 0;
const base = () => ({ id: `part-${++count}`, zIndex: count, rotation: 0 });
type Box = { x: number; y: number; w: number; h: number };
async function picture(name: string, box: Box, more: Partial<ImageElement> = {}, focus?: { x: number; y: number }): Promise<ImageElement> {
  const { width, height } = await sharp(`${PHOTOS}/${name}.jpg`).metadata();
  return { type: "image", ...base(), ...box, assetId: name, crop: coverCrop({ width, height }, box, focus), ...more };
}
const words = (text: string, x: number, y: number, w: number, more: Partial<TextElement> = {}): TextElement => ({
  type: "text", ...base(), x, y, w, h: 60, text, fontId: "gowun-batang", sizePt: 10, lineHeight: 1.75, color: INK, align: "left", ...more,
});
const shape = (design: ShapeElement["design"], color: string, box: Box, more: Partial<ShapeElement> = {}): ShapeElement => ({ type: "shape", ...base(), ...box, design, color, lineMm: 0, ...more });
const paper = (color: string, area: "left" | "right" | "both"): ShapeElement => ({ ...shape("paper-plain", color, fillFrame(area)), rotation: 0, zIndex: -1 });
/** A line drawn by hand, through points in mm of the spread. */
function ink(points: [number, number][], color: string, widthMm = 0.7): StrokeElement {
  const x = Math.min(...points.map((p) => p[0])) - 1;
  const y = Math.min(...points.map((p) => p[1])) - 1;
  return { type: "stroke", ...base(), x, y, w: Math.max(...points.map((p) => p[0])) - x + 1, h: Math.max(...points.map((p) => p[1])) - y + 1, points: points.map(([px, py]) => [px - x, py - y, 0.5]), pressureSource: "simulated", widthMm, color };
}
const heart = (cx: number, cy: number, size: number): [number, number][] => Array.from({ length: 41 }, (_, i) => {
  const t = (i / 40) * Math.PI * 2 + 0.12;
  return [cx + (size * 16 * Math.sin(t) ** 3) / 16, cy - (size * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))) / 16];
});

/** Openings decorated by hand, with what the editor has. */
const BOOKS: Record<string, () => Promise<PageElement[]>> = {
  friends: async () => [
    await picture("shore", fillFrame("left"), {}, { x: 0.36, y: 0.5 }),
    await picture("brunch", { x: R + 16, y: 20, w: 84, h: 100 }, { borderMm: 4, footMm: 14, borderColor: "#f3ecdd", rotation: -2.5 }),
    { ...shape("tape-plain", "#9db8e8", { x: R + 42, y: 13, w: 34, h: 9 }), rotation: -5, opacity: 0.85 },
    words("발자국은 금방 지워졌는데\n그날 아침은 아직도 생생하다.", R + 20, 132, 110, { fontId: "nanum-pen", sizePt: 26, lineHeight: 1.35 }),
    await picture("watermelon", { x: R + 84, y: 160, w: 46, h: 34 }, { rotation: 3 }),
    ink(heart(R + 30, 175, 6), "#3b51ce", 0.8),
  ],
  // Still being made: friends hold two of its parts on the front page.
  making: async () => [
    paper("#f3ecdd", "both"),
    await picture("tent", { x: 16, y: 24, w: 116, h: 78 }, {}, { x: 0.5, y: 0.6 }),
    words("텐트 치는 데만\n두 시간 걸렸다", 18, 116, 112, { fontId: "gaegu-bold", sizePt: 28, lineHeight: 1.35 }),
    shape("sun", "#e58a4e", { x: 96, y: 160, w: 26, h: 26 }),
    await picture("campfire", { x: R + 26, y: 22, w: 96, h: 76 }, { borderMm: 3, borderColor: "#ffffff", rotation: 2.5 }, { x: 0.6, y: 0.5 }),
    await picture("picnic", { x: R + 16, y: 116, w: 62, h: 76 }, { rotation: -3, borderMm: 3, borderColor: "#ffffff" }, { x: 0.5, y: 0.6 }),
    words("다음엔\n캠핑 의자 꼭 챙기기", R + 84, 138, 60, { fontId: "nanum-pen", sizePt: 26, lineHeight: 1.3 }),
  ],
};

/** What the app itself makes of these photos when somebody chooses the style. */
const DRAFTS: Record<string, { style: ThemeId; title: string; cover: string; /** Which opening is shown; the cover is 0. */ spread: number; memories: [date: string, caption: string, photos: string[]][] }> = {
  travel: {
    style: "magazine", title: "바다까지 세 시간", cover: "coast", spread: 1,
    memories: [["2026-08-14", "해 지기 전에 도착하는 게 목표였다.", ["car"]], ["2026-08-14", "", ["dune"]], ["2026-08-15", "", ["shore"]]],
  },
  club: {
    style: "classic", title: "산악부 스물한 번째 가을", cover: "hiker", spread: 1,
    memories: [["2026-10-17", "정상에서는 아무도 말이 없었다.", ["sunset"]], ["2026-10-18", "먼저 내려간 사람이 라면을 끓여 두기로 했다.", ["hiker"]]],
  },
  two: {
    style: "diary", title: "둘의 토요일", cover: "chairs", spread: 1,
    memories: [["2026-12-05", "늘 앉던 자리", ["latte"]], ["2026-12-12", "다음 겨울에도 여기 있기로 했다. 약속은 네가 먼저 했다.", ["sparkler"]]],
  },
};
/** As large as a phone takes them, so that the draft is what such photos would give. */
async function photoOf(name: string) {
  const { width, height } = await sharp(`${PHOTOS}/${name}.jpg`).metadata();
  const k = 4000 / Math.max(width, height);
  return { id: name, width: Math.round(width * k), height: Math.round(height * k) };
}
async function draft({ style, title, cover, memories }: (typeof DRAFTS)[string]) {
  return draftBook({
    theme: themeOf(style), cover: themeCover(style, title, THEME_COLORS[style], await photoOf(cover)),
    memories: await Promise.all(memories.map(async ([date, caption, photos], i) => ({ id: `memory-${i}`, date, caption, photos: await Promise.all(photos.map(photoOf)) }))),
  }).book;
}

const loadAsset = async (name: string) => readFileSync(`${PHOTOS}/${name}.jpg`);
function drawn(elements: PageElement[]) {
  const book = createBook(8);
  book.spreads[1].elements = elements;
  return book;
}
async function print(book: BookDocument, pages: number[], file: string) {
  const all = bookToPages(book, 0);
  const { pdf, warnings } = await renderPagesPdf(pages.map((page) => all[page - 1]), { format: "digital", loadAsset });
  for (const { code, detail } of warnings) if (code !== "low-resolution") console.warn(file, code, detail);
  const doc = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise;
  const height = Math.round((PAGE_PX * 210) / 148);
  const whole = createCanvas(PAGE_PX * pages.length, height);
  for (let i = 0; i < pages.length; i++) {
    const page = await doc.getPage(i + 1);
    const canvas = createCanvas(PAGE_PX, height);
    await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport: page.getViewport({ scale: PAGE_PX / page.view[2] }) }).promise;
    whole.getContext("2d").drawImage(canvas, i * PAGE_PX, 0);
  }
  writeFileSync(`${OUT}/${file}.webp`, await sharp(whole.toBuffer("image/png")).webp({ quality: 80 }).toBuffer());
}

mkdirSync(OUT, { recursive: true });
for (const [name, open] of Object.entries(BOOKS)) await print(drawn(await open()), [2, 3], `${name}-open`);
for (const [name, one] of Object.entries(DRAFTS)) {
  const book = await draft(one);
  await print(book, [1], `${name}-cover`);
  await print(book, [one.spread * 2, one.spread * 2 + 1], `${name}-open`);
}
