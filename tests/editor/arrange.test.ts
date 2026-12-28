import { describe, expect, it } from "vitest";
import { align, around, copies, findSpot, freeSpot, restack, scaled, snap, spotAround, withGroups } from "@/features/editor/arrange";
import { heightOfWords, withWordsInside } from "@/features/editor/element-ops";
import { type BookDocument, createBook } from "@/lib/print/book";
import { applySteps, stepsBetween, stepsSchema } from "@/lib/print/book-ops";
import { angleTo, panPhoto, resizeFrame, trimPhoto } from "@/lib/print/frame";
import type { ImageElement, PageElement, TextElement } from "@/lib/print/page-schema";
import { layoutText, measureMm } from "@/lib/print/text-layout";

const photo = (id: string, more: Partial<ImageElement> = {}): ImageElement => ({
  type: "image", id, assetId: "00000000-0000-4000-8000-000000000001", x: 20, y: 30, w: 40, h: 60, rotation: 0, zIndex: 1, crop: { x: 0.25, y: 0, w: 0.5, h: 1 }, ...more,
});
const text = (id: string, more: Partial<TextElement> = {}): TextElement => ({
  type: "text", id, x: 20, y: 100, w: 60, h: 10, rotation: 0, zIndex: 2, text: "가나다", fontId: "pretendard-regular", sizePt: 12, lineHeight: 1.6, color: "#000000", align: "left", ...more,
});
const pile = (elements: PageElement[]) => [...elements].sort((a, b) => a.zIndex - b.zIndex).map((el) => el.id).join("");
const after = (all: PageElement[], changed: PageElement[]) => all.map((el) => changed.find(({ id }) => id === el.id) ?? el);

describe("arranging", () => {
  it("moves parts through the pile, also from places that are taken twice", () => {
    const all = [photo("a", { zIndex: 1 }), photo("b", { zIndex: 1 }), photo("c", { zIndex: 5 }), photo("d", { zIndex: 9 })];
    const to = (ids: string[], how: Parameters<typeof restack>[2]) => pile(after(all, restack(all, ids, how)));
    expect(to(["a"], "forward")).toBe("bacd");
    expect(to(["d"], "backward")).toBe("abdc");
    expect(to(["a", "b"], "forward")).toBe("cabd");
    expect(to(["c", "d"], "back")).toBe("cdab");
    expect(to(["a", "c"], "front")).toBe("bdac");
    expect(to(["d"], "forward")).toBe("abcd");
    // Only the two that trade places change.
    expect(restack(all, ["d"], "backward").filter((el) => "cd".includes(el.id))).toHaveLength(2);
  });
  it("selects a group as a whole", () => {
    const all = [photo("a", { groupId: "g" }), photo("b"), text("c", { groupId: "g" })];
    expect(withGroups(all, ["c"])).toEqual(["a", "c"]);
    expect(withGroups(all, ["b"])).toEqual(["b"]);
  });
  it("lines up one part with its page and several with each other", () => {
    expect(align([photo("a", { x: 200 })], "right")[0].x).toBe(256);
    expect(align([photo("a")], "center")[0].x).toBe(54);
    const [a, b] = align([photo("a"), text("b", { x: 100 })], "right");
    expect([a.x + a.w, b.x + b.w]).toEqual([160, 160]);
    // A turned one by what is seen of it.
    expect(around(align([photo("a", { rotation: 90 })], "left")).left).toBeCloseTo(0);
  });
  it("copies with new names, together again and unlocked", () => {
    let n = 0;
    const [a, b] = copies([photo("a", { groupId: "g", locked: true }), text("b", { groupId: "g" })], [photo("z", { zIndex: 7 })], () => `new${n++}`);
    expect(new Set([a.id, b.id, "a", "b"]).size).toBe(4);
    expect(a.groupId).toBe(b.groupId);
    expect(a).toMatchObject({ x: 26, y: 36, zIndex: 8, locked: false });
    expect(a.groupId).not.toBe("g");
  });
  it("grows several parts in step, words included", () => {
    const [a, b] = scaled([photo("a", { borderMm: 2 }), text("b")], 1.5, { x: 20, y: 30 });
    expect(a).toMatchObject({ x: 20, y: 30, w: 60, h: 90, borderMm: 3 });
    expect(b).toMatchObject({ x: 20, y: 135, w: 90, sizePt: 18 });
    expect(layoutText(b as TextElement).lines).toHaveLength(1);
    expect((scaled([text("b")], 0.01, { x: 0, y: 0 })[0] as TextElement).sizePt).toBe(4);
  });
  it("holds on to the nearest line within reach only", () => {
    expect(snap([10, 20], [11.5, 20.4], 2)).toEqual({ by: expect.closeTo(0.4), line: 20.4 });
    expect(snap([10], [13], 2)).toEqual({ by: 0, line: null });
    expect(snap([10], [10], 0)).toEqual({ by: 0, line: 10 });
  });
});

describe("handles", () => {
  it("keeps the shape at a corner and changes it at a side", () => {
    expect(resizeFrame(photo("a"), { sx: 1, sy: 1 }, 20, 30, true)).toMatchObject({ x: 20, y: 30, w: 60, h: 90 });
    expect(resizeFrame(photo("a"), { sx: -1, sy: 0 }, -10, 50)).toMatchObject({ x: 10, y: 30, w: 50, h: 60 });
  });
  it("turns towards the pointer and holds on to straight", () => {
    const frame = photo("a", { x: 0, y: 0, w: 10, h: 10 });
    expect(angleTo(frame, { x: 5, y: -20 }, false)).toBe(0);
    expect(angleTo(frame, { x: 30, y: 6 }, false)).toBe(90);
    expect(angleTo(frame, { x: 15, y: -12 }, false)).toBe(30);
    expect(angleTo(frame, { x: 14, y: -12 }, true)).toBe(30);
  });
  it("moves the photo in its frame, no further than its edge", () => {
    expect(panPhoto(photo("a"), 8, 8).crop).toEqual({ x: 0.15, y: 0, w: 0.5, h: 1 });
    expect(panPhoto(photo("a"), -500, 0).crop.x).toBe(0.5);
    // Turned a quarter, down on the paper is sideways in the photo.
    expect(panPhoto(photo("a", { rotation: 90 }), 0, 8).crop.x).toBeCloseTo(0.15);
  });
  it("cuts and uncovers without moving or stretching the photo", () => {
    const cut = trimPhoto(photo("a"), { sx: -1, sy: 1 }, 10, -15);
    expect(cut).toMatchObject({ x: 30, y: 30, w: 30, h: 45 });
    expect(cut.crop).toEqual({ x: 0.375, y: 0, w: 0.375, h: 0.75 });
    expect(trimPhoto(photo("a"), { sx: 1, sy: 0 }, 500, 0)).toMatchObject({ x: 20, w: 60, crop: { x: 0.25, w: 0.75 } });
  });
});

describe("later properties", () => {
  const book = (element: PageElement): BookDocument => {
    const made = createBook(8);
    return { ...made, spreads: made.spreads.map((spread, i) => ({ id: `s${i}`, elements: i === 1 ? [element] : [] })) };
  };
  it("can be taken back over JSON, and then nothing is left to send", () => {
    const plain = photo("a");
    const fancy = { ...plain, opacity: 0.5, locked: true, groupId: "g", borderMm: 2 };
    const steps = stepsSchema.parse(JSON.parse(JSON.stringify(stepsBetween(book(fancy), book(plain)))));
    expect(steps).toEqual([{ do: "patch", type: "image", id: "a", set: { opacity: 1, locked: false, groupId: null, borderMm: 0 } }]);
    const { book: back } = applySteps(book(fancy), steps);
    expect(stepsBetween(back, book(plain))).toEqual([]);
    // What only says so differently does not stand in the way of undoing.
    expect(applySteps(back, [{ do: "remove", id: "a" }], book(plain)).skipped).toBe(0);
  });
  it("spaces letters between, not after them", () => {
    const [near, wide] = [0, 0.5].map((spacing) => measureMm("가나다", "pretendard-regular", 10, spacing));
    expect(wide - near).toBeCloseTo((2 * 5 * 25.4) / 72);
    expect(layoutText(text("a", { w: near + 1, sizePt: 10, letterSpacing: 0.5 })).lines.length).toBeGreaterThan(1);
  });
});

it("finds room for something new on its page", () => {
  const box = (x: number, y: number, w: number, h: number) => ({ type: "shape", id: `${x}-${y}`, x, y, w, h, rotation: 0, zIndex: 1, design: "rect", color: "#000000", lineMm: 0 }) as PageElement;
  expect(freeSpot([], 148, 28, 20)).toEqual({ x: 148 + 60, y: 95 });
  const spot = freeSpot([box(180, 60, 80, 90)], 148, 28, 20);
  expect(spot.x >= 148 + 8 && (spot.y + 20 <= 60 || spot.y >= 150 || spot.x + 28 <= 180 || spot.x >= 260)).toBe(true);
  expect(freeSpot([box(148, 0, 148, 210)], 148, 28, 20)).toEqual({ x: 208, y: 95 }); // full: on top, in the middle
});

it("finds a wanted place first, the nearest one next, and says when there is none", () => {
  const box = (x: number, y: number, w: number, h: number) => photo("box", { x, y, w, h });
  expect(findSpot([], 148, 110, 80, { x: 19, y: 20 })).toEqual({ x: 167, y: 20 });
  const under = findSpot([box(167, 20, 110, 80)], 148, 110, 80, { x: 19, y: 20 })!;
  expect([under.x, under.y >= 100]).toEqual([167, true]);
  expect(findSpot([box(167, 60, 110, 90)], 148, 110, 80, { x: 19, y: 20 })).toBeNull();
});

it("puts something around a pressed point, without leaving the page that was pressed", () => {
  expect(spotAround({ x: 74, y: 100 }, 60, 40)).toEqual({ x: 44, y: 80 });
  expect(spotAround({ x: 146, y: 205 }, 60, 40)).toEqual({ x: 80, y: 162 });
  expect(spotAround({ x: 150, y: 2 }, 60, 40)).toEqual({ x: 156, y: 8 });
});

it("never leaves a text box lower than its words", () => {
  const two = text("a", { h: 3, y: 100, text: "가\n나" });
  const down = withWordsInside(two, false) as TextElement;
  expect([down.y, down.h]).toEqual([100, heightOfWords(two)]);
  const up = withWordsInside(two, true) as TextElement;
  expect(up.y + up.h).toBeCloseTo(103, 5);
  expect(withWordsInside({ ...two, h: 60 }, false)).toMatchObject({ h: 60 });
});
