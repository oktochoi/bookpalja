import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as fontkit from "fontkit";
import { describe, expect, it } from "vitest";
import { strokeToPath } from "@/lib/print/stroke-path";
import { type FontId, fontMetrics, layoutText, measureMm } from "@/lib/print/text-layout";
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
    const text = BODY.replace(/\n/g, "");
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
