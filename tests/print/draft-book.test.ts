import { describe, expect, it } from "vitest";
import { bookSchema, textOnFold } from "@/lib/print/book";
import { type DraftMemory, draftBook, withoutLost } from "@/lib/print/draft-book";
import type { PageElement } from "@/lib/print/page-schema";
import { imageWarnings, textWarnings } from "@/lib/print/warnings";

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const photo = (width = 3000, height = 4000) => ({ id: uuid(), width, height });
const memory = (photos: DraftMemory["photos"], caption = ""): DraftMemory => ({ id: uuid(), caption, byline: "2026년 12월 24일 (목)", photos });
const inside = (elements: PageElement[]) =>
  elements.every((el) => el.x >= -3 && el.y >= -3 && el.x + el.w <= 299.01 && el.y + el.h <= 213.01);

describe("draftBook", () => {
  const long = "다 같이 웃던 밤이 오래 기억에 남았다. ".repeat(45).slice(0, 1000);
  const memories = [
    memory([photo()]),
    memory([photo(4000, 3000)], "바다"),
    memory([photo(1000, 3000)], "아주 긴 사진"),
    memory([photo(), photo()], "둘"),
    memory([photo(4000, 3000), photo()], "둘\n셋"),
    memory([photo(), photo(), photo()], "셋"),
    memory(Array.from({ length: 10 }, () => photo()), "열 장"),
    memory([photo()], long),
    memory([], "편지"),
    memory([], "줄\n".repeat(400)),
  ];
  const book = draftBook("우리의 슬기로운 순간들", memories)!;
  const all = book.spreads.flatMap((spread) => spread.elements);

  it("makes a valid book that holds every photo and word without print problems", () => {
    expect(bookSchema.safeParse(book).error).toBeUndefined();
    const sizes = new Map(memories.flatMap((m) => m.photos).map((p) => [p.id, p]));
    const placed = new Set(all.flatMap((el) => (el.type === "image" ? [el.assetId] : [])));
    expect(placed).toEqual(new Set(sizes.keys()));
    for (const m of memories.filter((m) => m.caption)) {
      const words = all.flatMap((el) => (el.type === "text" && el.memoryId === m.id ? [el.text] : [])).join("");
      expect(words.replace(/\s/g, "")).toContain(m.caption.replace(/\s/g, ""));
    }
    for (const element of all) {
      if (element.type === "text") expect(textWarnings(element)).toEqual([]);
      if (element.type === "image") expect(imageWarnings(element, sizes.get(element.assetId)!).filter((w) => w.code === "image-stretched")).toEqual([]);
      expect(textOnFold(element)).toBe(false);
    }
    expect(inside(all)).toBe(true);
  });

  it("puts the first photo and the title on the front cover", () => {
    expect(book.spreads[0].elements.map((el) => (el.type === "image" ? el.assetId : el.type === "text" && el.text))).toEqual([memories[0].photos[0].id, "우리의 슬기로운 순간들", "책팔자."]);
    expect(book.spreads[0].elements.slice(0, 2).every((el) => el.x >= 148)).toBe(true);
  });

  it("fits the longest title, starts at eight pages and refuses a book that is too thick", () => {
    const small = draftBook("가".repeat(40), [memory([photo()])])!;
    expect(small.pageCount).toBe(8);
    expect(small.spreads[0].elements.flatMap((el) => (el.type === "text" ? textWarnings(el) : []))).toEqual([]);
    expect(draftBook("책", Array.from({ length: 62 }, () => memory([photo()])))!.pageCount).toBe(64);
    expect(draftBook("책", Array.from({ length: 63 }, () => memory([photo()])))).toBeNull();
  });

  it("removes only what may no longer be used", () => {
    const assets = new Set(memories.flatMap((m) => m.photos.map((p) => p.id)));
    const ids = new Set(memories.map((m) => m.id));
    expect(withoutLost(book, { assets, memories: ids })).toEqual({ book, removed: 0 });
    const letter = memories[8];
    ids.delete(letter.id);
    const result = withoutLost(book, { assets, memories: ids });
    expect(result.removed).toBe(2);
    expect(JSON.stringify(result.book)).not.toContain(letter.id);
  });
});
