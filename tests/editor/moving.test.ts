import { describe, expect, it } from "vitest";
import { movingOf, movingSchema, withMoving } from "@/features/editor/moving";
import type { ImageElement, PageElement, StrokeElement, TextElement } from "@/lib/print/page-schema";

const text: TextElement = { id: "t", type: "text", x: 10, y: 10, w: 50, h: 10, rotation: 0, zIndex: 1, text: "비밀 이야기", fontId: "pretendard-regular", sizePt: 12, color: "#22241f", align: "left", lineHeight: 1.6 };
const photo: ImageElement = { id: "p", type: "image", x: 10, y: 30, w: 40, h: 30, rotation: 0, zIndex: 2, assetId: "secret-photo", crop: { x: 0, y: 0, w: 1, h: 1 } };
const line: StrokeElement = { id: "s", type: "stroke", x: 0, y: 0, w: 10, h: 10, rotation: 0, zIndex: 3, points: [[1, 1, 0.5], [9, 9, 0.5]], color: "#22241f", widthMm: 1, pressureSource: "simulated" };
const all: PageElement[] = [text, photo, line];

describe("what others are dragging", () => {
  it("is told without words, photos or ink", () => {
    const told = JSON.stringify(movingSchema.parse(movingOf(all)));
    for (const word of ["비밀", "secret", "points"]) expect(told).not.toContain(word);
  });
  it("shows it where it is, in the shape it has, and leaves the rest", () => {
    const moved: PageElement[] = [{ ...text, x: 20, sizePt: 24 }, { ...photo, w: 20, crop: { x: 0.25, y: 0, w: 0.5, h: 1 } }];
    expect(withMoving(all, movingOf(moved), {})).toEqual([...moved, line]);
    expect(withMoving([line], movingOf([{ ...line, w: 20 }]), {})[0]).toMatchObject({ w: 20, points: [[2, 1, 0.5], [18, 9, 0.5]] });
    expect(withMoving(all, [], {})).toBe(all);
  });
  it("ignores what is not here, and messages that make no sense", () => {
    expect(withMoving([line], movingOf([photo]), {})).toEqual([line]);
    expect(movingSchema.safeParse([{ ...movingOf([photo])[0], w: 0 }]).success).toBe(false);
    expect(movingSchema.safeParse([{ ...movingOf([photo])[0], x: 1e9 }]).success).toBe(false);
  });
  it("does not make endless messages", () => {
    expect(movingOf(Array(31).fill(line))).toEqual([]);
  });
});
