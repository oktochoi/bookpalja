import metricsJson from "./font-metrics.generated.json";
import { type FontId, standIn } from "./fonts";
import type { TextElement } from "./page-schema";
import { ptToMm } from "./units";

type FontMetrics = {
  file: string;
  sha256: string;
  unitsPerEm: number;
  ascent: number;
  descent: number;
  /** See generate-font-metrics.mjs. */
  runs: number[];
};
export const fontMetrics: Record<FontId, FontMetrics> = metricsJson;

type Run = [first: number, last: number, advance: number];
const unpacked = new Map<FontId, Run[]>();
function runsOf(fontId: FontId): Run[] {
  const known = unpacked.get(fontId);
  if (known) return known;
  const { runs } = fontMetrics[fontId];
  const all: Run[] = [];
  let next = 0;
  for (let i = 0; i < runs.length; i += 3) {
    const first = next + runs[i];
    const last = first + runs[i + 1];
    all.push([first, last, runs[i + 2]]);
    next = last + 1;
  }
  unpacked.set(fontId, all);
  return all;
}

/** Advance in font units, or undefined when the font has no such glyph. */
export function glyphAdvance(fontId: FontId, codePoint: number) {
  const runs = runsOf(fontId);
  let low = 0;
  let high = runs.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const [first, last, advance] = runs[mid];
    if (codePoint < first) high = mid - 1;
    else if (codePoint > last) low = mid + 1;
    else return advance;
  }
  return undefined;
}

const segmenter = new Intl.Segmenter("ko", { granularity: "grapheme" });
const graphemes = (text: string) => Array.from(segmenter.segment(text), (s) => s.segment);

/** The font that draws a character, and its advance in em; the stand-in for what `fontId` lacks. */
function drawnWith(fontId: FontId, char: string): { font: FontId; em: number; found: boolean } {
  const code = char.codePointAt(0)!;
  for (const font of [fontId, standIn(fontId)]) {
    const advance = glyphAdvance(font, code);
    if (advance !== undefined) return { font, em: advance / fontMetrics[font].unitsPerEm, found: true };
  }
  return { font: fontId, em: 0, found: false };
}

/** Plain sum of advances: both renderers must disable kerning and ligatures. */
export function measureMm(text: string, fontId: FontId, sizePt: number, letterSpacing = 0): number {
  let em = 0;
  let letters = 0;
  for (const char of text) {
    em += drawnWith(fontId, char).em;
    letters++;
  }
  return ptToMm((em + Math.max(0, letters - 1) * letterSpacing) * sizePt);
}

/** Neighbouring characters of one font. `x` is mm from the left edge of the line. */
export type TextPart = { text: string; fontId: FontId; x: number };
function partsOf(text: string, fontId: FontId, sizePt: number, letterSpacing: number): TextPart[] {
  const parts: TextPart[] = [];
  let em = 0;
  for (const char of text) {
    const drawn = drawnWith(fontId, char);
    const last = parts.at(-1);
    if (last?.fontId === drawn.font) last.text += char;
    else parts.push({ text: char, fontId: drawn.font, x: ptToMm(em * sizePt) });
    em += drawn.em + letterSpacing;
  }
  return parts;
}

export type TextLine = {
  text: string;
  /** What to draw: the whole line, or pieces where the font lacks characters. */
  parts: TextPart[];
  /** Left edge and alphabetic baseline, mm relative to the frame. */
  x: number;
  baseline: number;
  width: number;
};
export type TextLayout = {
  lines: TextLine[];
  heightMm: number;
  overflows: boolean;
  /** Graphemes neither the font nor its stand-in can draw (emoji, rare scripts), without repeats. */
  missing: string[];
};

const EPSILON = 1e-6;

/** Breaks at spaces; a word wider than the line is split between graphemes. */
function wrapParagraph(paragraph: string, fits: (text: string) => boolean): string[] {
  const lines: string[] = [];
  let line = "";
  for (const token of paragraph.match(/ +|[^ ]+/g) ?? []) {
    if (fits(line + token)) {
      line += token;
      continue;
    }
    // Spaces at a wrap point are dropped, as on screen.
    if (token[0] === " ") {
      lines.push(line);
      line = "";
      continue;
    }
    if (line.trim()) {
      lines.push(line.trimEnd());
      line = "";
    }
    for (const grapheme of graphemes(token)) {
      if (line && !fits(line + grapheme)) {
        lines.push(line);
        line = "";
      }
      line += grapheme;
    }
  }
  if (line || lines.length === 0) lines.push(line.trimEnd());
  return lines;
}

export function layoutText(
  element: Pick<
    TextElement,
    "text" | "fontId" | "sizePt" | "lineHeight" | "align" | "w" | "h" | "letterSpacing"
  >,
): TextLayout {
  const { fontId, sizePt, align, w, h, letterSpacing = 0 } = element;
  const metrics = fontMetrics[fontId];
  // NFC joins Korean jamo typed or pasted from macOS file names.
  const text = element.text.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, "    ");

  const missing = new Set<string>();
  for (const grapheme of graphemes(text)) {
    if (grapheme === "\n") continue;
    for (const char of grapheme) {
      if (!drawnWith(fontId, char).found) missing.add(grapheme);
    }
  }

  const fits = (value: string) => measureMm(value, fontId, sizePt, letterSpacing) <= w + EPSILON;
  const lineHeightMm = ptToMm(sizePt * element.lineHeight);
  const unitMm = ptToMm(sizePt) / metrics.unitsPerEm;
  // Same half-leading model as CSS: glyph box centred in the line box.
  const firstBaseline =
    (lineHeightMm - (metrics.ascent - metrics.descent) * unitMm) / 2 +
    metrics.ascent * unitMm;

  const lines = text
    .split("\n")
    .flatMap((paragraph) => wrapParagraph(paragraph, fits))
    .map((value, index) => {
      const width = measureMm(value, fontId, sizePt, letterSpacing);
      const slack = w - width;
      return {
        text: value,
        parts: partsOf(value, fontId, sizePt, letterSpacing),
        x: align === "left" ? 0 : align === "center" ? slack / 2 : slack,
        baseline: firstBaseline + index * lineHeightMm,
        width,
      };
    });
  const heightMm = lines.length * lineHeightMm;
  return { lines, heightMm, overflows: heightMm > h + EPSILON, missing: [...missing] };
}
