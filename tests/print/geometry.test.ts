import { describe, expect, it } from "vitest";
import { coverCrop, cropToPixels, effectivePpi, stretchRatio } from "@/lib/print/image-fit";
import { pageSchema, paintOrder } from "@/lib/print/page-schema";
import { mmToPt, mmToPx, ptToMm, pxToMm } from "@/lib/print/units";
import { samplePage } from "./fixtures";

const withElement = (index: number, patch: object) => ({
  ...samplePage,
  elements: samplePage.elements.map((el, i) => (i === index ? { ...el, ...patch } : el)),
});

describe("units", () => {
  it("converts A5 to points", () => {
    expect(mmToPt(148)).toBeCloseTo(419.528, 3);
    expect(mmToPt(216)).toBeCloseTo(612.283, 3);
  });
  it.each([390 / 148, 768 / 148, 1440 / 148])("round-trips at %f px/mm", (zoom) => {
    for (const mm of [-3, 0, 12.34, 147.999]) {
      expect(Math.abs(pxToMm(mmToPx(mm, zoom), zoom) - mm)).toBeLessThan(0.01);
      expect(Math.abs(ptToMm(mmToPt(mm)) - mm)).toBeLessThan(0.01);
    }
  });
});

describe("page schema", () => {
  it("restores the same document from JSON", () => {
    expect(pageSchema.parse(JSON.parse(JSON.stringify(samplePage)))).toEqual(samplePage);
  });
  it.each([
    ["unknown version", { ...samplePage, schemaVersion: 2 }],
    ["other page size", { ...samplePage, page: { widthMm: 210, heightMm: 297, bleedMm: 3 } }],
    ["embedded image data", withElement(0, { src: "data:image/png;base64,AAAA" })],
    ["non-id asset", withElement(0, { assetId: "../../etc/passwd" })],
    ["crop outside image", withElement(0, { crop: { x: 0.6, y: 0, w: 0.6, h: 1 } })],
    ["zero-size frame", withElement(1, { w: 0 })],
    ["NaN position", withElement(1, { x: NaN })],
    ["bad colour", withElement(1, { color: "red" })],
    ["duplicate ids", withElement(1, { id: "photo" })],
  ])("rejects %s", (_, value) => {
    expect(pageSchema.safeParse(value).success).toBe(false);
  });
  it("paints by zIndex and keeps array order for ties", () => {
    const [a, b, c] = samplePage.elements;
    const order = paintOrder([{ ...a, zIndex: 5 }, { ...b, zIndex: 1 }, { ...c, zIndex: 1 }]);
    expect(order.map((e) => e.id)).toEqual(["title", "body", "photo"]);
  });
});

describe("image fit", () => {
  const image = { width: 4000, height: 3000 };
  it.each([{ w: 50, h: 100 }, { w: 100, h: 20 }])("covers %o without stretching", (frame) => {
    const crop = coverCrop(image, frame, { x: 1, y: 0 });
    expect(stretchRatio(image, crop, frame)).toBeCloseTo(1, 6);
    expect(crop.x + crop.w).toBeLessThanOrEqual(1 + 1e-9);
    expect(Math.max(crop.w, crop.h)).toBe(1);
  });
  it("measures ppi after cropping", () => {
    const frame = { w: 25.4, h: 25.4 };
    const square = { width: 600, height: 600 };
    expect(effectivePpi(square, { x: 0, y: 0, w: 1, h: 1 }, frame)).toBeCloseTo(600);
    expect(effectivePpi(square, { x: 0, y: 0, w: 0.5, h: 0.5 }, frame)).toBeCloseTo(300);
  });
  it("keeps pixel crops in bounds", () => {
    expect(cropToPixels({ width: 3, height: 3 }, { x: 0.99, y: 0.99, w: 0.01, h: 0.01 }))
      .toEqual({ left: 2, top: 2, width: 1, height: 1 });
  });
});
