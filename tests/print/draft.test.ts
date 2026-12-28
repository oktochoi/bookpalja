import { describe, expect, it } from "vitest";
import { COVERS, type CoverColor } from "@/components/book-cover";
import type { BookMemory } from "@/lib/books";
import { newId } from "@/lib/new-id";
import { type BookDocument, bookSchema, bounds } from "@/lib/print/book";
import { printProblems } from "@/lib/print/check";
import { COVER_COLORS, albumCover, themeCover } from "@/lib/print/covers";
import { type DraftMemory, cutWords, draftBook } from "@/lib/print/draft";
import { KEEP, type PagePhoto } from "@/lib/print/page-layouts";
import type { ImageElement, TextElement } from "@/lib/print/page-schema";
import { THEMES, THEME_IDS, type ThemeId, themeOf } from "@/lib/print/themes";

const SHAPES: [number, number][] = [[4000, 3000], [3000, 4000], [3500, 3500], [4800, 2700], [2700, 4800], [6000, 2000]];
const photo = (i: number): PagePhoto => ({ id: newId(), width: SHAPES[i % 6][0], height: SHAPES[i % 6][1] });
const words = (length: number) => "그날 바다는 생각보다 차가웠고 우리는 오래 걸었다 ".repeat(200).slice(0, length).trim();
const memory = (i: number, photos: number, length = 0): DraftMemory => ({ id: newId(), caption: words(length), date: `2026-12-${String((i % 28) + 1).padStart(2, "0")}`, photos: Array.from({ length: photos }, (_, k) => photo(i + k)) });
const draft = (id: ThemeId, memories: DraftMemory[]) => draftBook({ theme: themeOf(id), cover: themeCover(id, "우리의 겨울 바다", "cobalt", memories[0]?.photos[0]), memories });
const inside = (book: BookDocument) => book.spreads.slice(1).flatMap((spread) => spread.elements);
const photosIn = (book: BookDocument) => inside(book).filter((el): el is ImageElement => el.type === "image");
const asMemories = (memories: DraftMemory[]) => memories.map((one): BookMemory => ({ id: one.id, author_id: "a", author_name: "하린", caption: one.caption, occurred_on: one.date, photos: one.photos, print_ok: true, visibility: "members", digital_consent: true }));

const MIXED = [memory(0, 1, 30), memory(1, 3, 60), memory(2, 0, 40), memory(3, 5), memory(4, 2, 400), memory(5, 1, 3000), memory(6, 0, 2600), memory(7, 7, 20), memory(8, 1), memory(9, 1)];

describe.each(THEME_IDS)("a %s book from chosen memories", (id) => {
  it("shows every photo once and all words in order, with nothing to warn about", () => {
    const { book, left } = draft(id, MIXED);
    expect(bookSchema.safeParse(book).error).toBeUndefined();
    expect(left).toEqual([]);
    expect(photosIn(book).map((el) => el.assetId)).toEqual(MIXED.flatMap((one) => one.photos.map((p) => p.id)));
    for (const one of MIXED) {
      const said = inside(book).filter((el): el is TextElement => el.type === "text" && el.memoryId === one.id).map((el) => el.text).join("");
      expect(said.replace(/\s/g, "")).toContain(one.caption.replace(/\s/g, ""));
    }
    const { stops, looks, blankCover } = printProblems(book, asMemories(MIXED));
    expect([stops, looks, blankCover]).toEqual([[], [], false]);
  });

  it("keeps photos of any shape whole, or nearly", () => {
    for (let count = 1; count <= 4; count++) for (let first = 0; first < 6; first++) {
      const { book } = draft(id, [memory(first, count, first % 2 ? 40 : 0)]);
      for (const el of photosIn(book)) expect(el.crop.w * el.crop.h).toBeGreaterThanOrEqual(KEEP - 0.01);
    }
  });

  it("puts nothing over anything else on a page, and no words near the cut", () => {
    const { book } = draft(id, MIXED);
    for (const { elements } of book.spreads.slice(1)) {
      const parts = elements.filter((el) => el.zIndex > 0 && (el.type === "text" || el.type === "image")).map((el) => ({ el, box: bounds(el) }));
      parts.forEach(({ el, box }, i) => {
        if (el.type === "text") expect([box.top >= 8, box.bottom <= 202.1, box.left >= 8, box.right <= 288]).toEqual([true, true, true, true]);
        for (const other of parts.slice(i + 1)) {
          const over = Math.min(box.right, other.box.right) - Math.max(box.left, other.box.left) > 3 && Math.min(box.bottom, other.box.bottom) - Math.max(box.top, other.box.top) > 3;
          expect(over, `${el.type} over ${other.el.type}`).toBe(false);
        }
      });
    }
  });

  it("puts more on a page before it leaves anything out, and says what did not fit", () => {
    const many = Array.from({ length: 40 }, (_, i) => memory(i, 4));
    expect(draft(id, many)).toMatchObject({ left: [], book: { pageCount: expect.any(Number) } });
    const tooMany = Array.from({ length: 80 }, (_, i) => memory(i, 4, 20));
    const { book, left } = draft(id, tooMany);
    expect(book.pageCount).toBe(64);
    expect(left.length).toBeGreaterThan(0);
    expect(new Set(photosIn(book).map((el) => el.assetId)).size).toBe(photosIn(book).length);
    const shown = new Set(photosIn(book).map((el) => el.assetId));
    for (const one of tooMany) if (!left.includes(one.id)) expect(one.photos.every((p) => shown.has(p.id))).toBe(true);
  });
});

it("never repeats a photo, and makes a book of one memory", () => {
  const one = memory(0, 2);
  expect(photosIn(draft("minimal", [one, one]).book)).toHaveLength(2);
  expect(draft("classic", [memory(1, 1)]).book.pageCount).toBe(4);
  expect(draft("classic", []).book.pageCount).toBe(4);
});

it("cuts long words between words, and only an endless one inside", () => {
  const { body } = THEMES.classic;
  const [now, later] = cutWords(words(3000), body, 100, 100);
  expect(`${now} ${later}`).toBe(words(3000));
  expect(cutWords("가".repeat(5000), body, 100, 100)[0].length).toBeGreaterThan(100);
});

it("gives a book the colours of its album, and covers that can be printed", () => {
  for (const [color, { className }] of Object.entries(COVERS) as [CoverColor, { className: string }][]) {
    const [, paper, ink] = /bg-\[(#\w+)\] text-(\[#\w+\]|white)/.exec(className)!;
    expect(COVER_COLORS[color]).toEqual({ paper: paper.toLowerCase(), ink: ink === "white" ? "#ffffff" : ink.slice(1, -1).toLowerCase() });
  }
  const chosen = [0, 1, 2, 3].map(photo);
  const known = asMemories([{ id: newId(), caption: "", date: null, photos: chosen }]);
  const titles = ["바다", "우리가 함께 걸었던 겨울 바다의 기록", "아주아주아주아주아주아주아주아주아주아주아주아주아주긴제목이에요정말로길어요"];
  const layouts = (["top", "middle", "bottom"] as const).flatMap((title) => (["left", "center"] as const).flatMap((align) => (["none", "window", "circle", "full"] as const).map((photo) => ({ title, align, photo }))));
  const looks = [...(["classic", "photo", "polaroid", "full", "collage"] as const).map((style) => ({ style, layout: null })), ...layouts.map((layout) => ({ style: "custom" as const, layout }))];
  for (const title of titles) {
    const covers = [
      ...looks.flatMap((look) => [0, 1, 2, 3, 4].map((count) => albumCover(title, { color: "wine", ...look }, chosen.slice(0, count)))),
      ...THEME_IDS.flatMap((id) => [undefined, ...chosen].map((one) => themeCover(id, title, "butter", one))),
    ];
    for (const cover of covers) {
      const { book } = draftBook({ theme: themeOf("minimal"), cover, memories: [] });
      expect(bookSchema.safeParse(book).error).toBeUndefined();
      expect(printProblems(book, known).looks).toEqual([]);
      const text = cover.elements.find((el) => el.type === "text")!;
      expect([text.x >= 156, text.x + text.w <= 288.1, text.y >= 8, text.y + text.h <= 202.1]).toEqual([true, true, true, true]);
    }
  }
});
