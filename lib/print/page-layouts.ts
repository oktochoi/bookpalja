import { type Frame, roundMm } from "./frame";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from "./page-schema";

/** Ready-made arrangements for one A5 page. They only place things; everything stays movable. */
export const PAGE_LAYOUTS = {
  one: { name: "사진 한 장", hint: "한 장을 크게", photos: 1 },
  four: { name: "네 컷", hint: "네 장까지 가지런히", photos: 4 },
  letter: { name: "편지", hint: "긴 글을 위한 쪽", photos: 0 },
} as const;
export type PageLayout = keyof typeof PAGE_LAYOUTS;

const AREA = { x: 14, y: 20, w: PAGE_WIDTH_MM - 28, h: 148 };
const GAP = 4;

/** Frames for the chosen photos, from the page's own top-left corner. */
export function photoFrames(layout: PageLayout, photos: { width: number; height: number }[]): Frame[] {
  const shown = photos.slice(0, PAGE_LAYOUTS[layout].photos);
  if (layout === "one") {
    // The whole photo, uncropped, as large as fits, in the middle of the page.
    return shown.map(({ width, height }) => {
      const scale = Math.min(AREA.w / width, AREA.h / height);
      const [w, h] = [roundMm(width * scale), roundMm(height * scale)];
      return { x: roundMm(AREA.x + (AREA.w - w) / 2), y: roundMm((PAGE_HEIGHT_MM - h) / 2), w, h, rotation: 0 };
    });
  }
  const [w, h] = [(AREA.w - GAP) / 2, (AREA.h - GAP) / 2];
  return shown.map((_, i) => ({ x: AREA.x + (i % 2) * (w + GAP), y: AREA.y + Math.floor(i / 2) * (h + GAP), w, h, rotation: 0 }));
}
