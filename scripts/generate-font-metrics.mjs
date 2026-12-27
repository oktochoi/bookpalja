// Extracts glyph advance widths so the browser and the PDF renderer can share
// one line-breaking implementation. Run again whenever a font file changes.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import * as fontkit from "fontkit";

// Paths are relative to assets/fonts.
const FONTS = {
  "pretendard-regular": "pretendard-1.3.9/Pretendard-Regular.ttf",
  "pretendard-bold": "pretendard-1.3.9/Pretendard-Bold.ttf",
};

const output = {};
for (const [id, file] of Object.entries(FONTS)) {
  const data = readFileSync(`assets/fonts/${file}`);
  const font = fontkit.create(data);
  // Runs of [firstCodePoint, lastCodePoint, advance], sorted.
  const runs = [];
  for (const code of [...font.characterSet].sort((a, b) => a - b)) {
    const advance = font.glyphForCodePoint(code).advanceWidth;
    const last = runs.at(-1);
    if (last && last[1] === code - 1 && last[2] === advance) last[1] = code;
    else runs.push([code, code, advance]);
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
