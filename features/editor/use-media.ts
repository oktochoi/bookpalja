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
