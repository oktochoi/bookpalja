import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { type BookDocument, addSheet, bookSchema, bookToPages, createBook, bookSpreads, fillFrame, hasShortBleed, isOneSheet, printSheets, textOnFold, upgradeBook } from "@/lib/print/book";
import type { ImageElement } from "@/lib/print/page-schema";
import { renderPagesPdf } from "@/lib/print/render-pdf";
import { ptToMm } from "@/lib/print/units";
import { loadAsset, samplePage } from "./fixtures";

const photo = samplePage.elements[0] as ImageElement;
const text = samplePage.elements[1];
const withElements = (spread: number, elements: BookDocument["spreads"][0]["elements"]) => {
  const book = createBook(8);
  book.spreads[spread].elements = elements;
  return book;
};
const idsByPage = (book: BookDocument, bleed = 0) => bookToPages(book, bleed).map((p) => p.elements.map((e) => e.id));

describe("book", () => {
  it("is valid when created and after adding a sheet", () => {
    const book = withElements(3, [text]);
    const longer = addSheet(book);
    expect(bookSchema.safeParse(longer).success).toBe(true);
    expect(longer.pageCount).toBe(12);
    expect(longer.spreads.map((s) => s.elements.length)).toEqual([0, 0, 0, 1, 0, 0]);
  });
  it("rejects broken books", () => {
    const book = createBook(8);
    expect(bookSchema.safeParse({ ...book, pageCount: 10 }).success).toBe(false);
    expect(bookSchema.safeParse({ ...book, spreads: book.spreads.slice(1) }).success).toBe(false);
    book.spreads[0].elements = [text];
    book.spreads[1].elements = [text];
    expect(bookSchema.safeParse(book).success).toBe(false);
  });
  it("cuts spreads into pages, repeating what crosses the fold", () => {
    const book = withElements(1, [
      { ...photo, x: 100, w: 96 },
      { ...text, id: "left", x: 10, w: 50 },
      { ...text, id: "right", x: 160, w: 50 },
    ]);
    expect(idsByPage(book)).toEqual([[], ["photo", "left"], ["photo", "right"], [], [], [], [], []]);
    const [, left, right] = bookToPages(book, 0);
    expect(left.elements[0].x).toBe(100);
    expect(right.elements.map((e) => e.x)).toEqual([-48, 12]);
  });
  it("puts the front cover on the right and the back cover on the left", () => {
    expect(bookSpreads(8)).toEqual([[8, 1], [2, 3], [4, 5], [6, 7]]);
    expect(idsByPage(withElements(0, [{ ...text, x: 160 }]))[0]).toEqual(["title"]);
    expect(idsByPage(withElements(0, [{ ...text, x: 12 }]))[7]).toEqual(["title"]);
  });
  it("knows which facing pages are one piece of paper", () => {
    expect(printSheets(8)).toEqual([{ front: [8, 1], back: [2, 7] }, { front: [6, 3], back: [4, 5] }]);
    for (const count of [4, 8, 12, 16]) {
      const sides = printSheets(count).flatMap((s) => [s.front, s.back]);
      expect(sides.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: count }, (_, i) => i + 1));
      const joined = bookSpreads(count).filter((spread) => sides.some((side) => side.join() === spread.join()));
      expect(bookSpreads(count).filter((spread) => isOneSheet(spread, count))).toEqual(joined);
    }
  });
  it("warns only when letters touch the fold", () => {
    if (text.type !== "text") throw new Error("expected text");
    const at = (patch: object) => textOnFold({ ...text, rotation: 0, text: "가나다", align: "left", w: 120, ...patch });
    expect(at({ x: 145 })).toBe(true);
    expect(at({ x: 100 })).toBe(false); // only the empty part of the box crosses
    expect(at({ x: 100, rotation: 10 })).toBe(true);
    expect(at({ x: 160 })).toBe(false);
  });
  it("drops the layout choice saved for a short while", () => {
    const book = createBook(4);
    const saved = { ...book, schemaVersion: 2, spreads: book.spreads.map(({ elements }) => ({ elements, layout: "one" })) };
    const upgraded = bookSchema.parse(upgradeBook(saved));
    expect(upgraded.spreads).toEqual([{ id: "spread-0", elements: [] }, { id: "spread-1", elements: [] }]);
    expect(upgradeBook(saved)).toEqual(upgraded); // the same ids for everyone who opens it
  });
  it("wraps one photo around both covers", () => {
    const pages = idsByPage(withElements(0, [{ ...photo, ...fillFrame("both") }]));
    expect(pages).toEqual([["photo"], [], [], [], [], [], [], ["photo"]]);
  });
  it("joins the separate covers of version 1 without moving anything", () => {
    const front = { ...text, id: "front", x: 160 };
    const back = { ...text, id: "back", x: 12 };
    const old = { ...createBook(8), schemaVersion: 1, spreads: [[front], [text], [], [], [back]].map((elements) => ({ elements })) };
    const book = bookSchema.parse(upgradeBook(old));
    expect(book.spreads.map((s) => s.elements)).toEqual([[front, back], [text], [], []]);
    expect(idsByPage(book)).toEqual([["front"], ["title"], [], [], [], [], [], ["back"]]);
    expect(upgradeBook(book)).toBe(book);
  });
  it("fills pages up to the bleed without crossing the fold", () => {
    expect(fillFrame("left")).toMatchObject({ x: -3, w: 151, h: 216 });
    expect(fillFrame("right")).toMatchObject({ x: 148, w: 151 });
    expect(fillFrame("both")).toMatchObject({ x: -3, w: 302 });
    expect(idsByPage(withElements(1, [{ ...photo, ...fillFrame("left") }]))[2]).toEqual([]);
  });
  it("flags photos that stop at the cut edge, but not at the fold", () => {
    const at = (patch: object) => hasShortBleed({ ...photo, rotation: 0, y: 20, h: 50, w: 50, ...patch });
    expect(at({ x: 0 })).toBe(true);
    expect(at({ x: -3 })).toBe(false);
    expect(at({ x: 246 })).toBe(true);
    expect(at({ x: 148 })).toBe(false);
    expect(at({ x: 30, y: 0 })).toBe(true);
    expect(at({ x: 30 })).toBe(false);
  });
  it("renders every page in order with the same box", async () => {
    const book = withElements(1, [{ ...text, x: 160 }]);
    const { pdf } = await renderPagesPdf(bookToPages(book, 3), { format: "print", loadAsset });
    const doc = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise;
    expect(doc.numPages).toBe(8);
    for (let n = 1; n <= 8; n++) {
      const page = await doc.getPage(n);
      expect(ptToMm(page.view[2])).toBeCloseTo(154, 2);
      expect((await page.getTextContent()).items.length > 0).toBe(n === 3);
    }
    expect(pdf.toString("latin1").match(/\/TrimBox/g)).toHaveLength(8);
  });
});
