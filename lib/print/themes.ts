import { type Design, LINES_MM } from "./materials";
import type { FontId } from "./fonts";

export type Letters = { fontId: FontId; sizePt: number; lineHeight: number; letterSpacing?: number };
export type Paper = { design: Design; color: string };
/** What makes the pages of one book belong together. */
export type Theme = {
  name: string;
  hint: string;
  paper: Paper | null;
  /** Under pages that are only words, where it differs. */
  letterPaper?: Paper;
  ink: string;
  soft: string;
  title: Letters;
  /** Words of a memory under its photos, and where there are many of them. */
  note: Letters;
  body: Letters;
  date: Letters & { color?: string; as: "numbers" | "day" | "words" | "big" };
  align: "left" | "center";
  /** Clear paper at the outer side and at the top and bottom; the fold gets a little more. */
  side: number;
  top: number;
  gap: number;
  /** How a photo lies on the paper. */
  photo: "plain" | "polaroid" | "framed" | "bleed";
  /** Photos on one page, as long as the book has room. */
  perPage: number;
};

export const THEMES = {
  minimal: {
    name: "미니멀", hint: "흰 종이와 넓은 여백", paper: null, ink: "#27252d", soft: "#77747d",
    title: { fontId: "pretendard-bold", sizePt: 22, lineHeight: 1.35 },
    note: { fontId: "pretendard-regular", sizePt: 9, lineHeight: 1.7 },
    body: { fontId: "pretendard-regular", sizePt: 9.5, lineHeight: 1.9 },
    date: { fontId: "pretendard-regular", sizePt: 7.5, lineHeight: 1.6, letterSpacing: 0.06, as: "numbers" },
    align: "left", side: 20, top: 26, gap: 4, photo: "plain", perPage: 2,
  },
  diary: {
    name: "다이어리", hint: "손글씨와 폴라로이드, 테이프", paper: { design: "paper-grid", color: "#f8f1e2" }, letterPaper: { design: "paper-lines", color: "#f8f1e2" }, ink: "#3a332c", soft: "#8a6f55",
    title: { fontId: "nanum-pen", sizePt: 44, lineHeight: 1.1 },
    note: { fontId: "nanum-pen", sizePt: 17, lineHeight: 1.25 },
    // As far apart as the lines of its letter paper.
    body: { fontId: "gaegu", sizePt: 13, lineHeight: (LINES_MM * 72) / (13 * 25.4) },
    date: { fontId: "gaegu-bold", sizePt: 12, lineHeight: 1.4, as: "day" },
    align: "left", side: 13, top: 14, gap: 7, photo: "polaroid", perPage: 3,
  },
  magazine: {
    name: "매거진", hint: "큰 사진과 굵은 제목", paper: null, ink: "#1d1b22", soft: "#55525c",
    title: { fontId: "do-hyeon", sizePt: 46, lineHeight: 1.08 },
    note: { fontId: "pretendard-bold", sizePt: 12, lineHeight: 1.5 },
    body: { fontId: "pretendard-regular", sizePt: 9.5, lineHeight: 1.75 },
    date: { fontId: "do-hyeon", sizePt: 34, lineHeight: 1.1, as: "big" },
    align: "left", side: 12, top: 14, gap: 3, photo: "bleed", perPage: 2,
  },
  classic: {
    name: "클래식", hint: "차분한 종이색과 명조", paper: { design: "paper-fiber", color: "#f6efe0" }, ink: "#3b342b", soft: "#7d6f5c",
    title: { fontId: "nanum-myeongjo-bold", sizePt: 26, lineHeight: 1.45 },
    note: { fontId: "gowun-batang", sizePt: 10, lineHeight: 1.85 },
    body: { fontId: "gowun-batang", sizePt: 10.5, lineHeight: 2 },
    date: { fontId: "nanum-myeongjo", sizePt: 8.5, lineHeight: 1.6, letterSpacing: 0.04, as: "words" },
    align: "center", side: 19, top: 22, gap: 5, photo: "framed", perPage: 2,
  },
} as const satisfies Record<string, Theme>;
export type ThemeId = keyof typeof THEMES;
export const THEME_IDS = Object.keys(THEMES) as [ThemeId, ...ThemeId[]];
export const themeOf = (id: ThemeId): Theme => THEMES[id];

/** The theme a book was begun with, told by its letters, so that a page added later goes with the others. */
export function themeUsed(fonts: Iterable<FontId>): Theme {
  const counts = THEME_IDS.map((id) => ({ id, count: 0 }));
  for (const font of fonts) for (const entry of counts) {
    const { note, body, date } = THEMES[entry.id];
    if (font === note.fontId || font === body.fontId || font === date.fontId) entry.count++;
  }
  return themeOf(counts.reduce((best, entry) => (entry.count > best.count ? entry : best)).id);
}
