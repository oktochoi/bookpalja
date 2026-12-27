import { describe, expect, it } from "vitest";
import { blankPagesNeeded, bookletSpreads, isValidPageCount, safeArea } from "@/lib/print/booklet";

describe("booklet", () => {
  it("opens on a single cover and ends on a single back cover", () => {
    expect(bookletSpreads(8)).toEqual([[null, 1], [2, 3], [4, 5], [6, 7], [8, null]]);
    expect(bookletSpreads(4)).toEqual([[null, 1], [2, 3], [4, null]]);
  });
  it("shows every page exactly once", () => {
    const pages = bookletSpreads(24).flat().filter((p) => p !== null);
    expect(pages).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
  });
  it("only accepts whole folded sheets", () => {
    expect([0, 3, 6, 4.5].map(isValidPageCount)).toEqual([false, false, false, false]);
    expect([4, 5, 6, 7, 8].map(blankPagesNeeded)).toEqual([0, 3, 2, 1, 0]);
    expect(() => bookletSpreads(10)).toThrow(RangeError);
  });
  it("keeps the wider margin at the fold", () => {
    expect(safeArea(3)).toEqual({ x: 12, y: 8, w: 128, h: 194 }); // right-hand page
    expect(safeArea(2)).toEqual({ x: 8, y: 8, w: 128, h: 194 }); // left-hand page
  });
});
