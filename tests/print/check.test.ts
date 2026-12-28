import { describe, expect, it } from "vitest";
import type { BookMemory } from "@/lib/books";
import { newId } from "@/lib/new-id";
import { type BookDocument, createBook } from "@/lib/print/book";
import { canPrint, emptyFrames, printProblems, worthALook } from "@/lib/print/check";
import { coverCrop } from "@/lib/print/image-fit";
import { firstBook, newBook } from "@/lib/print/new-book";
import { THEME_IDS } from "@/lib/print/themes";
import type { PageElement } from "@/lib/print/page-schema";

const photo = { id: newId(), width: 3000, height: 2000 };
const memory = (patch: Partial<BookMemory> = {}): BookMemory => ({
  id: newId(), author_id: newId(), author_name: "하린", caption: "바다", occurred_on: null, photos: [photo], print_ok: true, visibility: "members", digital_consent: true, ...patch,
});
const image = (x = 20, patch = {}): PageElement => ({ type: "image", id: newId(), x, y: 30, w: 90, h: 60, rotation: 0, zIndex: 1, assetId: photo.id, crop: coverCrop(photo, { w: 90, h: 60 }), ...patch });
const text = (words: string, patch = {}): PageElement => ({ type: "text", id: newId(), x: 20, y: 30, w: 100, h: 20, rotation: 0, zIndex: 2, text: words, fontId: "pretendard-regular", sizePt: 12, lineHeight: 1.6, color: "#22241f", align: "left", ...patch });
const withParts = (parts: Record<number, PageElement[]>): BookDocument => {
  const book = createBook(8);
  return { ...book, spreads: book.spreads.map((spread, i) => ({ ...spread, elements: parts[i] ?? [] })) };
};
const codes = (book: BookDocument, memories = [memory()]) => printProblems(book, memories).looks.map(({ code }) => code);

describe("what is checked before a book is printed", () => {
  it("stops an empty book, and tells which pages are blank in others", () => {
    const empty = printProblems(createBook(8), []);
    expect([empty.empty, canPrint(empty)]).toEqual([true, false]);
    const started = printProblems(newBook("우리 책"), []);
    expect(started).toMatchObject({ empty: false, blankCover: false, blankPages: [2, 3, 4, 5, 6, 7], stops: [], looks: [] });
    expect([canPrint(started), worthALook(started)]).toEqual([true, true]);
    // The back cover may be plain; the front cover is asked about.
    expect(printProblems(withParts({ 1: [image(20), image(170)], 2: [image(100)], 3: [image(), image(170)] }), [memory()])).toMatchObject({ blankPages: [], blankCover: true });
  });

  it("stops photos and words without permission, on the page they are on", () => {
    const shy = memory({ print_ok: false });
    const said = memory({ print_ok: false, photos: [] });
    const found = printProblems(withParts({ 1: [image(170), text("바다", { memoryId: said.id })], 2: [image(20, { assetId: newId() })] }), [shy, said]);
    expect(found.stops.map(({ code, page }) => [code, page])).toEqual([["no-print-consent", 3], ["no-print-consent", 2], ["gone", 4]]);
    expect(canPrint(found)).toBe(false);
  });

  it("warns about what the cut or the fold spoils, but not about photos that go over the edge on purpose", () => {
    expect(codes(withParts({ 1: [text("종이 아래로 나간 글", { y: 206 })] }))).toEqual(["text-outside"]);
    expect(codes(withParts({ 1: [text("왼쪽으로 나간 글", { x: -5 })] }))).toEqual(["text-outside"]);
    expect(codes(withParts({ 1: [text("빈 자리만 나간 글", { x: 210, w: 100 })] }))).toEqual([]);
    expect(codes(withParts({ 1: [text("접는 선에 걸친 조금 긴 글이에요", { x: 120 })] }))).toEqual(["text-on-fold"]);
    expect(codes(withParts({ 1: [image(-3, { y: -3, w: 154, h: 216, crop: coverCrop(photo, { w: 154, h: 216 }) })] }))).toEqual(["low-resolution"]);
    expect(codes(withParts({ 1: [image(0)] }))).toEqual(["short-bleed"]);
  });

  it("finds frames whose photo is gone in books of every style, and none while it is there", () => {
    const memories = [memory(), memory({ caption: "" , photos: [{ id: newId(), width: 2000, height: 3000 }] })];
    const photos = memories.flatMap((one) => one.photos);
    for (const theme of THEME_IDS) {
      const { book } = firstBook({ title: "여름", cover: "theme", coverId: photos[0].id, template: { theme, photoIds: photos.map(({ id }) => id), memoryIds: [] } }, { color: "cobalt", style: "classic", layout: null }, photos,
        memories.map(({ id, caption, photos }) => ({ id, caption, date: "2026-08-14", photos })));
      expect(emptyFrames(book)).toEqual([]);
      const without = { ...book, spreads: book.spreads.map((spread) => ({ ...spread, elements: spread.elements.filter((el) => el.type !== "image") })) };
      const framed = theme === "diary" || theme === "classic";
      expect(emptyFrames(without).length, theme).toBe(framed ? 3 : 0);
      expect(codes(without, memories).filter((code) => code === "empty-frame")).toHaveLength(framed ? 3 : 0);
    }
  });
});
