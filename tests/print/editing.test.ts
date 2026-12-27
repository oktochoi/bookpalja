import { describe, expect, it } from "vitest";
import { MIN_SIZE_MM, resizeFrame } from "@/lib/print/frame";
import { cropFromView, stretchRatio, viewFromCrop } from "@/lib/print/image-fit";

describe("resizeFrame", () => {
  const frame = { x: 10, y: 20, w: 40, h: 30, rotation: 0 };
  /** Page position of a corner after rotation. */
  const corner = (f: typeof frame, sx: number, sy: number) => {
    const a = (f.rotation * Math.PI) / 180;
    const [x, y] = [(sx * f.w) / 2, (sy * f.h) / 2];
    return [f.x + f.w / 2 + x * Math.cos(a) - y * Math.sin(a), f.y + f.h / 2 + x * Math.sin(a) + y * Math.cos(a)];
  };
  it("grows from the dragged corner", () => {
    expect(resizeFrame(frame, { sx: 1, sy: 1 }, 5, 6)).toEqual({ ...frame, w: 45, h: 36 });
    expect(resizeFrame(frame, { sx: -1, sy: -1 }, -5, -6)).toEqual({ x: 5, y: 14, w: 45, h: 36, rotation: 0 });
  });
  it.each([0, 30, -75, 180])("moves only the dragged corner at %i degrees", (rotation) => {
    const rotated = { ...frame, rotation };
    const next = resizeFrame(rotated, { sx: 1, sy: -1 }, 3, 2);
    corner(next, -1, 1).forEach((v, i) => expect(v).toBeCloseTo(corner(rotated, -1, 1)[i], 2));
    corner(next, 1, -1).forEach((v, i) => expect(v).toBeCloseTo(corner(rotated, 1, -1)[i] + [3, 2][i], 2));
  });
  it("stops at a minimum size", () => {
    expect(resizeFrame(frame, { sx: 1, sy: 1 }, -500, -500)).toMatchObject({ x: 10, y: 20, w: MIN_SIZE_MM, h: MIN_SIZE_MM });
  });
});

describe("crop view", () => {
  it("round-trips and never stretches", () => {
    const image = { width: 380, height: 632 };
    const frame = { w: 100, h: 60 };
    const view = { zoom: 2.5, panX: 0.2, panY: 0.9 };
    const crop = cropFromView(image, frame, view);
    expect(stretchRatio(image, crop, frame)).toBeCloseTo(1, 9);
    const back = viewFromCrop(image, frame, crop);
    expect(back.zoom).toBeCloseTo(2.5);
    expect(back.panX).toBeCloseTo(0.2);
    expect(back.panY).toBeCloseTo(0.9);
  });
});
