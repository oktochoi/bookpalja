import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import * as fontkit from "fontkit";
import { describe, expect, it } from "vitest";
import { strokeToPath } from "@/lib/print/stroke-path";
import { FAMILIES, FONT_FILES, type FontId, otherWeight, standIn } from "@/lib/print/fonts";
import { fontMetrics, layoutText, measureMm } from "@/lib/print/text-layout";
import { ptToMm } from "@/lib/print/units";
import { BODY } from "./fixtures";

const layout = (text: string, w = 40, extra = {}) =>
  layoutText({ text, w, h: 100, fontId: "pretendard-regular", sizePt: 10, lineHeight: 1.5, align: "left", ...extra });
const lines = (text: string, w?: number) => layout(text, w).lines.map((l) => l.text);

describe("font metrics", () => {
  it.each(Object.keys(fontMetrics) as FontId[])("%s matches its font file", (id) => {
    const data = readFileSync(`assets/fonts/${fontMetrics[id].file}`);
    expect(createHash("sha256").update(data).digest("hex")).toBe(fontMetrics[id].sha256);
    const font = fontkit.create(data) as fontkit.Font;
    const text = [...BODY.replace(/\n/g, "")].filter((c) => font.hasGlyphForCodePoint(c.codePointAt(0)!)).join("");
    expect(text.length).toBeGreaterThan(50);
    const units = [...text].reduce((sum, c) => sum + font.glyphForCodePoint(c.codePointAt(0)!).advanceWidth, 0);
    expect(measureMm(text, id, 10)).toBeCloseTo(ptToMm((units / font.unitsPerEm) * 10), 6);
  });
});

describe("line breaking", () => {
  it("never exceeds the width and loses no characters", () => {
    for (const w of [4, 15, 33, 80]) {
      const result = layout(BODY, w);
      for (const line of result.lines) expect(line.width).toBeLessThanOrEqual(w + 1e-6);
      expect(result.lines.map((l) => l.text).join("").replace(/ /g, "")).toBe(BODY.replace(/[ \n]/g, ""));
    }
  });
  it("breaks Korean between words", () => {
    expect(lines("안녕하세요 반갑습니다", 20)).toEqual(["안녕하세요", "반갑습니다"]);
  });
  it("splits a word longer than the line", () => {
    const result = lines("가".repeat(30), 20);
    expect(result.length).toBeGreaterThan(1);
    expect(result.join("")).toBe("가".repeat(30));
  });
  it("keeps blank lines and handles empty text and CRLF", () => {
    expect(lines("하나\r\n\r\n둘")).toEqual(["하나", "", "둘"]);
    expect(lines("")).toEqual([""]);
  });
  it("composes decomposed Hangul", () => {
    expect(lines("한글".normalize("NFD"))).toEqual(["한글"]);
  });
  it("reports emoji once, as whole graphemes", () => {
    expect(layout("좋아 👨‍👩‍👧 👨‍👩‍👧 😀").missing).toEqual(["👨‍👩‍👧", "😀"]);
  });
  it("aligns and flags overflow", () => {
    const right = layout("끝", 40, { align: "right" }).lines[0];
    expect(right.x + right.width).toBeCloseTo(40);
    expect(layout("가\n나\n다", 40, { h: 10 }).overflows).toBe(true);
    expect(layout("가", 40, { h: 10 }).overflows).toBe(false);
  });
});

describe("stroke path", () => {
  const stroke = (pressure: number, count = 20) => ({
    widthMm: 2, pressureSource: "pen" as const,
    points: Array.from({ length: count }, (_, i): [number, number, number] => [i, 5, pressure]),
  });
  const height = (path: string) => {
    const ys = [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[2]));
    return Math.max(...ys) - Math.min(...ys);
  };
  it("gets wider with pressure", () => {
    expect(height(strokeToPath(stroke(0.9)))).toBeGreaterThan(height(strokeToPath(stroke(0.1))) * 1.5);
  });
  it("draws a dot for a single tap", () => {
    const path = strokeToPath(stroke(0.5, 1));
    expect(path).toMatch(/^M .* Z$/);
    expect(path).not.toContain("NaN");
  });
});

describe("fonts to choose from", () => {
  const ids = Object.keys(FONT_FILES) as FontId[];
  it.each(ids)("%s may be embedded, has its licence next to it and draws everyday Korean", (id) => {
    const file = `assets/fonts/${FONT_FILES[id]}`;
    const font = fontkit.create(readFileSync(file)) as fontkit.Font;
    expect(font["OS/2"].fsType).toMatchObject({ noEmbedding: false, viewOnly: false, noSubsetting: false, bitmapOnly: false });
    const folder = file.slice(0, file.lastIndexOf("/"));
    const licence = readdirSync(folder).find((name) => /^(OFL|LICENSE)\.txt$/.test(name))!;
    expect(readFileSync(`${folder}/${licence}`, "utf8")).toContain("SIL Open Font License, Version 1.1");
    expect(layout("그때 우리 뭐 했더라? “값진 하루” · 2026… ♥ — 뷁 A-z", 200, { fontId: id }).missing).toEqual([]);
  });
  it.each(ids.filter((id) => !id.startsWith("pretendard")))("%s has the same letters on screen as in the PDF", (id) => {
    const [print, web] = [FONT_FILES[id], FONT_FILES[id].replace(/ttf$/, "woff2")].map((file) => fontkit.create(readFileSync(`assets/fonts/${file}`)) as fontkit.Font);
    expect(web.characterSet).toEqual(print.characterSet);
    expect([web.unitsPerEm, web.ascent, web.descent]).toEqual([print.unitsPerEm, print.ascent, print.descent]);
    for (const char of "가힣값A9,") {
      const [a, b] = [print, web].map((font) => font.glyphForCodePoint(char.codePointAt(0)!));
      expect(b.advanceWidth).toBe(a.advanceWidth);
      expect(b.path.toSVG()).toBe(a.path.toSVG());
    }
  });
  it("is loaded on screen under its id, from the file it means", () => {
    const code = readFileSync("features/editor/fonts.ts", "utf8");
    for (const id of ids) {
      const name = FONT_FILES[id].replace(/\.ttf$/, "").replaceAll(".", "\\.");
      expect(code).toMatch(new RegExp(`${name}\\.(ttf|woff2)",\\s*variable: "--font-${id}"`));
    }
  });
  it("puts every font in one family", () => {
    expect(FAMILIES.flatMap(({ regular, bold }) => (bold ? [regular, bold] : [regular])).sort()).toEqual([...ids].sort());
    expect([otherWeight("gaegu"), otherWeight("gaegu-bold"), otherWeight("jua")]).toEqual(["gaegu-bold", "gaegu", null]);
  });
  it("draws what a font lacks with its stand-in, without a gap or an overlap", () => {
    const [line] = layout("봄·여름", 100, { fontId: "jua", letterSpacing: 0.1 }).lines;
    expect(line.parts.map(({ text, fontId }) => [text, fontId])).toEqual([["봄", "jua"], ["·", standIn("jua")], ["여름", "jua"]]);
    const spacing = ptToMm(1);
    expect(line.parts[1].x).toBeCloseTo(measureMm("봄", "jua", 10) + spacing, 6);
    expect(line.parts[2].x + measureMm("여름", "jua", 10, 0.1)).toBeCloseTo(line.width, 6);
    expect(layout("봄 여름", 100).lines[0].parts).toEqual([{ text: "봄 여름", fontId: "pretendard-regular", x: 0 }]);
  });
});
