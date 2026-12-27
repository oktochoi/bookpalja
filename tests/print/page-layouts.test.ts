import { describe, expect, it } from "vitest";
import { canMoveSpread, createBook, isOneSheet, moveSpread, takeOutSpread } from "@/lib/print/book";
import { photoFrames } from "@/lib/print/page-layouts";
import type { PageElement } from "@/lib/print/page-schema";

const inside = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => x >= 12 && x + w <= 136 && y >= 8 && y + h <= 202;

describe("page layouts", () => {
  it("shows one photo whole, whatever its shape", () => {
    for (const [width, height] of [[4000, 3000], [3000, 4000], [9000, 500], [500, 9000]]) {
      const [frame] = photoFrames("one", [{ width, height }]);
      expect(inside(frame)).toBe(true);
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
    expect(order(moveSpread(book, 1, 1))).toBe("0213");
    expect(order(moveSpread(book, 1, -1))).toBe("0123");
    expect(order(moveSpread(book, 3, 1))).toBe("0123");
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
