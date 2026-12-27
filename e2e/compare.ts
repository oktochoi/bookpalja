import { createCanvas } from "@napi-rs/canvas";
import { type Locator, expect } from "@playwright/test";
import sharp from "sharp";
import { SPREAD_WIDTH_MM, pageOffset } from "../lib/print/book";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement } from "../lib/print/page-schema";

const PX_PER_MM = 10;
const SEARCH_PX = 8;
type Gray = { data: Buffer; width: number; height: number };

export async function rasterizePdf(pdf: Buffer, pageNumber: number): Promise<Gray> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const page = await (await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise).getPage(pageNumber);
  const viewport = page.getViewport({ scale: (PX_PER_MM * 25.4) / 72 });
  const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
  return gray(canvas.toBuffer("image/png"));
}

/**
 * The paper as it is on the screen, cut out to the nearest device pixel. A screenshot
 * of the element itself is widened to whole CSS pixels, which is up to 0.3 mm off.
 */
export async function photographPaper(paper: Locator): Promise<Buffer> {
  const page = paper.page();
  const ratio = await page.evaluate(() => devicePixelRatio);
  // A page just opened is in the document before it is shown, and grows a line once it runs.
  await expect(paper).toBeVisible();
  let box = (await paper.boundingBox())!;
  let whole = await page.screenshot();
  await expect.poll(async () => {
    const before = JSON.stringify(box);
    box = (await paper.boundingBox())!;
    if (JSON.stringify(box) === before) return true;
    whole = await page.screenshot();
    return false;
  }).toBe(true);
  const [left, top, right, bottom] = [box.x, box.y, box.x + box.width, box.y + box.height].map((at) => Math.round(at * ratio));
  return sharp(whole).extract({ left, top, width: right - left, height: bottom - top }).png().toBuffer();
}

async function gray(png: Buffer, width?: number, height?: number): Promise<Gray> {
  let image = sharp(png).flatten({ background: "#ffffff" });
  if (width) image = image.resize(width, height, { fit: "fill" });
  const { data, info } = await image.greyscale().raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== 1) throw new Error("expected one channel");
  return { data, width: info.width, height: info.height };
}

/**
 * Finds the offset at which a PDF page best matches a screenshot of its spread
 * around one element, given in page coordinates.
 */
export async function measureShift(spreadPng: Buffer, paper: Gray, element: PageElement, page: number, bleedMm: number) {
  const screen = await gray(
    spreadPng,
    SPREAD_WIDTH_MM * PX_PER_MM,
    PAGE_HEIGHT_MM * PX_PER_MM,
  );
  // Bounding box of the rotated frame, in mm, kept inside the trimmed page.
  const a = (element.rotation * Math.PI) / 180;
  const halfW = (Math.abs(element.w * Math.cos(a)) + Math.abs(element.h * Math.sin(a))) / 2;
  const halfH = (Math.abs(element.w * Math.sin(a)) + Math.abs(element.h * Math.cos(a))) / 2;
  const cx = element.x + element.w / 2;
  const cy = element.y + element.h / 2;
  const x0 = Math.max(1, cx - halfW), x1 = Math.min(PAGE_WIDTH_MM - 1, cx + halfW);
  const y0 = Math.max(1, cy - halfH), y1 = Math.min(PAGE_HEIGHT_MM - 1, cy + halfH);

  const px = (mm: number) => Math.round(mm * PX_PER_MM);
  let best = { shiftMm: Infinity, difference: Infinity };
  for (let dy = -SEARCH_PX; dy <= SEARCH_PX; dy++) {
    for (let dx = -SEARCH_PX; dx <= SEARCH_PX; dx++) {
      let sum = 0;
      let count = 0;
      for (let y = px(y0); y < px(y1); y += 2) {
        for (let x = px(x0); x < px(x1); x += 2) {
          const s = screen.data[y * screen.width + x + px(pageOffset(page))];
          const p = paper.data[(y + dy + px(bleedMm)) * paper.width + x + dx + px(bleedMm)];
          if (p === undefined) continue;
          sum += Math.abs(s - p);
          count++;
        }
      }
      const difference = sum / count;
      if (difference < best.difference) best = { shiftMm: Math.hypot(dx, dy) / PX_PER_MM, difference };
    }
  }
  return best;
}
