import { useSyncExternalStore } from "react";

const CHANGED = "bookpalja:kept";
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // blocked by the browser: choices last until the page is left
  }
};
const missed = new Map<string, string>();

/** A choice about how the editor looks, remembered in this browser. `undefined` until it is known. */
export function useKept(key: string): [string | null | undefined, (value: string) => void] {
  const name = `bookpalja:${key}`;
  const value = useSyncExternalStore(
    (notify) => {
      window.addEventListener(CHANGED, notify);
      window.addEventListener("storage", notify);
      return () => {
        window.removeEventListener(CHANGED, notify);
        window.removeEventListener("storage", notify);
      };
    },
    () => read(name) ?? missed.get(name) ?? null,
    () => undefined,
  );
  return [value, (next) => {
    try {
      localStorage.setItem(name, next);
    } catch {
      missed.set(name, next);
    }
    window.dispatchEvent(new Event(CHANGED));
  }];
}

export const GUIDES = [["fold", "접는 선"], ["safe", "안전 여백"], ["binding", "제본 영역"], ["trim", "재단선"]] as const;
export type Guide = (typeof GUIDES)[number][0];
/** Lines laid over the paper on the screen; never part of the book. */
export function useGuides() {
  const [kept, keep] = useKept("guides");
  const shown = (kept ?? "fold").split(",") as Guide[];
  return { shown, toggle: (guide: Guide) => keep((shown.includes(guide) ? shown.filter((one) => one !== guide) : [...shown, guide]).join(",")) };
}
