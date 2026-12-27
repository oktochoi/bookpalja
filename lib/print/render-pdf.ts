import { readFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import sharp from "sharp";
import { cropToPixels, effectivePpi, stretchRatio } from "./image-fit";
import {
  type ImageElement,
  type PageDocument,
  type StrokeElement,
  type TextElement,
  paintOrder,
} from "./page-schema";
import { strokeToPath } from "./stroke-path";
import { type FontId, fontMetrics, layoutText } from "./text-layout";
import { TARGET_PPI, mmToPt } from "./units";

export type PdfFormat = "digital" | "print";
export type RenderWarning = {
  elementId: string;
  code: "low-resolution" | "image-stretched" | "text-overflow" | "missing-glyph";
  detail: string;
};
/** The caller checks permissions; the renderer only sees approved assets. */
export type LoadAsset = (assetId: string) => Promise<Buffer>;

type Doc = InstanceType<typeof PDFDocument>;

const JPEG_QUALITY = 92;
/** Glyph positions must equal the shared layout, so no shaping features. */
const PLAIN_TEXT = {
  kern: false, liga: false, clig: false, calt: false, rlig: false, ccmp: false,
} as unknown as PDFKit.Mixins.TextOptions["features"];

async function drawImage(
  doc: Doc,
  element: ImageElement,
  loadAsset: LoadAsset,
  warn: (code: RenderWarning["code"], detail: string) => void,
) {
  const source = sharp(await loadAsset(element.assetId)).autoOrient();
  const { autoOrient: size } = await source.metadata();
  const ppi = effectivePpi(size, element.crop, element);
  if (ppi < TARGET_PPI - 0.5) warn("low-resolution", `${Math.round(ppi)}ppi`);
  const stretch = stretchRatio(size, element.crop, element);
  if (Math.abs(stretch - 1) > 0.01) warn("image-stretched", stretch.toFixed(3));

  let image = source.extract(cropToPixels(size, element.crop));
  if (ppi > TARGET_PPI) {
    // Downscale only; enlarging would not add real detail.
    const pixels = (mm: number) => Math.ceil((mmToPt(mm) / 72) * TARGET_PPI);
    image = image.resize(pixels(element.w), pixels(element.h), { fit: "fill" });
  }
  const jpeg = await image
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb")
    .jpeg({ quality: JPEG_QUALITY, chromaSubsampling: "4:4:4" })
    .toBuffer();
  doc.image(jpeg, 0, 0, { width: mmToPt(element.w), height: mmToPt(element.h) });
}

function drawText(
  doc: Doc,
  element: TextElement,
  warn: (code: RenderWarning["code"], detail: string) => void,
) {
  const layout = layoutText(element);
  if (layout.missing.length) warn("missing-glyph", layout.missing.join(" "));
  if (layout.overflows) warn("text-overflow", `${layout.heightMm.toFixed(1)}mm`);
  doc.font(element.fontId).fontSize(element.sizePt).fillColor(element.color);
  for (const line of layout.lines) {
    if (!line.text) continue;
    doc.text(line.text, mmToPt(line.x), mmToPt(line.baseline), {
      lineBreak: false,
      baseline: "alphabetic",
      features: PLAIN_TEXT,
    });
  }
}

function drawStroke(doc: Doc, element: StrokeElement) {
  const outline = strokeToPath(element);
  if (!outline) return;
  doc.scale(mmToPt(1)).path(outline).fill(element.color);
}

/** Renders one validated page. "print" adds bleed and sets the TrimBox. */
export async function renderPagePdf(
  page: PageDocument,
  { format, loadAsset }: { format: PdfFormat; loadAsset: LoadAsset },
): Promise<{ pdf: Buffer; warnings: RenderWarning[] }> {
  const bleed = format === "print" ? page.page.bleedMm : 0;
  const width = mmToPt(page.page.widthMm + bleed * 2);
  const height = mmToPt(page.page.heightMm + bleed * 2);
  const warnings: RenderWarning[] = [];

  const fontIds = new Set<FontId>();
  for (const el of page.elements) if (el.type === "text") fontIds.add(el.fontId);
  const fonts = await Promise.all(
    [...fontIds].map(
      async (id) =>
        [id, await readFile(path.join(process.cwd(), fontMetrics[id].file))] as const,
    ),
  );

  const doc = new PDFDocument({ size: [width, height], margin: 0 });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  for (const [id, data] of fonts) doc.registerFont(id, data);

  // PDFKit has no page-box option, so write the entries on the page itself.
  const inset = mmToPt(bleed);
  Object.assign(doc.page.dictionary.data, {
    BleedBox: [0, 0, width, height],
    TrimBox: [inset, inset, width - inset, height - inset],
  });

  doc.translate(inset, inset);
  for (const element of paintOrder(page.elements)) {
    const warn = (code: RenderWarning["code"], detail: string) =>
      warnings.push({ elementId: element.id, code, detail });
    doc.save();
    doc.translate(mmToPt(element.x), mmToPt(element.y));
    doc.rotate(element.rotation, {
      origin: [mmToPt(element.w / 2), mmToPt(element.h / 2)],
    });
    if (element.type === "image") await drawImage(doc, element, loadAsset, warn);
    else if (element.type === "text") drawText(doc, element, warn);
    else drawStroke(doc, element);
    doc.restore();
  }
  doc.end();
  return { pdf: await finished, warnings };
}
