import { describe, expect, it } from "vitest";
import { withText } from "@/features/editor/element-ops";
import { bookSchema, canRemoveSheet, hasShortBleed, removeSheet, textOnFold } from "@/lib/print/book";
import { newBook, withoutLost } from "@/lib/print/new-book";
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

it("withoutLost removes only what may no longer be used", () => {
  const book = newBook("책");
  const words: PageElement = { ...book.spreads[0].elements[0], id: "w", memoryId: id(3) } as PageElement;
  book.spreads[1].elements.push(photo(id(1), 1), photo(id(2), 2), words);
  const all = { assets: new Set([id(1), id(2)]), memories: new Set([id(3)]) };
  expect(withoutLost(book, all)).toEqual({ book, removed: 0 });
  const result = withoutLost(book, { assets: new Set([id(1)]), memories: new Set() });
  expect(result.removed).toBe(2);
  expect(result.book.spreads.map((spread) => spread.elements.map((el) => el.id))).toEqual([["el-1"], ["p1"], [], []]);
});

it("withText makes room for more words but never shrinks the box", () => {
  const [title] = newBook("책").spreads[0].elements;
  if (title.type !== "text") throw new Error("expected a text");
  const longer = withText(title, { text: "한 줄\n".repeat(12) });
  expect(longer.h).toBeGreaterThan(title.h);
  expect(textWarnings(longer)).toEqual([]);
  expect(withText(longer, { text: "짧게" }).h).toBe(longer.h);
});
