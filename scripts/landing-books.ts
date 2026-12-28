// Makes the sample books of the front page with the app's own book model and
// print renderer, so that they are what the editor really makes.
// Run with `npm run landing:books` after changing a photo or a page.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import sharp from "sharp";
import { bookToPages, createBook, fillFrame } from "../lib/print/book";
import { coverCrop } from "../lib/print/image-fit";
import type { ImageElement, PageElement, ShapeElement, StrokeElement, TextElement } from "../lib/print/page-schema";
import { renderPagesPdf } from "../lib/print/render-pdf";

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

/** Each a cover, seen from the front, and one opening. */
const BOOKS: Record<string, { cover?: () => Promise<PageElement[]>; open: () => Promise<PageElement[]> }> = {
  friends: {
    open: async () => [
      await picture("shore", fillFrame("left"), {}, { x: 0.36, y: 0.5 }),
      await picture("brunch", { x: R + 16, y: 20, w: 84, h: 100 }, { borderMm: 4, footMm: 14, borderColor: "#f3ecdd", rotation: -2.5 }),
      { ...shape("tape-plain", "#9db8e8", { x: R + 42, y: 13, w: 34, h: 9 }), rotation: -5, opacity: 0.85 },
      words("발자국은 금방 지워졌는데\n그날 아침은 아직도 생생하다.", R + 20, 132, 110, { fontId: "nanum-pen", sizePt: 26, lineHeight: 1.35 }),
      await picture("watermelon", { x: R + 84, y: 160, w: 46, h: 34 }, { rotation: 3 }),
      ink(heart(R + 30, 175, 6), "#3b51ce", 0.8),
    ],
  },
  // Still being made: friends hold two of its parts on the front page.
  making: {
    open: async () => [
      paper("#f3ecdd", "both"),
      await picture("coast", { x: 16, y: 24, w: 116, h: 78 }, {}, { x: 0.5, y: 0.6 }),
      words("파도 소리에\n아무 말도 안 들렸던 날", 18, 116, 112, { fontId: "gaegu-bold", sizePt: 28, lineHeight: 1.35 }),
      shape("sun", "#e58a4e", { x: 96, y: 160, w: 26, h: 26 }),
      await picture("watermelon", { x: R + 26, y: 22, w: 96, h: 76 }, { borderMm: 3, borderColor: "#ffffff", rotation: 2.5 }),
      await picture("dune", { x: R + 16, y: 116, w: 62, h: 76 }, { rotation: -3, borderMm: 3, borderColor: "#ffffff" }, { x: 0.72, y: 1 }),
      words("다음엔\n캠핑 의자 꼭 챙기기", R + 84, 138, 60, { fontId: "nanum-pen", sizePt: 26, lineHeight: 1.3 }),
    ],
  },
  travel: {
    cover: async () => [
      await picture("coast", fillFrame("right"), {}, { x: 0.4, y: 0.5 }),
      words("바다까지\n세 시간", R + 14, 20, 110, { fontId: "gowun-batang-bold", sizePt: 34, lineHeight: 1.25 }),
    ],
    open: async () => [
      await picture("car", { x: 14, y: 38, w: 122, h: 82 }, {}, { x: 0.5, y: 0.4 }),
      words("해 지기 전에 도착하는 게 목표였다.", 14, 127, 124, { sizePt: 23, lineHeight: 1.5 }),
      await picture("dune", fillFrame("right"), {}, { x: 0.72, y: 0.6 }),
    ],
  },
  club: {
    cover: async () => [
      paper("#3b51ce", "right"),
      await picture("hiker", { x: R + 24, y: 30, w: 100, h: 100 }, {}, { x: 0.25, y: 0.6 }),
      words("산악부\n스물한 번째 가을", R + 24, 146, 110, { fontId: "do-hyeon", sizePt: 25, lineHeight: 1.3, color: "#ffffff" }),
    ],
    open: async () => [
      await picture("sunset", fillFrame("both"), {}, { x: 0.5, y: 0.6 }),
      words("정상에서는 아무도 말이 없었다.", R + 10, 184, 126, { fontId: "gowun-batang-bold", sizePt: 21, color: "#ffffff", align: "right" }),
    ],
  },
  two: {
    cover: async () => [
      paper("#f0b7b5", "right"),
      words("둘의 토요일", R + 14, 18, 120, { fontId: "song-myung", sizePt: 30, align: "center" }),
      await picture("chairs", { x: R + 18, y: 62, w: 112, h: 84 }, {}, { x: 0.7, y: 0.6 }),
    ],
    open: async () => [
      paper("#f3ecdd", "both"),
      await picture("latte", { x: 26, y: 30, w: 96, h: 122 }, {}, { x: 0.9, y: 0.5 }),
      words("늘 앉던 자리", 26, 157, 96, { fontId: "gaegu", sizePt: 26 }),
      await picture("sparkler", { x: R, y: -3, w: 151, h: 134 }, {}, { x: 0.45, y: 0.5 }),
      words("다음 겨울에도 여기 있기로 했다.\n약속은 네가 먼저 했다.", R + 14, 146, 122, { sizePt: 18, lineHeight: 1.6 }),
    ],
  },
};

const loadAsset = async (name: string) => readFileSync(`${PHOTOS}/${name}.jpg`);
async function print(elements: PageElement[], spread: number, pages: number[], file: string) {
  const book = createBook(8);
  book.spreads[spread].elements = elements;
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
for (const [name, { cover, open }] of Object.entries(BOOKS)) {
  await print(await open(), 1, [2, 3], `${name}-open`);
  if (cover) await print(await cover(), 0, [1], `${name}-cover`);
}
