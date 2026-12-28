import { BLEED_MM } from "./paper";

/**
 * Everything decorative, drawn by ourselves as paths. A book only stores which
 * design it is, its colour and its size; screen and PDF both draw what `paint` says.
 */
export const DESIGNS = {
  rect: "네모", rounded: "둥근 네모", ellipse: "동그라미", triangle: "세모", heart: "하트", star: "별", bubble: "말풍선",
  line: "선", dash: "점선", dots: "동글 점선", wave: "물결선", arrow: "화살표",
  "tape-plain": "마스킹테이프", "tape-stripe": "줄무늬 테이프", "tape-dot": "물방울 테이프", "tape-check": "체크 테이프",
  sparkle: "반짝임", flower: "꽃", clover: "네잎클로버", leaf: "잎", sun: "해", moon: "달", cloud: "구름", snow: "눈송이",
  smile: "웃는 얼굴", bow: "리본", balloon: "풍선", cake: "케이크", camera: "카메라",
  "stamp-round": "동그란 도장", "stamp-box": "네모난 도장",
  "paper-plain": "색지", "paper-fiber": "한지", "paper-grid": "모눈", "paper-lines": "줄", "paper-dots": "점",
} as const;
export type Design = keyof typeof DESIGNS;
export const DESIGN_IDS = Object.keys(DESIGNS) as [Design, ...Design[]];

export const SHAPES: Design[] = ["rect", "rounded", "ellipse", "triangle", "heart", "star", "bubble"];
export const LINES: Design[] = ["line", "dash", "dots", "wave", "arrow"];
export const TAPES: Design[] = ["tape-plain", "tape-stripe", "tape-dot", "tape-check"];
export const STICKERS: Design[] = ["sparkle", "flower", "clover", "leaf", "sun", "moon", "cloud", "snow", "smile", "bow", "balloon", "cake", "camera"];
export const PAPERS: Design[] = ["paper-plain", "paper-fiber", "paper-grid", "paper-lines", "paper-dots"];
/** Those whose line has a width to choose; a shape without a line is filled. */
export const hasLine = (design: Design) => SHAPES.includes(design) || LINES.includes(design) || design.startsWith("stamp-");

/** One path in millimetres, filled or drawn as a round-ended line. */
export type Paint = { d: string; fill?: string; line?: { color: string; mm: number }; opacity?: number };
type Look = { design: Design; w: number; h: number; color: string; lineMm: number };

/** Between the lines of lined paper, and where the first one lies on the cut page. */
export const LINES_MM = 8;
export const FIRST_LINE_MM = 16;
const INK = "#22241f";
const n = (value: number) => Number(value.toFixed(3));
const at = (x: number, y: number) => `${n(x)} ${n(y)}`;
const ROUND = 0.5523; // of a quarter circle in one curve

/** All shapes go around the same way, so that parts of one path add up instead of cutting holes. */
function oval(cx: number, cy: number, rx: number, ry = rx) {
  const [kx, ky] = [rx * ROUND, ry * ROUND];
  return `M${at(cx + rx, cy)}C${at(cx + rx, cy + ky)} ${at(cx + kx, cy + ry)} ${at(cx, cy + ry)}C${at(cx - kx, cy + ry)} ${at(cx - rx, cy + ky)} ${at(cx - rx, cy)}C${at(cx - rx, cy - ky)} ${at(cx - kx, cy - ry)} ${at(cx, cy - ry)}C${at(cx + kx, cy - ry)} ${at(cx + rx, cy - ky)} ${at(cx + rx, cy)}Z`;
}
export function roundBox(x: number, y: number, w: number, h: number, radius = 0) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const [right, bottom, k] = [x + w, y + h, r * (1 - ROUND)];
  if (!r) return `M${at(x, y)}L${at(right, y)}L${at(right, bottom)}L${at(x, bottom)}Z`;
  return `M${at(x + r, y)}L${at(right - r, y)}C${at(right - k, y)} ${at(right, y + k)} ${at(right, y + r)}L${at(right, bottom - r)}C${at(right, bottom - k)} ${at(right - k, bottom)} ${at(right - r, bottom)}L${at(x + r, bottom)}C${at(x + k, bottom)} ${at(x, bottom - k)} ${at(x, bottom - r)}L${at(x, y + r)}C${at(x, y + k)} ${at(x + k, y)} ${at(x + r, y)}Z`;
}
const polygon = (points: [number, number][]) => `M${points.map(([x, y]) => at(x, y)).join("L")}Z`;
/** Moves every point of a path. */
const each = (d: string, move: (x: number, y: number) => [number, number]) =>
  d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => at(...move(Number(x), Number(y))));
const turned = (d: string, degrees: number, cx = 50, cy = 50) => {
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return each(d, (x, y) => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos]);
};
const around = (count: number, d: string) => Array.from({ length: count }, (_, i) => turned(d, (360 / count) * i)).join("");

const HEART = "M50 92C20 66 4 50 4 32C4 16 16 7 28 7C38 7 46 13 50 22C54 13 62 7 72 7C84 7 96 16 96 32C96 50 80 66 50 92Z";
const STAR = polygon(Array.from({ length: 10 }, (_, i): [number, number] => {
  const [angle, reach] = [(i * Math.PI) / 5, i % 2 ? 21 : 50];
  return [50 + reach * Math.sin(angle), 53 - reach * Math.cos(angle)];
}));
const BUBBLE = "M18 4L82 4C92 4 98 11 98 20L98 58C98 68 92 74 82 74L48 74L28 96L30 74L18 74C8 74 2 68 2 58L2 20C2 11 8 4 18 4Z";

/** Drawn on a square of 100, then fitted. */
const DRAWN: Partial<Record<Design, (color: string) => Paint[]>> = {
  sparkle: (fill) => [{ d: "M50 2C54 34 66 46 98 50C66 54 54 66 50 98C46 66 34 54 2 50C34 46 46 34 50 2Z", fill }],
  flower: (fill) => [{ d: around(5, oval(50, 25, 19, 23)), fill }, { d: oval(50, 50, 14), fill: "#f4c95d" }],
  clover: (fill) => [
    { d: "M52 52C58 70 64 84 76 96", line: { color: fill, mm: 4 } },
    { d: around(4, each(HEART, (x, y) => [50 + (x - 50) * 0.44, 49 + (y - 92) * 0.5])), fill },
  ],
  leaf: (fill) => [{ d: "M50 97C10 70 14 30 50 3C86 30 90 70 50 97Z", fill }, { d: "M50 92L50 24M50 72L32 56M50 72L68 56M50 52L36 40M50 52L64 40", line: { color: "#ffffff", mm: 2.5 }, opacity: 0.7 }],
  sun: (fill) => [{ d: oval(50, 50, 24), fill }, { d: around(8, "M50 15L50 5"), line: { color: fill, mm: 6 } }],
  moon: (fill) => [{ d: "M62 5C28 6 8 32 12 60C16 88 48 104 80 86C54 84 38 66 38 44C38 28 46 14 62 5Z", fill }],
  cloud: (fill) => [{ d: `${oval(26, 60, 22)}${oval(50, 44, 27)}${oval(76, 60, 21)}${roundBox(26, 56, 50, 26)}`, fill }],
  snow: (color) => [{ d: around(6, "M50 50L50 5M50 20L39 10M50 20L61 10M50 34L42 27M50 34L58 27"), line: { color, mm: 4.5 } }],
  smile: (fill) => [{ d: oval(50, 50, 47), fill }, { d: `${oval(35, 41, 5, 7)}${oval(65, 41, 5, 7)}`, fill: INK }, { d: "M29 60C36 76 64 76 71 60", line: { color: INK, mm: 5 } }],
  bow: (fill) => [
    { d: "M44 54L26 92L38 88L46 96L54 58ZM56 54L74 92L62 88L54 96L46 58Z", fill, opacity: 0.8 },
    { d: "M50 46C36 18 6 12 5 28C4 44 4 52 8 64C14 74 38 66 50 50ZM50 46C64 18 94 12 95 28C96 44 96 52 92 64C86 74 62 66 50 50Z", fill },
    { d: roundBox(41, 35, 18, 24, 7), fill }, { d: roundBox(41, 35, 18, 24, 7), line: { color: "#ffffff", mm: 2 }, opacity: 0.7 },
  ],
  balloon: (fill) => [
    { d: "M50 72C42 80 58 88 50 98", line: { color: INK, mm: 1.8 } }, { d: `${oval(50, 36, 29, 33)}${polygon([[50, 66], [56, 75], [44, 75]])}`, fill },
    { d: "M34 30C35 22 39 17 45 15", line: { color: "#ffffff", mm: 4 }, opacity: 0.7 },
  ],
  cake: (fill) => [
    { d: roundBox(12, 50, 76, 42, 6), fill }, { d: "M12 56C12 46 20 44 26 44L74 44C80 44 88 46 88 56C88 68 76 68 74 59C72 70 60 70 58 60C56 72 44 72 42 60C40 70 28 70 26 59C24 68 12 68 12 56Z", fill: "#fffaf0" },
    { d: "M50 42L50 24", line: { color: "#3248be", mm: 5 } }, { d: "M50 3C57 11 57 18 50 19C43 18 43 11 50 3Z", fill: "#f0a92e" },
  ],
  camera: (fill) => [
    { d: `${roundBox(4, 26, 92, 60, 10)}${polygon([[34, 14], [66, 14], [72, 30], [28, 30]])}`, fill },
    { d: oval(50, 56, 21), fill: "#ffffff" }, { d: oval(50, 56, 14), fill: INK }, { d: oval(45, 51, 4), fill: "#ffffff" }, { d: oval(82, 38, 4), fill: "#ffffff" },
  ],
};
const fitted = ({ w, h }: Look, paints: Paint[]): Paint[] => paints.map((part) => ({
  ...part, d: each(part.d, (x, y) => [(x * w) / 100, (y * h) / 100]), ...(part.line && { line: { ...part.line, mm: n((part.line.mm * Math.min(w, h)) / 100) } }),
}));

function outline({ design, w, h, lineMm }: Look): string {
  const inset = Math.min(lineMm, w, h) / 2;
  const [iw, ih] = [w - inset * 2, h - inset * 2];
  if (design === "rect") return roundBox(inset, inset, iw, ih);
  if (design === "rounded") return roundBox(inset, inset, iw, ih, Math.min(w, h) * 0.18);
  if (design === "ellipse") return oval(w / 2, h / 2, iw / 2, ih / 2);
  const drawn = design === "heart" ? HEART : design === "star" ? STAR : design === "bubble" ? BUBBLE : "M50 3L98 96L2 96Z";
  return each(drawn, (x, y) => [inset + (x * iw) / 100, inset + (y * ih) / 100]);
}

function rule({ design, w, h, color, lineMm }: Look): Paint[] {
  const mm = Math.min(lineMm, w, h);
  const [y, end] = [h / 2, w - mm / 2];
  const line = { color, mm };
  if (design === "dash" || design === "dots") {
    const [piece, gap] = design === "dash" ? [Math.min(mm * 3 + 1, w - mm), mm * 2 + 1.5] : [0, mm * 2 + 0.8];
    const count = Math.max(1, Math.floor((w - mm - piece) / (piece + gap)) + 1);
    if (design === "dots") return [{ d: Array.from({ length: count }, (_, i) => oval(mm / 2 + i * gap, y, mm / 2)).join(""), fill: color }];
    return [{ d: Array.from({ length: count }, (_, i) => `M${at(mm / 2 + i * (piece + gap), y)}L${at(mm / 2 + i * (piece + gap) + piece, y)}`).join(""), line }];
  }
  if (design === "wave") {
    const count = Math.max(1, Math.round((w - mm) / 8)) * 2;
    const [step, high] = [(w - mm) / count, Math.max(0, h / 2 - mm / 2) * 2];
    let d = `M${at(mm / 2, y)}`;
    for (let i = 0; i < count; i++) d += `Q${at(mm / 2 + step * (i + 0.5), y + (i % 2 ? high : -high))} ${at(mm / 2 + step * (i + 1), y)}`;
    return [{ d, line }];
  }
  const head = Math.min(h / 2 - mm / 2, w / 2);
  return [{ d: `M${at(mm / 2, y)}L${at(end, y)}${design === "arrow" && head > 0 ? `M${at(end - head, y - head)}L${at(end, y)}L${at(end - head, y + head)}` : ""}`, line }];
}

function tape({ design, w, h, color }: Look): Paint[] {
  const TOOTH = Math.min(1.2, w / 6);
  const teeth = Math.max(2, Math.round(h / 2));
  const edge = (right: boolean): [number, number][] => Array.from({ length: teeth * 2 + 1 }, (_, i) => [right ? (i % 2 ? w - TOOTH : w) : i % 2 ? TOOTH : 0, (h * i) / (teeth * 2)]);
  const paints: Paint[] = [{ d: polygon([...edge(true), ...edge(false).reverse()]), fill: color, opacity: 0.82 }];
  const pattern: string[] = [];
  const [from, to] = [TOOTH, w - TOOTH];
  const unit = Math.max(1, h / 24); // a very wide tape has a larger pattern, not thousands of dots
  if (design === "tape-stripe") for (let x = from + h / 2; x + 2 * unit <= to; x += 5 * unit) pattern.push(polygon([[x, 0], [x + 2 * unit, 0], [x + 2 * unit - h / 2, h], [x - h / 2, h]]));
  if (design === "tape-dot") {
    const rows = Math.max(1, Math.round(h / 4 / unit));
    for (let row = 0; row < rows; row++) for (let x = from + (row % 2 ? 3.5 : 1.5) * unit; x + 0.8 * unit <= to; x += 4 * unit) pattern.push(oval(x, ((row + 0.5) * h) / rows, 0.8 * unit));
  }
  if (design === "tape-check") {
    for (let x = from + 0.5; x + 1.6 * unit <= to; x += 4 * unit) pattern.push(roundBox(x, 0, 1.6 * unit, h));
    const rows = Math.max(1, Math.round(h / 4 / unit));
    paints.push({ d: Array.from({ length: rows }, (_, i) => roundBox(from, ((i + 0.5) * h) / rows - 0.8 * unit, to - from, 1.6 * unit)).join(""), fill: "#ffffff", opacity: 0.35 });
  }
  if (pattern.length) paints.push({ d: pattern.join(""), fill: "#ffffff", opacity: 0.45 });
  return paints;
}

const papers = new Map<string, string>();
/** The marks on a paper, the same each time. Rulings start at the cut edge. */
function marks(design: Design, w: number, h: number): string {
  const key = `${design} ${w} ${h}`;
  const known = papers.get(key);
  if (known !== undefined) return known;
  let d = "";
  if (design === "paper-grid") for (let x = BLEED_MM; x < w; x += 5) d += `M${at(x, 0)}L${at(x, h)}`;
  if (design === "paper-grid" || design === "paper-lines") for (let y = BLEED_MM + (design === "paper-lines" ? FIRST_LINE_MM : 0); y < h; y += design === "paper-grid" ? 5 : LINES_MM) d += `M${at(0, y)}L${at(w, y)}`;
  // A line of almost no length with round ends is a dot, and much shorter to write than a circle.
  if (design === "paper-dots") for (let y = BLEED_MM + 5; y < h; y += 5) for (let x = BLEED_MM + 5; x < w; x += 5) d += `M${at(x, y)}L${at(x + 0.01, y)}`;
  if (design === "paper-fiber") {
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < (w * h) / 110; i++) {
      const [x, y, angle, long] = [next() * w, next() * h, next() * Math.PI, 1 + next() * 6];
      const [dx, dy] = [Math.cos(angle) * long, Math.sin(angle) * long];
      d += `M${at(x, y)}Q${at(x + dx / 2 + next() * 2 - 1, y + dy / 2 + next() * 2 - 1)} ${at(x + dx, y + dy)}`;
    }
  }
  if (papers.size > 20) papers.clear();
  papers.set(key, d);
  return d;
}
const MARK: Partial<Record<Design, [mm: number, opacity: number]>> = { "paper-grid": [0.15, 0.16], "paper-lines": [0.2, 0.2], "paper-dots": [0.5, 0.25], "paper-fiber": [0.16, 0.14] };

/** What to draw, in order, in millimetres from the top left of its frame. */
export function paint(look: Look): Paint[] {
  const { design, w, h, color, lineMm } = look;
  if (design.startsWith("paper-")) {
    const [mm, opacity] = MARK[design] ?? [0, 0];
    const d = mm ? marks(design, w, h) : "";
    return [{ d: roundBox(0, 0, w, h), fill: color }, ...(d ? [{ d, line: { color: INK, mm }, opacity }] : [])];
  }
  if (design.startsWith("tape-")) return tape(look);
  if (LINES.includes(design)) return rule(look);
  if (design.startsWith("stamp-")) {
    const line = { color, mm: lineMm };
    const [outer, inner] = [lineMm / 2, lineMm * 2.5];
    const ring = (inset: number, mm: number): Paint => ({ d: design === "stamp-round" ? oval(w / 2, h / 2, w / 2 - inset, h / 2 - inset) : roundBox(inset, inset, w - inset * 2, h - inset * 2, 2), line: { ...line, mm } });
    return [ring(outer, lineMm), ...(Math.min(w, h) > inner * 4 ? [ring(inner, lineMm / 2)] : [])];
  }
  const drawn = DRAWN[design];
  if (drawn) return fitted(look, drawn(color));
  return [{ d: outline(look), ...(lineMm ? { line: { color, mm: Math.min(lineMm, w, h) } } : { fill: color }) }];
}

/** The part of a border that covers a photo, as one path with the opening cut out. */
export const frameRing = (w: number, h: number, border: number, foot: number, radius: number) =>
  `${roundBox(0, 0, w, h, radius)}${roundBox(border, border, w - border * 2, h - border * 2 - foot, radius - border)}`;
