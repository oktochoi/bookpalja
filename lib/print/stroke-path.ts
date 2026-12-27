import { getStroke } from "perfect-freehand";
import type { StrokeElement } from "./page-schema";

// perfect-freehand has a few pixel-sized constants, so run it on px-like
// numbers and scale the outline back to millimetres.
const SCALE = 20;

/** Closed SVG path (mm, relative to the frame) used by screen and PDF alike. */
export function strokeToPath(
  stroke: Pick<StrokeElement, "points" | "widthMm" | "pressureSource">,
): string {
  const outline = getStroke(
    stroke.points.map(([x, y, pressure]) => [x * SCALE, y * SCALE, pressure]),
    {
      size: stroke.widthMm * SCALE,
      thinning: 0.5,
      smoothing: 0.5,
      streamline: 0.3,
      simulatePressure: stroke.pressureSource === "simulated",
      last: true,
    },
  );
  if (outline.length < 3) return "";
  const n = (value: number) => Number((value / SCALE).toFixed(4));
  const point = (i: number) => outline[i % outline.length];
  const middle = (i: number) => {
    const [ax, ay] = point(i);
    const [bx, by] = point(i + 1);
    return `${n((ax + bx) / 2)} ${n((ay + by) / 2)}`;
  };
  let path = `M ${middle(0)}`;
  for (let i = 1; i <= outline.length; i++) {
    const [x, y] = point(i);
    path += ` Q ${n(x)} ${n(y)} ${middle(i)}`;
  }
  return `${path} Z`;
}
