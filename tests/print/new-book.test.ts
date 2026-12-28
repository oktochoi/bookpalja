import { describe, expect, it } from "vitest";
import { withText } from "@/features/editor/element-ops";
import { addSheet, bookSchema, canRemoveSheet, readBook, hasShortBleed, removeSheet, textOnFold } from "@/lib/print/book";
import { withPaper, withUsualPaper } from "@/features/editor/background";
import { COVER_COLORS, isOwnLook } from "@/lib/print/covers";
import { firstBook, newBook } from "@/lib/print/new-book";
import type { PageElement } from "@/lib/print/page-schema";
import { textWarnings } from "@/lib/print/warnings";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const photo = (assetId: string, n: number): PageElement => ({ type: "image", id: `p${n}`, zIndex: n, x: 10, y: 10, w: 50, h: 50, rotation: 0, assetId, crop: { x: 0, y: 0, w: 1, h: 1 } });

describe("newBook", () => {
  it("holds nothing but the title, on the front cover, even when it is long", () => {
    const book = newBook("가".repeat(40));
    expect(bookSchema.safeParse(book).success).toBe(true);
    expect(book.spreads.map((spread) => spread.elements.length)).toEqual([1, 0, 0, 0]);
    const [title] = book.spreads[0].elements;
    if (title.type !== "text") throw new Error("expected a text");
    expect(title.x).toBeGreaterThan(148);
    expect(textWarnings(title)).toEqual([]);
    expect(textOnFold(title)).toBe(false);
  });

  it("puts a picked photo over the top of the cover, past the cut edges", () => {
    const book = newBook("가".repeat(40), { id: id(1), width: 3000, height: 2000 });
    expect(bookSchema.safeParse(book).success).toBe(true);
    const [picture, title] = book.spreads[0].elements;
    expect(picture).toMatchObject({ type: "image", assetId: id(1), x: 148, y: -3, w: 151 });
    expect(hasShortBleed(picture)).toBe(false);
    expect(title.y).toBeGreaterThan(picture.y + picture.h);
    expect(title.y + title.h).toBeLessThanOrEqual(202);
  });

  it("gives up its last sheet only while that is blank", () => {
    const book = newBook("책");
    expect(removeSheet(book)).toMatchObject({ pageCount: 4 });
    expect(bookSchema.safeParse(removeSheet(book)).success).toBe(true);
    expect(canRemoveSheet(removeSheet(book))).toBe(false);
    book.spreads[2].elements.push(photo(id(1), 1));
    expect(canRemoveSheet(book)).toBe(false);
  });
});

it("readBook leaves out single parts that make no sense, and nothing else", () => {
  const book = newBook("책");
  const good = photo(id(1), 1);
  const stored = { ...book, spreads: book.spreads.map((spread, i) => (i === 1 ? { ...spread, elements: [good, { ...good, id: "odd", w: -1 }, good, { type: "video" }] } : spread)) };
  expect(readBook(stored)?.spreads.map((spread) => spread.elements.length)).toEqual([1, 1, 0, 0]);
  expect(readBook({ ...stored, spreads: stored.spreads.slice(1) })).toBeNull();
  expect(readBook(null)).toBeNull();
});

it("withText makes room for more words but never shrinks the box", () => {
  const [title] = newBook("책").spreads[0].elements;
  if (title.type !== "text") throw new Error("expected a text");
  const longer = withText(title, { text: "한 줄\n".repeat(12) });
  expect(longer.h).toBeGreaterThan(title.h);
  expect(textWarnings(longer)).toEqual([]);
  expect(withText(longer, { text: "짧게" }).h).toBe(longer.h);
});

it("a cover for the style has the colour it was shown with, and one like the album its letters", () => {
  const look = { color: "cobalt", style: "classic", layout: null } as const;
  const ask = { title: "바다", coverId: null, template: { theme: "classic", photoIds: [], memoryIds: [] } } as const;
  const [own, album] = (["theme", "album"] as const).map((cover) => firstBook({ ...ask, template: { ...ask.template, photoIds: [], memoryIds: [] }, cover }, look, [], []).book.spreads[0].elements);
  expect(own.find((el) => el.type === "shape" && el.design === "paper-plain")).toMatchObject({ color: COVER_COLORS.forest.paper });
  expect(album.find((el) => el.type === "shape" && el.design === "paper-plain")).toMatchObject({ color: COVER_COLORS.cobalt.paper });
  expect(album.find((el) => el.type === "text")).toMatchObject({ fontId: "nanum-myeongjo-bold" });
  expect([isOwnLook(look), isOwnLook({ ...look, color: "sage" }), isOwnLook({ ...look, style: "photo" })]).toEqual([false, true, true]);
});

it("new pages have the paper of the others, and can still be taken out", () => {
  const book = newBook("책");
  expect(withUsualPaper(addSheet(book, ["a", "b"]), [["a", "pa"], ["b", "pb"]]).spreads.slice(-2).map((spread) => spread.elements)).toEqual([[], []]);
  book.spreads[1].elements = withPaper([photo(id(1), 1)], "both", { design: "paper-fiber", color: "#f6efe0" }, () => "paper");
  const more = withUsualPaper(addSheet(book, ["a", "b"]), [["a", "pa"], ["b", "pb"]]);
  expect(more.spreads.slice(-2).map((spread) => spread.elements[0])).toMatchObject([{ id: "pa", design: "paper-fiber" }, { id: "pb", design: "paper-fiber" }]);
  expect(bookSchema.safeParse(more).success).toBe(true);
  expect(canRemoveSheet(more)).toBe(true);
});
