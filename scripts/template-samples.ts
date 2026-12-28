// Makes the pictures shown while choosing a style for a new book: the draft the app
// itself would make from these photos, drawn by the print renderer.
// Run with `npm run templates:samples` after changing a theme or a layout.
import { mkdirSync, readFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import sharp from "sharp";
import { bookToPages } from "../lib/print/book";
import { themeCover } from "../lib/print/covers";
import { type DraftMemory, draftBook } from "../lib/print/draft";
import { renderPagesPdf } from "../lib/print/render-pdf";
import { THEME_IDS, themeOf } from "../lib/print/themes";

const PHOTOS = "assets/landing/photos";
const OUT = process.env.SAMPLES_OUT ?? "assets/templates";
const PAGE_PX = 620;

const MEMORIES: [date: string, caption: string, photos: string[]][] = [
  ["2026-08-14", "바다까지 세 시간. 창문을 다 열고 달렸다.", ["car"]],
  ["2026-08-15", "", ["dune"]],
  ["2026-08-15", "아침부터 한 상 차려 먹고, 점심도 잊은 채 놀았다.", ["brunch", "latte"]],
  ["2026-08-16", "", ["coast", "shore", "watermelon"]],
  ["2026-08-17", "마지막 날 저녁에는 다 같이 불꽃놀이를 했다. 바람이 불어서 자꾸 꺼졌는데 아무도 먼저 들어가자고 하지 않았다.\n\n내년에도 여기서 만나기로 했다. 그때는 캠핑 의자를 꼭 챙기고, 수박은 두 통 사기로.", ["sparkler"]],
  ["2026-08-18", "", ["sunset"]],
];
const COLORS = { minimal: "cobalt", diary: "coral", magazine: "butter", classic: "forest" } as const;
const COVERS = { minimal: "coast", diary: "watermelon", magazine: "shore", classic: "sunset" };

const sizeOf = async (name: string) => {
  const { width, height } = await sharp(`${PHOTOS}/${name}.jpg`).metadata();
  // As large as a phone takes them, so that the draft is what such photos would give.
  const k = 4000 / Math.max(width, height);
  return { id: name, width: Math.round(width * k), height: Math.round(height * k) };
};
mkdirSync(OUT, { recursive: true });
for (const id of THEME_IDS) {
  const memories: DraftMemory[] = await Promise.all(MEMORIES.map(async ([date, caption, photos], i) => ({ id: `memory-${i}`, date, caption, photos: await Promise.all(photos.map(sizeOf)) })));
  const { book } = draftBook({ theme: themeOf(id), cover: themeCover(id, "여름 바다", COLORS[id], await sizeOf(COVERS[id])), memories });
  const { pdf } = await renderPagesPdf(bookToPages(book, 0), { format: "digital", loadAsset: async (name) => readFileSync(`${PHOTOS}/${name}.jpg`) });
  const document = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise;
  const draw = async (number: number) => {
    const page = await document.getPage(number);
    const viewport = page.getViewport({ scale: PAGE_PX / page.getViewport({ scale: 1 }).width });
    const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
    await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
    return { png: canvas.toBuffer("image/png"), w: canvas.width, h: canvas.height };
  };
  const pages = await Promise.all(Array.from({ length: book.pageCount }, (_, i) => i + 1).map(draw));
  const [{ w, h }] = pages;
  await sharp(pages[0].png).webp({ quality: 80 }).toFile(`${OUT}/${id}-cover.webp`);
  for (const i of [1, 2]) {
    await sharp({ create: { width: w * 2, height: h, channels: 3, background: "#ffffff" } })
      .composite([{ input: pages[i * 2 - 1].png, left: 0, top: 0 }, { input: pages[i * 2].png, left: w, top: 0 }]).webp({ quality: 80 }).toFile(`${OUT}/${id}-${i}.webp`);
  }
  console.log(id, book.pageCount);
}
