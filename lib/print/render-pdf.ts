import { readFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import sharp from "sharp";
import { cropToPixels, effectivePpi } from "./image-fit";
import {
  type ImageElement,
  type PageDocument,
  type ShapeElement,
  type StrokeElement,
  type TextElement,
  paintOrder,
  photoEdge,
} from "./page-schema";
import { strokeToPath } from "./stroke-path";
import { FONT_FILES, type FontId } from "./fonts";
import { layoutText } from "./text-layout";
import { TARGET_PPI, mmToPt } from "./units";
import { paint } from "./materials";
import { type PageWarning, imageWarnings, textWarnings } from "./warnings";

export type PdfFormat = "digital" | "print";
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
): Promise<PageWarning[]> {
  const source = sharp(await loadAsset(element.assetId)).autoOrient();
  const { autoOrient: size } = await source.metadata();
  const ppi = effectivePpi(size, element.crop, element);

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
  const [w, h] = [mmToPt(element.w), mmToPt(element.h)];
  const { ring, radius, color } = photoEdge(element);
  if (radius) doc.save().roundedRect(0, 0, w, h, mmToPt(radius)).clip();
  doc.image(jpeg, 0, 0, { width: w, height: h });
  if (radius) doc.restore();
  if (ring) doc.scale(mmToPt(1)).path(ring).fill(color, "even-odd");
  return imageWarnings(element, size);
}

function drawText(doc: Doc, element: TextElement): PageWarning[] {
  const layout = layoutText(element);
  doc.fontSize(element.sizePt).fillColor(element.color);
  for (const line of layout.lines) {
    for (const part of line.parts) {
      doc.font(part.fontId).text(part.text, mmToPt(line.x + part.x), mmToPt(line.baseline), {
        lineBreak: false,
        baseline: "alphabetic",
        features: PLAIN_TEXT,
        characterSpacing: (element.letterSpacing ?? 0) * element.sizePt,
      });
    }
  }
  return textWarnings(element, layout);
}

function drawStroke(doc: Doc, element: StrokeElement) {
  const outline = strokeToPath(element);
  if (!outline) return;
  doc.scale(mmToPt(1)).path(outline).fill(element.color);
}

function drawShape(doc: Doc, element: ShapeElement) {
  doc.scale(mmToPt(1)).lineCap("round").lineJoin("round");
  for (const { d, fill, line, opacity = 1 } of paint(element)) {
    doc.opacity(opacity * (element.opacity ?? 1)).path(d);
    if (fill) doc.fill(fill);
    else if (line) doc.lineWidth(line.mm).stroke(line.color);
  }
}

/** Renders validated pages in order. "print" adds bleed and sets the TrimBox. */
export async function renderPagesPdf(
  pages: PageDocument[],
  { format, loadAsset }: { format: PdfFormat; loadAsset: LoadAsset },
): Promise<{ pdf: Buffer; warnings: PageWarning[] }> {
  const warnings: PageWarning[] = [];
  const fontIds = new Set<FontId>();
  for (const page of pages) {
    for (const el of page.elements) {
      if (el.type !== "text") continue;
      for (const { parts } of layoutText(el).lines) for (const part of parts) fontIds.add(part.fontId);
    }
  }
  const fonts = await Promise.all(
    [...fontIds].map(
      async (id) =>
        [id, await readFile(path.join(process.cwd(), "assets", "fonts", FONT_FILES[id]))] as const,
    ),
  );

  const doc = new PDFDocument({ autoFirstPage: false });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  for (const [id, data] of fonts) doc.registerFont(id, data);

  for (const page of pages) {
    const bleed = format === "print" ? page.page.bleedMm : 0;
    const width = mmToPt(page.page.widthMm + bleed * 2);
    const height = mmToPt(page.page.heightMm + bleed * 2);
    const inset = mmToPt(bleed);
    doc.addPage({ size: [width, height], margin: 0 });
    // PDFKit has no page-box option, so write the entries on the page itself.
    Object.assign(doc.page.dictionary.data, {
      BleedBox: [0, 0, width, height],
      TrimBox: [inset, inset, width - inset, height - inset],
    });

    doc.translate(inset, inset);
    for (const element of paintOrder(page.elements)) {
      doc.save();
      doc.translate(mmToPt(element.x), mmToPt(element.y));
      doc.rotate(element.rotation, {
        origin: [mmToPt(element.w / 2), mmToPt(element.h / 2)],
      });
      if (element.opacity !== undefined && element.opacity < 1) doc.opacity(element.opacity);
      if (element.type === "image") warnings.push(...(await drawImage(doc, element, loadAsset)));
      else if (element.type === "text") warnings.push(...drawText(doc, element));
      else if (element.type === "shape") drawShape(doc, element);
      else drawStroke(doc, element);
      doc.restore();
    }
  }
  doc.end();
  return { pdf: await finished, warnings };
}

export const renderPagePdf = (
  page: PageDocument,
  options: { format: PdfFormat; loadAsset: LoadAsset },
) => renderPagesPdf([page], options);
