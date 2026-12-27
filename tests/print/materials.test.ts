import { describe, expect, it } from "vitest";
import { withPaper, paperOf, isBackground } from "@/features/editor/background";
import { turnedAll } from "@/features/editor/arrange";
import { stamps } from "@/features/editor/material-picker";
import { DESIGN_IDS, type Design, LINES, PAPERS, SHAPES, STICKERS, TAPES, paint } from "@/lib/print/materials";
import { type ImageElement, type PageElement, type ShapeElement, pageElementSchema, photoEdge } from "@/lib/print/page-schema";

const shape = (design: Design, more: Partial<ShapeElement> = {}): ShapeElement => ({ type: "shape", id: design, x: 10, y: 10, w: 40, h: 30, rotation: 0, zIndex: 1, design, color: "#b42318", lineMm: 0.8, ...more });
const numbers = (d: string) => (d.match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number);

describe("materials", () => {
  it("offers every design somewhere", () => {
    const offered = [...SHAPES, ...LINES, ...TAPES, ...STICKERS, ...PAPERS, ...stamps("2026-12-18").flatMap(({ material }) => material?.design ?? [])];
    expect([...offered].sort()).toEqual([...DESIGN_IDS].sort());
  });
  it.each(DESIGN_IDS)("draws %s inside its frame at any size", (design) => {
    for (const [w, h] of [[40, 30], [5, 5], [302, 216], [5, 60]]) for (const lineMm of [0.2, 6]) {
      const parts = paint(shape(design, { w, h, lineMm }));
      expect(parts.length).toBeGreaterThan(0);
      for (const { d, fill, line } of parts) {
        expect(!!fill !== !!line).toBe(true);
        expect(d).toMatch(/^[MLQCZ\d. -]+$/); // what both the browser and PDFKit read the same way
        const all = numbers(d);
        expect(all.every(Number.isFinite)).toBe(true);
        if (design === "wave") continue; // the points that bend it lie outside, the wave does not
        expect(Math.min(...all)).toBeGreaterThan(-8);
        expect(Math.max(...all)).toBeLessThan(Math.max(w, h) + 8);
      }
    }
  });
  it("keeps thumbnails light", () => {
    for (const design of DESIGN_IDS) expect(JSON.stringify(paint(shape(design, { w: 302, h: 216 }))).length, design).toBeLessThan(90_000);
  });
  it("is checked like everything else in a book", () => {
    expect(pageElementSchema.safeParse(shape("heart")).success).toBe(true);
    expect(pageElementSchema.safeParse({ ...shape("heart"), design: "something" }).success).toBe(false);
    expect(pageElementSchema.safeParse({ ...shape("heart"), color: "url(x)" }).success).toBe(false);
  });
  it("cuts the opening of an instant photo higher than its middle", () => {
    const photo: ImageElement = { type: "image", id: "p", x: 0, y: 0, w: 60, h: 80, rotation: 0, zIndex: 1, assetId: "x", crop: { x: 0, y: 0, w: 1, h: 1 } };
    expect(photoEdge(photo).ring).toBeNull();
    expect(photoEdge({ ...photo, borderMm: 4, footMm: 10 }).ring).toContain("M4 4L56 4L56 66L4 66Z");
    expect(numbers(photoEdge({ ...photo, borderMm: 30, footMm: 60 }).ring!).every((value) => value >= 0)).toBe(true);
  });
});

describe("paper", () => {
  let count = 0;
  const id = () => `new-${++count}`;
  const heart = shape("heart");
  const [ivory, grid] = [{ design: "paper-plain", color: "#f3ecdd" }, { design: "paper-grid", color: "#ffffff" }] as const;
  it("covers both pages, or one while the other keeps its own", () => {
    const both = withPaper([heart], "both", ivory, id);
    expect(both.map((el) => el.type === "shape" && el.design)).toEqual(["paper-plain", "heart"]);
    expect(both[0]).toMatchObject({ x: -3, w: 302, locked: true });
    const split = withPaper(both, "right", grid, id);
    expect([paperOf(split, "left"), paperOf(split, "right")]).toEqual([ivory, grid]);
    expect(withPaper(split, "right", ivory, id)).toHaveLength(2);
    expect(withPaper(withPaper(split, "left", null, id), "right", null, id)).toEqual([heart]);
  });
  it("stays the same part when only its colour changes", () => {
    const both = withPaper([], "both", ivory, id);
    expect(withPaper(both, "both", { ...ivory, color: "#9db8e8" }, id)[0]).toMatchObject({ id: both[0].id, color: "#9db8e8" });
  });
  it("cleans up when two people chose at once", () => {
    const twice: PageElement[] = [...withPaper([], "both", ivory, id), ...withPaper([], "both", grid, id)];
    expect(paperOf(twice, "left")).toEqual(grid);
    expect(withPaper(twice, "both", ivory, id).filter(isBackground)).toHaveLength(1);
  });
});

it("turns several things as one", () => {
  const [a, b] = turnedAll([shape("heart", { x: 0, y: 10, w: 10, h: 10 }), shape("star", { x: 20, y: 10, w: 10, h: 10, rotation: 170 })], 90, { x: 15, y: 15 });
  expect([a.x, a.y, a.rotation]).toEqual([10, 0, 90]);
  expect([b.x, b.y, b.rotation]).toEqual([10, 20, -100]);
});
