import { describe, expect, it } from "vitest";
import { strokeFrom, touchesStroke } from "@/features/editor/element-ops";
import { historyReducer } from "@/features/editor/use-book-history";
import { type BookDocument, addSheet, createBook } from "@/lib/print/book";

describe("touchesStroke", () => {
  const base = { id: "00000000-0000-4000-8000-000000000001", zIndex: 1, pressureSource: "pen" as const, widthMm: 1, color: "#000000" };
  const line = strokeFrom([[10, 50, 0.5], [90, 50, 0.5]], base);

  it("catches ink a fast eraser jumps over", () => {
    expect(touchesStroke(line, { x: 50, y: 20 }, { x: 50, y: 80 }, 1)).toBe(true);
  });
  it("reaches the eraser radius plus half the line, and no further", () => {
    expect(touchesStroke(line, { x: 50, y: 48.6 }, { x: 50, y: 48.6 }, 1)).toBe(true);
    expect(touchesStroke(line, { x: 50, y: 48.4 }, { x: 50, y: 48.4 }, 1)).toBe(false);
    expect(touchesStroke(line, { x: 95, y: 20 }, { x: 95, y: 80 }, 1)).toBe(false);
  });
  it("follows rotation", () => {
    const upright = { ...line, rotation: 90 };
    expect(touchesStroke(upright, { x: 45, y: 20 }, { x: 55, y: 20 }, 1)).toBe(true);
    expect(touchesStroke(upright, { x: 20, y: 45 }, { x: 20, y: 55 }, 1)).toBe(false);
  });
  it("erases a single dot", () => {
    expect(touchesStroke(strokeFrom([[10, 10, 0.5]], base), { x: 5, y: 10 }, { x: 15, y: 10 }, 1)).toBe(true);
  });
});

describe("historyReducer", () => {
  const start = { past: [], present: createBook(8), future: [], at: 0 };
  const change = (key: string | undefined, at: number, update = (b: BookDocument) => addSheet(b)) =>
    ({ type: "change", update, key, at }) as const;

  it("undoes one drag in one step", () => {
    let state = historyReducer(start, change("drag-1", 1000));
    state = historyReducer(state, change("drag-1", 1100));
    state = historyReducer(state, change("drag-2", 1200));
    expect(state.present.pageCount).toBe(20);
    state = historyReducer(state, { type: "undo" });
    expect(state.present.pageCount).toBe(16);
    state = historyReducer(state, { type: "undo" });
    expect(state.present).toBe(start.present);
    expect(historyReducer(state, { type: "redo" }).present.pageCount).toBe(16);
  });
  it("drops redo after a new change and ignores changes that do nothing", () => {
    let state = historyReducer(start, change(undefined, 1));
    state = historyReducer(state, { type: "undo" });
    expect(historyReducer(state, change("k", 2, (b) => b))).toBe(state);
    expect(historyReducer(state, change("k", 2)).future).toEqual([]);
  });
  it("starts a new step after a pause", () => {
    let state = historyReducer(start, change("edit", 1000));
    state = historyReducer(state, change("edit", 3000));
    expect(state.past).toHaveLength(2);
  });
});
