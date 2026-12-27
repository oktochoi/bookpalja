import { useReducer } from "react";
import type { BookDocument } from "@/lib/print/book";
import { applySteps, same, stepsBetween } from "@/lib/print/book-ops";

const LIMIT = 100;
const MERGE_MS = 800;
/** One thing this person did: the book just before and just after it. */
type Entry = { before: BookDocument; after: BookDocument };
type State = {
  present: BookDocument;
  /** The last version known to be stored; what differs from it still has to be sent. */
  stored: BookDocument;
  past: Entry[];
  future: Entry[];
  key?: string;
  at: number;
  /** The order of the spreads before and after others' changes came in, to stay at the same one. */
  moved: { from: string[]; to: string[] } | null;
  /** How often something could not be undone or kept, because someone else changed or deleted it. */
  lost: number;
};
type Action =
  | { type: "change"; update: (book: BookDocument) => BookDocument; key?: string; at: number }
  | { type: "undo" }
  | { type: "redo" }
  /** `sent`: the version whose changes are part of `stored`; without it nothing was sent. */
  | { type: "stored"; stored: BookDocument; sent?: BookDocument };

export const startHistory = (book: BookDocument): State => ({ present: book, stored: book, past: [], future: [], at: 0, moved: null, lost: 0 });

export function historyReducer(state: State, action: Action): State {
  const { past, present, future } = state;
  if (action.type === "stored") {
    // Others' changes come from the server; what was not sent yet goes back on top.
    const { book, skipped } = applySteps(action.stored, stepsBetween(action.sent ?? state.stored, present));
    const ids = ({ spreads }: BookDocument) => spreads.map((spread) => spread.id);
    // A step that goes on while others' work came in would undo that work too, so it ends here.
    const key = same(present.spreads, book.spreads) ? state.key : undefined;
    return { ...state, present: book, stored: action.stored, key, moved: { from: ids(present), to: ids(book) }, lost: state.lost + skipped };
  }
  if (action.type === "undo" || action.type === "redo") {
    const back = action.type === "undo";
    const entry = back ? past.at(-1) : future[0];
    if (!entry) return state;
    const [from, to] = back ? [entry.after, entry.before] : [entry.before, entry.after];
    // Only this person's own change is taken back, on top of what others did meanwhile.
    const { book, skipped } = present === from ? { book: to, skipped: 0 } : applySteps(present, stepsBetween(from, to), from);
    const done = { before: back ? book : present, after: back ? present : book };
    return {
      ...state, present: book, key: undefined, at: 0, lost: state.lost + skipped,
      past: back ? past.slice(0, -1) : [...past, done],
      future: back ? [done, ...future] : future.slice(1),
    };
  }
  const next = action.update(present);
  if (next === present) return state;
  // A drag, a slider or typing sends many changes that should undo together.
  const merge = action.key !== undefined && action.key === state.key && action.at - state.at < MERGE_MS;
  const last = merge && past.at(-1);
  return {
    ...state,
    past: last ? [...past.slice(0, -1), { before: last.before, after: next }] : [...past, { before: present, after: next }].slice(-LIMIT),
    present: next,
    future: [],
    key: action.key,
    at: action.at,
  };
}

export function useBookHistory(initial: BookDocument) {
  const [state, dispatch] = useReducer(historyReducer, initial, startHistory);
  return {
    book: state.present,
    stored: state.stored,
    moved: state.moved,
    lost: state.lost,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    change: (update: (book: BookDocument) => BookDocument, key?: string) =>
      dispatch({ type: "change", update, key, at: Date.now() }),
    undo: () => dispatch({ type: "undo" }),
    redo: () => dispatch({ type: "redo" }),
    setStored: (stored: BookDocument, sent?: BookDocument) => dispatch({ type: "stored", stored, sent }),
  };
}
