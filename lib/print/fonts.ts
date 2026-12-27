const GOOGLE = "google-fonts-d50d12f";

/**
 * Fonts a book may use; an id always means this very file, under assets/fonts.
 * All are under the SIL Open Font License: free to print, embed and sell books with.
 */
export const FONT_FILES = {
  "pretendard-regular": "pretendard-1.3.9/Pretendard-Regular.ttf",
  "pretendard-bold": "pretendard-1.3.9/Pretendard-Bold.ttf",
  "gowun-dodum": `${GOOGLE}/gowundodum/GowunDodum-Regular.ttf`,
  "gowun-batang": `${GOOGLE}/gowunbatang/GowunBatang-Regular.ttf`,
  "gowun-batang-bold": `${GOOGLE}/gowunbatang/GowunBatang-Bold.ttf`,
  "nanum-myeongjo": `${GOOGLE}/nanummyeongjo/NanumMyeongjo-Regular.ttf`,
  "nanum-myeongjo-bold": `${GOOGLE}/nanummyeongjo/NanumMyeongjo-Bold.ttf`,
  "nanum-pen": `${GOOGLE}/nanumpenscript/NanumPenScript-Regular.ttf`,
  gaegu: `${GOOGLE}/gaegu/Gaegu-Regular.ttf`,
  "gaegu-bold": `${GOOGLE}/gaegu/Gaegu-Bold.ttf`,
  "east-sea-dokdo": `${GOOGLE}/eastseadokdo/EastSeaDokdo-Regular.ttf`,
  jua: `${GOOGLE}/jua/Jua-Regular.ttf`,
  "do-hyeon": `${GOOGLE}/dohyeon/DoHyeon-Regular.ttf`,
  "song-myung": `${GOOGLE}/songmyung/SongMyung-Regular.ttf`,
} as const;
export type FontId = keyof typeof FONT_FILES;
export const FONT_IDS = Object.keys(FONT_FILES) as [FontId, ...FontId[]];

export type FontFamily = { name: string; kind: "고딕" | "명조" | "손글씨" | "제목"; regular: FontId; bold?: FontId };
export const FAMILIES: FontFamily[] = [
  { name: "Pretendard", kind: "고딕", regular: "pretendard-regular", bold: "pretendard-bold" },
  { name: "고운돋움", kind: "고딕", regular: "gowun-dodum" },
  { name: "고운바탕", kind: "명조", regular: "gowun-batang", bold: "gowun-batang-bold" },
  { name: "나눔명조", kind: "명조", regular: "nanum-myeongjo", bold: "nanum-myeongjo-bold" },
  { name: "나눔손글씨 펜", kind: "손글씨", regular: "nanum-pen" },
  { name: "개구", kind: "손글씨", regular: "gaegu", bold: "gaegu-bold" },
  { name: "동해독도", kind: "손글씨", regular: "east-sea-dokdo" },
  { name: "주아", kind: "제목", regular: "jua" },
  { name: "도현", kind: "제목", regular: "do-hyeon" },
  { name: "송명", kind: "제목", regular: "song-myung" },
];

export const familyOf = (id: FontId) => FAMILIES.find((family) => family.regular === id || family.bold === id)!;
export const isBold = (id: FontId) => familyOf(id).bold === id;
/** The same letters bold, or no longer; null when they come in one weight only. */
export function otherWeight(id: FontId): FontId | null {
  const { regular, bold } = familyOf(id);
  return bold ? (id === bold ? regular : bold) : null;
}
/** Another family, as bold as before when it can be. */
export const inFamily = (family: FontFamily, before: FontId) => (isBold(before) && family.bold) || family.regular;

const HEAVY: FontId[] = ["jua", "do-hyeon"];
/** Draws the characters that a font does not have, so that none is left out in print. */
export const standIn = (id: FontId): FontId => (isBold(id) || HEAVY.includes(id) ? "pretendard-bold" : "pretendard-regular");
