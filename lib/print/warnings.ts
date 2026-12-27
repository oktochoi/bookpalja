import { effectivePpi, stretchRatio } from "./image-fit";
import type { ImageElement, TextElement } from "./page-schema";
import { type TextLayout, layoutText } from "./text-layout";
import { TARGET_PPI } from "./units";

export type PageWarning = {
  elementId: string;
  code: "short-bleed" | "no-print-consent" | "text-on-fold" | "low-resolution" | "image-stretched" | "text-overflow" | "missing-glyph";
  detail: string;
};

export function imageWarnings(
  element: ImageElement,
  size: { width: number; height: number },
): PageWarning[] {
  const warnings: PageWarning[] = [];
  const ppi = effectivePpi(size, element.crop, element);
  if (ppi < TARGET_PPI - 0.5) {
    warnings.push({ elementId: element.id, code: "low-resolution", detail: `${Math.round(ppi)}ppi` });
  }
  const stretch = stretchRatio(size, element.crop, element);
  if (Math.abs(stretch - 1) > 0.01) {
    warnings.push({ elementId: element.id, code: "image-stretched", detail: stretch.toFixed(3) });
  }
  return warnings;
}

export function textWarnings(
  element: TextElement,
  layout: TextLayout = layoutText(element),
): PageWarning[] {
  const warnings: PageWarning[] = [];
  if (layout.missing.length) {
    warnings.push({ elementId: element.id, code: "missing-glyph", detail: layout.missing.join(" ") });
  }
  if (layout.overflows) {
    warnings.push({ elementId: element.id, code: "text-overflow", detail: `${layout.heightMm.toFixed(1)}mm` });
  }
  return warnings;
}
