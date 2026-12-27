import { useReducer } from "react";
import type { BookDocument } from "@/lib/print/book";

const LIMIT = 100;
const MERGE_MS = 800;
type State = { past: BookDocument[]; present: BookDocument; future: BookDocument[]; key?: string; at: number };
type Action =
  | { type: "change"; update: (book: BookDocument) => BookDocument; key?: string; at: number }
  | { type: "undo" }
  | { type: "redo" };

export function historyReducer(state: State, action: Action): State {
  const { past, present, future } = state;
  if (action.type === "undo") {
    if (!past.length) return state;
    return { past: past.slice(0, -1), present: past.at(-1)!, future: [present, ...future], at: 0 };
  }
  if (action.type === "redo") {
    if (!future.length) return state;
    return { past: [...past, present], present: future[0], future: future.slice(1), at: 0 };
  }
  const next = action.update(present);
  if (next === present) return state;
  // A drag, a slider or typing sends many changes that should undo together.
  const merge = action.key !== undefined && action.key === state.key && action.at - state.at < MERGE_MS;
  return {
    past: merge ? past : [...past, present].slice(-LIMIT),
    present: next,
    future: [],
    key: action.key,
    at: action.at,
  };
}

export function useBookHistory(initial: BookDocument) {
  const [state, dispatch] = useReducer(historyReducer, { past: [], present: initial, future: [], at: 0 });
  return {
    book: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    change: (update: (book: BookDocument) => BookDocument, key?: string) =>
      dispatch({ type: "change", update, key, at: Date.now() }),
    undo: () => dispatch({ type: "undo" }),
    redo: () => dispatch({ type: "redo" }),
  };
}
