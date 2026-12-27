import { mkdirSync, writeFileSync } from "node:fs";
import { OPS, getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, it } from "vitest";
import { FONT_IDS, type FontId } from "@/lib/print/fonts";
import type { PageDocument, TextElement } from "@/lib/print/page-schema";
import { type PdfFormat, renderPagePdf } from "@/lib/print/render-pdf";
import { layoutText } from "@/lib/print/text-layout";
import { ptToMm } from "@/lib/print/units";
import { SMALL_ID, loadAsset, samplePage } from "./fixtures";

async function inspect(page: PageDocument, format: PdfFormat) {
  const { pdf, warnings } = await renderPagePdf(page, { format, loadAsset });
  const doc = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise;
  const first = await doc.getPage(1);
  const ops = await first.getOperatorList();
  const content = await first.getTextContent();
  const items = content.items.flatMap((i) => ("str" in i && i.str.trim() ? [i] : []));
  const box = (name: string) =>
    new RegExp(`/${name} \\[([^\\]]+)\\]`).exec(pdf.toString("latin1"))?.[1].split(" ").map(Number);
  const count = (op: number) => ops.fnArray.filter((fn) => fn === op).length;
  return { pdf, warnings, doc, first, items, box, count };
}

describe.each([
  { format: "digital" as const, w: 148, h: 210, bleed: 0 },
  { format: "print" as const, w: 154, h: 216, bleed: 3 },
])("$format PDF", ({ format, w, h, bleed }) => {
  let result: Awaited<ReturnType<typeof inspect>>;
  beforeAll(async () => {
    result = await inspect(samplePage, format);
    // Kept for visual review and print samples (git-ignored).
    mkdirSync(".poc-data", { recursive: true });
    writeFileSync(`.poc-data/sample-${format}.pdf`, result.pdf);
  });

  it("has one page with the right boxes", () => {
    expect(result.doc.numPages).toBe(1);
    const mm = (name: string) => result.box(name)!.map(ptToMm);
    [0, 0, w, h].forEach((v, i) => {
      expect(mm("MediaBox")[i]).toBeCloseTo(v, 2);
      expect(mm("BleedBox")[i]).toBeCloseTo(v, 2);
    });
    [bleed, bleed, w - bleed, h - bleed].forEach((v, i) => expect(mm("TrimBox")[i]).toBeCloseTo(v, 2));
  });

  it("places every text line where the shared layout says", () => {
    const expected = samplePage.elements
      .filter((e): e is TextElement => e.type === "text")
      .flatMap((e) => layoutText(e).lines.filter((l) => l.text).map((l) => ({
        text: l.text, x: e.x + l.x + bleed, y: e.y + l.baseline + bleed, width: l.width,
      })));
    // pdf.js may split a line into several items; group them by baseline.
    for (const line of expected) {
      const parts = result.items
        .filter((i) => Math.abs(h - ptToMm(i.transform[5]) - line.y) < 0.05)
        .sort((a, b) => a.transform[4] - b.transform[4]);
      expect(parts.map((p) => p.str).join("").replace(/\s/g, "")).toBe(line.text.replace(/\s/g, ""));
      const last = parts.at(-1)!;
      expect(Math.abs(ptToMm(parts[0].transform[4]) - line.x)).toBeLessThan(0.05);
      expect(Math.abs(ptToMm(last.transform[4] + last.width) - (line.x + line.width))).toBeLessThan(0.3);
    }
  });

  it("embeds subset fonts with a text map", () => {
    const raw = result.pdf.toString("latin1");
    expect(raw.match(/\/FontFile[23] /g)).toHaveLength(2);
    expect(raw.match(/\/ToUnicode /g)).toHaveLength(2);
    expect(raw).toMatch(/\/FontName \/[A-Z]{6}\+Pretendard/);
  });

  it("draws photos as images and handwriting as a vector path", () => {
    expect(result.count(OPS.paintImageXObject)).toBe(2);
    expect(result.count(OPS.constructPath)).toBe(1);
  });

  it("warns only about the low-resolution photo", () => {
    expect(result.warnings).toEqual([{ elementId: "small", code: "low-resolution", detail: "299ppi" }]);
  });
});

it("draws every font, and what one lacks with its stand-in", async () => {
  const words = (fontId: FontId, i: number): TextElement => ({ ...samplePage.elements.find((el) => el.type === "text")!, id: fontId, fontId, text: "봄·여름", sizePt: 12, align: "left", x: 10, y: 5 + i * 13, h: 10, w: 100 });
  const { pdf, items, warnings } = await inspect({ ...samplePage, elements: FONT_IDS.map(words) }, "digital");
  const raw = pdf.toString("latin1");
  expect(raw.match(/\/FontFile[23] /g)).toHaveLength(FONT_IDS.length);
  expect(warnings).toEqual([]);
  for (const [i, id] of FONT_IDS.entries()) {
    const element = words(id, i);
    const [line] = layoutText(element).lines;
    const drawn = items.filter((item) => Math.abs(210 - ptToMm(item.transform[5]) - element.y - line.baseline) < 0.05).sort((a, b) => a.transform[4] - b.transform[4]);
    expect(drawn.map(({ str }) => str).join("")).toBe("봄·여름");
    const last = drawn.at(-1)!;
    expect(ptToMm(last.transform[4] + last.width) - element.x).toBeCloseTo(line.width, 1);
  }
});

describe("warnings", () => {
  const only = (patch: object, index: number): PageDocument =>
    ({ ...samplePage, elements: [{ ...samplePage.elements[index], ...patch }] }) as PageDocument;
  const codes = async (page: PageDocument) =>
    (await renderPagePdf(page, { format: "digital", loadAsset })).warnings.map((w) => w.code);

  it("reports emoji and overflow", async () => {
    expect(await codes(only({ text: "좋아 😀\n".repeat(20) }, 1))).toEqual(["missing-glyph", "text-overflow"]);
  });
  it("reports stretched photos", async () => {
    expect(await codes(only({ w: 20 }, 4))).toContain("image-stretched");
  });
  it("fails when an asset is unavailable", async () => {
    const page = only({ assetId: SMALL_ID.replace(/02$/, "99") }, 4);
    await expect(renderPagePdf(page, { format: "digital", loadAsset })).rejects.toThrow("unknown asset");
  });
});
