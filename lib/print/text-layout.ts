import metricsJson from "./font-metrics.generated.json";
import type { TextElement } from "./page-schema";
import { ptToMm } from "./units";

export type FontId = TextElement["fontId"];
type FontMetrics = {
  file: string;
  sha256: string;
  unitsPerEm: number;
  ascent: number;
  descent: number;
  runs: number[][];
};
export const fontMetrics: Record<FontId, FontMetrics> = metricsJson;

/** Advance in font units, or undefined when the font has no such glyph. */
export function glyphAdvance(fontId: FontId, codePoint: number) {
  const { runs } = fontMetrics[fontId];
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

/** Plain sum of advances: both renderers must disable kerning and ligatures. */
export function measureMm(text: string, fontId: FontId, sizePt: number, letterSpacing = 0): number {
  let units = 0;
  let letters = 0;
  for (const char of text) {
    units += glyphAdvance(fontId, char.codePointAt(0)!) ?? 0;
    letters++;
  }
  return ptToMm((units / fontMetrics[fontId].unitsPerEm + Math.max(0, letters - 1) * letterSpacing) * sizePt);
}

export type TextLine = {
  text: string;
  /** Left edge and alphabetic baseline, mm relative to the frame. */
  x: number;
  baseline: number;
  width: number;
};
export type TextLayout = {
  lines: TextLine[];
  heightMm: number;
  overflows: boolean;
  /** Graphemes the font cannot draw (emoji, rare scripts), without repeats. */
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
      if (glyphAdvance(fontId, char.codePointAt(0)!) === undefined) missing.add(grapheme);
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
        x: align === "left" ? 0 : align === "center" ? slack / 2 : slack,
        baseline: firstBaseline + index * lineHeightMm,
        width,
      };
    });
  const heightMm = lines.length * lineHeightMm;
  return { lines, heightMm, overflows: heightMm > h + EPSILON, missing: [...missing] };
}
