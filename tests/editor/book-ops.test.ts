import { describe, expect, it } from "vitest";
import { withState } from "@/features/editor/book-state";
import { historyReducer, startHistory } from "@/features/editor/use-book-history";
import { type BookDocument, addSheet, bookSchema, createBook, moveSpread, removeSheet, takeOutSpread } from "@/lib/print/book";
import { type Step, applySteps, same, stepsBetween, stepsSchema } from "@/lib/print/book-ops";
import type { ImageElement, PageElement, StrokeElement, TextElement } from "@/lib/print/page-schema";
import { samplePage } from "../print/fixtures";

const part = <T extends PageElement>(type: T["type"], id: string, more: Partial<T> = {}) =>
  ({ ...samplePage.elements.find((element) => element.type === type)!, id, ...more }) as T;
const words = (id: string, more: Partial<TextElement> = {}) => part<TextElement>("text", id, more);
const photo = (id: string, more: Partial<ImageElement> = {}) => part<ImageElement>("image", id, more);
const ink = (id: string, more: Partial<StrokeElement> = {}) => part<StrokeElement>("stroke", id, more);
const start = (): BookDocument => {
  const book = createBook(8);
  book.spreads = book.spreads.map((_, i) => ({ id: `s${i}`, elements: i === 1 ? [photo("photo"), words("words"), ink("ink")] : [] }));
  return book;
};
const edit = (book: BookDocument, id: string, set: object): BookDocument =>
  ({ ...book, spreads: book.spreads.map((s) => ({ ...s, elements: s.elements.map((e) => (e.id === id ? ({ ...e, ...set } as PageElement) : e)) })) });
const add = (book: BookDocument, spread: number, ...added: PageElement[]): BookDocument =>
  ({ ...book, spreads: book.spreads.map((s, i) => (i === spread ? { ...s, elements: [...s.elements, ...added] } : s)) });
const drop = (book: BookDocument, id: string): BookDocument =>
  ({ ...book, spreads: book.spreads.map((s) => ({ ...s, elements: s.elements.filter((e) => e.id !== id) })) });
const find = (book: BookDocument, id: string) => book.spreads.flatMap((s) => s.elements).find((e) => e.id === id) as unknown as Record<string, unknown> | undefined;
const order = (book: BookDocument) => book.spreads.map((s) => s.id);

describe("steps", () => {
  it("lead from any version to any other", () => {
    // A fixed sequence, so that a failure can be repeated.
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let n = 0;
    const act = (book: BookDocument): BookDocument => {
      const ids = book.spreads.flatMap((s) => s.elements.map((e) => e.id));
      const id = ids[random(Math.max(1, ids.length))] ?? "none";
      const at = random(book.spreads.length);
      return [
        () => add(book, at, words(`n${n++}`)), () => add(book, at, photo(`n${n++}`)), () => drop(book, id),
        () => edit(book, id, { x: random(100) }), () => edit(book, id, { zIndex: random(9) }),
        () => moveSpread(book, at, random(book.spreads.length)), () => (book.pageCount < 40 ? addSheet(book) : book),
        () => takeOutSpread(book, at), () => (book.pageCount > 8 && !book.spreads.slice(-2).some((s) => s.elements.length) ? removeSheet(book) : book),
      ][random(9)]();
    };
    let from = start();
    for (let round = 0; round < 300; round++) {
      let to = from;
      for (let i = random(8); i >= 0; i--) to = act(to);
      const steps = stepsBetween(from, to);
      expect(stepsSchema.safeParse(steps).success).toBe(true);
      const { book, skipped } = applySteps(from, steps);
      expect(skipped, `round ${round}`).toBe(0);
      expect(order(book)).toEqual(order(to));
      expect(same(book, to), `round ${round}`).toBe(true);
      expect(bookSchema.safeParse(book).success).toBe(true);
      from = to;
    }
  });
  it("say only what changed, with what belongs to it", () => {
    const book = start();
    expect(stepsBetween(book, structuredClone(book))).toEqual([]);
    expect(stepsBetween(book, edit(book, "words", { text: "안녕" }))).toEqual([{ do: "patch", id: "words", type: "text", set: { text: "안녕" } }]);
    const [resized] = stepsBetween(book, edit(book, "photo", { w: 50 })) as Extract<Step, { do: "patch" }>[];
    expect(Object.keys(resized.set).sort()).toEqual(["assetId", "crop", "h", "w"]);
    expect(stepsBetween(book, takeOutSpread(book, 2, "new"))).toEqual([{ do: "add_spread", id: "new", after: "s3" }, { do: "remove_spread", id: "s2", ifBlank: true }]);
  });
  it("refuse anything else from outside", () => {
    const bad = [{ do: "patch", id: "a", type: "text", set: { id: "b" } }, { do: "patch", id: "a", type: "text", set: { memoryId: "b" } }, { do: "patch", id: "a", type: "text", set: { fontId: "comic" } }, { do: "put", spread: "a", element: { type: "text" } }, { do: "remove", id: "" }];
    for (const step of bad) expect(stepsSchema.safeParse([step]).success, JSON.stringify(step)).toBe(false);
  });
  it("same ignores the order of keys, not of lists", () => {
    expect(same({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1, d: undefined })).toBe(true);
    expect(same([1, 2], [2, 1])).toBe(false);
    expect(same({ a: null }, { a: {} })).toBe(false);
  });
});

describe("undo while others edit", () => {
  const mine = (state: ReturnType<typeof startHistory>, update: (book: BookDocument) => BookDocument) => historyReducer(state, { type: "change", update, at: 0 });
  const theirs = (state: ReturnType<typeof startHistory>, update: (book: BookDocument) => BookDocument) => {
    const sent = state.present;
    return historyReducer(state, { type: "stored", stored: update(structuredClone(sent)), sent });
  };
  const undo = (state: ReturnType<typeof startHistory>) => historyReducer(state, { type: "undo" });
  const redo = (state: ReturnType<typeof startHistory>) => historyReducer(state, { type: "redo" });

  it("takes back only one's own change", () => {
    let state = mine(startHistory(start()), (b) => edit(b, "words", { x: 77 }));
    state = theirs(state, (b) => add(edit(b, "words", { text: "친구" }), 2, words("friend")));
    state = undo(state);
    expect(find(state.present, "words")).toMatchObject({ x: 12, text: "친구" });
    expect(find(state.present, "friend")).toBeDefined();
    state = redo(state);
    expect(find(state.present, "words")).toMatchObject({ x: 77, text: "친구" });
    expect(state.lost).toBe(0);
  });
  it("leaves alone what someone else changed or deleted since", () => {
    let state = mine(startHistory(start()), (b) => edit(b, "words", { x: 77, text: "나" }));
    state = undo(theirs(state, (b) => edit(b, "words", { text: "친구" })));
    expect(find(state.present, "words")).toMatchObject({ x: 12, text: "친구" });
    expect(state.lost).toBe(1);

    state = undo(theirs(mine(startHistory(start()), (b) => edit(b, "words", { x: 77 })), (b) => drop(b, "words")));
    expect(find(state.present, "words")).toBeUndefined();
    expect(state.lost).toBe(1);

    // Undoing "add" would delete what the friend wrote in it.
    state = undo(theirs(mine(startHistory(start()), (b) => add(b, 2, words("box"))), (b) => edit(b, "box", { text: "친구" })));
    expect(find(state.present, "box")).toMatchObject({ text: "친구" });
  });
  it("brings back what one deleted, and a spread taken out", () => {
    let state = undo(theirs(mine(startHistory(start()), (b) => drop(b, "photo")), (b) => edit(b, "words", { x: 1 })));
    expect(find(state.present, "photo")).toBeDefined();
    expect(find(state.present, "words")).toMatchObject({ x: 1 });
    state = undo(theirs(mine(startHistory(start()), (b) => takeOutSpread(b, 1, "blank")), (b) => add(b, 1, words("friend"))));
    expect(order(state.present)).toEqual(["s0", "s1", "s2", "s3"]);
    expect(find(state.present, "photo")).toBeDefined();
    expect(find(state.present, "friend")).toBeDefined();
  });
  it("keeps what was done here while a request was under way", () => {
    let state = mine(startHistory(start()), (b) => edit(b, "words", { x: 5 }));
    const sent = state.present;
    state = mine(state, (b) => edit(b, "words", { x: 6 }));
    state = historyReducer(state, { type: "stored", stored: edit(sent, "words", { text: "친구" }), sent });
    expect(find(state.present, "words")).toMatchObject({ x: 6, text: "친구" });
    expect(stepsBetween(state.stored, state.present)).toEqual([{ do: "patch", id: "words", type: "text", set: { x: 6 } }]);
    // Nothing left to send: the very same object.
    const { present } = state;
    state = historyReducer(state, { type: "stored", stored: structuredClone(present), sent: present });
    expect(state.present).toBe(state.stored);
  });
  it("tells where spreads went", () => {
    const state = theirs(startHistory(start()), (b) => moveSpread(b, 1, 2));
    expect(state.moved).toEqual({ from: ["s0", "s1", "s2", "s3"], to: ["s0", "s2", "s1", "s3"] });
  });
});

describe("withState", () => {
  const answer = { revision: 2, title: "", album_id: "", mine: true, assets: {}, lost: null };
  it("fills in what did not change, or asks for everything", () => {
    const book = start();
    const next = withState(book, { ...answer, order: ["s0", "s2", "s1", "s3"], spreads: [{ id: "s2", elements: [words("new"), { type: "odd" }] }] })!;
    expect(order(next)).toEqual(["s0", "s2", "s1", "s3"]);
    expect(next.spreads[1].elements.map((e) => e.id)).toEqual(["new"]);
    expect(next.spreads[2].elements).toHaveLength(3);
    expect(withState(book, { ...answer, order: ["s0", "unknown"], spreads: [] })).toBeNull();
  });
});
