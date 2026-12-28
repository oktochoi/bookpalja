import { describe, expect, it } from "vitest";
import { type BookDocument, canCopySpread, canMoveSpread, copySpread, createBook, isOneSheet, moveSpread, takeOutSpread } from "@/lib/print/book";
import { photoFrames } from "@/lib/print/page-layouts";
import type { PageElement } from "@/lib/print/page-schema";

const inside = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => x >= 12 && x + w <= 136 && y >= 8 && y + h <= 202;

describe("page layouts", () => {
  it("shows one photo whole, whatever its shape", () => {
    for (const [width, height] of [[4000, 3000], [3000, 4000], [9000, 500], [500, 9000]]) {
      const [frame] = photoFrames("one", [{ width, height }]);
      expect(inside(frame)).toBe(true);
      expect(frame.y + frame.h / 2).toBeCloseTo(105, 1);
      expect(frame.w / frame.h).toBeCloseTo(width / height, 1);
    }
  });
  it("puts up to four photos side by side without overlap", () => {
    const photo = { width: 3, height: 4 };
    expect(photoFrames("four", [photo, photo])).toHaveLength(2);
    const frames = photoFrames("four", [photo, photo, photo, photo, photo]);
    expect(frames).toHaveLength(4);
    expect(frames.every(inside)).toBe(true);
    expect(frames[1].x).toBeGreaterThan(frames[0].x + frames[0].w);
    expect(frames[2].y).toBeGreaterThan(frames[0].y + frames[0].h);
  });
});

describe("moving spreads", () => {
  const book = createBook(8);
  book.spreads.forEach((spread, i) => spread.elements.push({ id: `el-${i}` } as PageElement));
  const order = (b: typeof book) => b.spreads.map((spread) => spread.elements[0]?.id.slice(3) ?? "-").join("");
  it("trades neighbours but leaves the cover outside", () => {
    expect(order(moveSpread(book, 1, 2))).toBe("0213");
    expect(order(moveSpread(book, 1, 0))).toBe("0123");
    expect(order(moveSpread(book, 3, 4))).toBe("0123");
    expect(canMoveSpread(book, 0, 1)).toBe(false);
  });
  it("fills up the end after taking one out, so the paper still folds", () => {
    const next = takeOutSpread(book, 1);
    expect(order(next)).toBe("023-");
    expect(next.pageCount).toBe(8);
    expect(isOneSheet([4, 5], next.pageCount)).toBe(true);
    expect(order(takeOutSpread(book, 0))).toBe("0123");
  });
});

describe("copying a spread", () => {
  const ids = { spread: "copy", blank: "blank", element: (id: string) => `${id}-copy` };
  const filled = (all: boolean): BookDocument => {
    const book = createBook(8);
    return { ...book, spreads: book.spreads.map((spread, i) => ({ id: `s${i}`, elements: all || i < 3 ? [{ type: "stroke", id: `e${i}`, x: 0, y: 0, w: 1, h: 1, rotation: 0, zIndex: 0, points: [[0, 0, 1]], pressureSource: "pen", widthMm: 1, color: "#000000" }] : [] })) };
  };
  const names = (book: BookDocument) => book.spreads.map((spread) => `${spread.id}:${spread.elements.map((el) => el.id)}`);
  it("goes right after it and uses the blank spread at the end", () => {
    const copy = copySpread(filled(false), 1, ids);
    expect(names(copy)).toEqual(["s0:e0", "s1:e1", "copy:e1-copy", "s2:e2"]);
    expect(copy.pageCount).toBe(8);
  });
  it("adds a sheet when there is no blank one, while the book has room", () => {
    const copy = copySpread(filled(true), 3, ids);
    expect(names(copy).slice(3)).toEqual(["s3:e3", "copy:e3-copy", "blank:"]);
    expect(copy.pageCount).toBe(12);
    const full = createBook(64);
    const last = { ...full, spreads: full.spreads.map((spread, i) => (i === 31 ? { ...filled(true).spreads[0], id: spread.id } : spread)) };
    expect(canCopySpread(last)).toBe(false);
    expect(copySpread(last, 1, ids)).toBe(last);
  });
});
