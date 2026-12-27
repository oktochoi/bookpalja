// Extracts glyph advance widths so the browser and the PDF renderer can share
// one line-breaking implementation, and draws the name of each family for the
// list of fonts, which would otherwise download them all. Run again whenever a
// font is added.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import * as fontkit from "fontkit";
import { FAMILIES, FONT_FILES } from "../lib/print/fonts.ts";

const fonts = {};
const output = {};
for (const [id, file] of Object.entries(FONT_FILES)) {
  const data = readFileSync(`assets/fonts/${file}`);
  const font = (fonts[id] = fontkit.create(data));
  // Characters in a row with the same advance, as [skipped, more, advance] one
  // after another: how many are missing before them, how many follow the first.
  const runs = [];
  let next = 0;
  for (const code of [...font.characterSet].sort((a, b) => a - b)) {
    const advance = font.glyphForCodePoint(code).advanceWidth;
    if (runs.length && code === next && runs.at(-1) === advance) runs[runs.length - 2]++;
    else runs.push(code - next, 0, advance);
    next = code + 1;
  }
  output[id] = {
    file,
    sha256: createHash("sha256").update(data).digest("hex"),
    unitsPerEm: font.unitsPerEm,
    ascent: font.ascent,
    descent: font.descent,
    runs,
  };
}
writeFileSync("lib/print/font-metrics.generated.json", JSON.stringify(output) + "\n");

/** Outlines at 100 units per em, the baseline at 0. */
const names = {};
for (const { name, regular } of FAMILIES) {
  const font = fonts[regular];
  const scale = 100 / font.unitsPerEm;
  let x = 0;
  let d = "";
  for (const char of name) {
    const glyph = font.glyphForCodePoint(char.codePointAt(0));
    d += glyph.path.scale(scale, -scale).translate(x, 0).toSVG().replace(/-?\d+\.\d+/g, (v) => String(Math.round(v * 10) / 10));
    x += glyph.advanceWidth * scale;
  }
  names[regular] = { width: Math.ceil(x), d };
}
writeFileSync("features/editor/font-names.generated.json", JSON.stringify(names) + "\n");
