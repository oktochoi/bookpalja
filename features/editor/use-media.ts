import { useSyncExternalStore } from "react";

export const WIDE = "(min-width: 768px)";

/** Whether a media query matches; assumed so until the browser can tell. */
export function useMedia(media: string) {
  return useSyncExternalStore(
    (notify) => {
      const query = matchMedia(media);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => matchMedia(media).matches,
    () => true,
  );
}

/** The height an on-screen keyboard leaves, while asked for; null where that is unknown. */
export function useHeightLeft(asked: boolean) {
  return useSyncExternalStore(
    (notify) => {
      const view = asked ? window.visualViewport : null;
      view?.addEventListener("resize", notify);
      return () => view?.removeEventListener("resize", notify);
    },
    () => (asked && window.visualViewport ? Math.round(window.visualViewport.height) : null),
    () => null,
  );
}
