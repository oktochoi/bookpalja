import { BLEED_MM, PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement, paintOrder } from "@/lib/print/page-schema";
import { SPREAD_WIDTH_MM, bounds } from "@/lib/print/book";
import { BINDING_MARGIN_MM, SAFE_MARGIN_MM } from "@/lib/print/booklet";
import { rotate, roundMm } from "@/lib/print/frame";

export type Box = { left: number; right: number; top: number; bottom: number };

/** The upright box around several parts. */
export function around(elements: PageElement[]): Box {
  const all = elements.map(bounds);
  return {
    left: Math.min(...all.map((box) => box.left)), right: Math.max(...all.map((box) => box.right)),
    top: Math.min(...all.map((box) => box.top)), bottom: Math.max(...all.map((box) => box.bottom)),
  };
}
export const touches = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** These parts and everything grouped with them, in a fixed order. */
export function withGroups(elements: PageElement[], ids: readonly string[]): string[] {
  const groups = new Set(elements.flatMap((el) => (ids.includes(el.id) && el.groupId ? [el.groupId] : [])));
  return elements.filter((el) => ids.includes(el.id) || (el.groupId && groups.has(el.groupId))).map((el) => el.id);
}

export type Layer = "front" | "forward" | "backward" | "back";
/** The parts whose place in the pile changes. Parts keep the places there are, so few others have to change. */
export function restack(elements: PageElement[], ids: readonly string[], to: Layer): PageElement[] {
  const pile = paintOrder(elements);
  const moves = (el: PageElement) => ids.includes(el.id);
  let next = pile;
  if (to === "front") next = [...pile.filter((el) => !moves(el)), ...pile.filter(moves)];
  else if (to === "back") next = [...pile.filter(moves), ...pile.filter((el) => !moves(el))];
  else {
    next = [...pile];
    const up = to === "forward";
    for (let step = 1; step < next.length; step++) {
      const at = up ? next.length - 1 - step : step;
      const beside = up ? at + 1 : at - 1;
      if (moves(next[at]) && !moves(next[beside])) [next[at], next[beside]] = [next[beside], next[at]];
    }
  }
  const places: number[] = [];
  for (const { zIndex } of pile) places.push(places.length ? Math.max(zIndex, places.at(-1)! + 1) : zIndex);
  return next.flatMap((el, i) => (el.zIndex === places[i] ? [] : [{ ...el, zIndex: places[i] }]));
}

export type Edge = "left" | "center" | "right" | "top" | "middle" | "bottom";
/** Lines parts up with each other, or a single one with the page it is on. */
export function align(elements: PageElement[], edge: Edge): PageElement[] {
  if (!elements.length) return [];
  let area = around(elements);
  if (elements.length === 1) {
    const left = (area.left + area.right) / 2 < PAGE_WIDTH_MM ? 0 : PAGE_WIDTH_MM;
    area = { left, right: left + PAGE_WIDTH_MM, top: 0, bottom: PAGE_HEIGHT_MM };
  }
  return elements.map((el) => {
    const box = bounds(el);
    const by = {
      left: [area.left - box.left, 0], right: [area.right - box.right, 0], center: [(area.left + area.right - box.left - box.right) / 2, 0],
      top: [0, area.top - box.top], bottom: [0, area.bottom - box.bottom], middle: [0, (area.top + area.bottom - box.top - box.bottom) / 2],
    }[edge];
    return { ...el, x: roundMm(el.x + by[0]), y: roundMm(el.y + by[1]) };
  });
}

/** Makes everything larger or smaller around a point that stays: words, ink and borders as well. */
export function scaled(elements: PageElement[], by: number, fixed: { x: number; y: number }): PageElement[] {
  // As far as the smallest and largest letters allow, so that nothing falls out of step.
  let k = by;
  for (const el of elements) {
    k = Math.max(k, Math.min(1, 2 / Math.min(el.w, el.h)));
    if (el.type === "text") k = Math.min(200 / el.sizePt, Math.max(k, 4 / el.sizePt));
  }
  const at = (value: number, still: number) => roundMm(still + (value - still) * k);
  return elements.map((el): PageElement => {
    const frame = { x: at(el.x, fixed.x), y: at(el.y, fixed.y), w: roundMm(el.w * k), h: roundMm(el.h * k) };
    if (el.type === "text") return { ...el, ...frame, sizePt: Math.round(el.sizePt * k * 10) / 10 };
    if (el.type === "stroke") return { ...el, ...frame, widthMm: Math.min(50, Math.max(0.05, el.widthMm * k)), points: el.points.map(([x, y, p]) => [roundMm(x * k), roundMm(y * k), p]) };
    if (el.type === "shape") return { ...el, ...frame, lineMm: Math.min(20, roundMm(el.lineMm * k)) };
    return { ...el, ...frame, ...(el.footMm && { footMm: Math.min(60, roundMm(el.footMm * k)) }), ...(el.borderMm && { borderMm: Math.min(30, roundMm(el.borderMm * k)) }), ...(el.radiusMm && { radiusMm: Math.min(200, roundMm(el.radiusMm * k)) }) };
  });
}

/** Turns everything around one point, keeping it together. */
export function turnedAll(elements: PageElement[], degrees: number, middle: { x: number; y: number }): PageElement[] {
  return elements.map((el) => {
    const moved = rotate(el.x + el.w / 2 - middle.x, el.y + el.h / 2 - middle.y, degrees);
    const rotation = ((((el.rotation + degrees) % 360) + 540) % 360) - 180;
    return { ...el, x: roundMm(middle.x + moved.x - el.w / 2), y: roundMm(middle.y + moved.y - el.h / 2), rotation: roundMm(rotation) };
  });
}

/** Copies with names of their own, a little aside, on top of everything. */
export function copies(elements: PageElement[], all: PageElement[], newId: () => string): PageElement[] {
  const groups = new Map<string, string>();
  const top = Math.max(0, ...all.map((el) => el.zIndex));
  const { right, bottom } = around(elements);
  const ASIDE_MM = 6;
  const dx = right + ASIDE_MM > SPREAD_WIDTH_MM ? -ASIDE_MM : ASIDE_MM;
  const dy = bottom + ASIDE_MM > PAGE_HEIGHT_MM ? -ASIDE_MM : ASIDE_MM;
  return paintOrder(elements).map((el, i) => {
    if (el.groupId && !groups.has(el.groupId)) groups.set(el.groupId, newId());
    return { ...el, id: newId(), x: roundMm(el.x + dx), y: roundMm(el.y + dy), zIndex: top + 1 + i, ...(el.groupId && { groupId: groups.get(el.groupId) }), ...(el.locked && { locked: false }) };
  });
}

export type Lines = { x: number[]; y: number[] };
/** What a dragged edge or middle holds on to: paper, bleed, folds, margins and the other parts. */
export function snapLines(others: PageElement[]): Lines {
  const pages = [0, PAGE_WIDTH_MM];
  const boxes = others.filter((el) => el.type !== "stroke").map(bounds);
  return {
    x: [
      -BLEED_MM, SPREAD_WIDTH_MM, SPREAD_WIDTH_MM + BLEED_MM, ...pages, ...pages.map((left) => left + PAGE_WIDTH_MM / 2),
      SAFE_MARGIN_MM, PAGE_WIDTH_MM - BINDING_MARGIN_MM, PAGE_WIDTH_MM + BINDING_MARGIN_MM, SPREAD_WIDTH_MM - SAFE_MARGIN_MM,
      ...boxes.flatMap(({ left, right }) => [left, (left + right) / 2, right]),
    ],
    y: [
      -BLEED_MM, 0, PAGE_HEIGHT_MM / 2, PAGE_HEIGHT_MM, PAGE_HEIGHT_MM + BLEED_MM, SAFE_MARGIN_MM, PAGE_HEIGHT_MM - SAFE_MARGIN_MM,
      ...boxes.flatMap(({ top, bottom }) => [top, (top + bottom) / 2, bottom]),
    ],
  };
}
/** The smallest step that brings one of the values onto a line within reach. */
export function snap(values: number[], lines: number[], reach: number): { by: number; line: number | null } {
  let best = { by: 0, line: null as number | null };
  let least = reach;
  for (const value of values) for (const line of lines) {
    const gap = Math.abs(line - value);
    if (gap < least || (gap === least && best.line === null)) [least, best] = [gap, { by: line - value, line }];
  }
  return best;
}

/** The free spot nearest to where something is wanted on a page (its middle by default), covering nothing. Null: there is none. */
export function findSpot(elements: PageElement[], left: number, w: number, h: number, want = { x: (PAGE_WIDTH_MM - w) / 2, y: (PAGE_HEIGHT_MM - h) / 2 }): { x: number; y: number } | null {
  const boxes = elements.map(bounds);
  const STEP_MM = 6;
  let best: { x: number; y: number } | null = null;
  let least = Infinity;
  for (let y = want.y % STEP_MM; y + h <= PAGE_HEIGHT_MM - SAFE_MARGIN_MM; y += STEP_MM) for (let x = want.x % STEP_MM; x + w <= PAGE_WIDTH_MM - SAFE_MARGIN_MM; x += STEP_MM) {
    if (x < SAFE_MARGIN_MM || y < SAFE_MARGIN_MM) continue;
    const spot = { left: left + x, right: left + x + w, top: y, bottom: y + h };
    const away = Math.hypot(x - want.x, y - want.y);
    if (away < least && !boxes.some((box) => touches(box, spot))) [least, best] = [away, { x: roundMm(spot.left), y: roundMm(y) }];
  }
  return best;
}
/** For what may lie on other things, such as stickers: the middle when nothing is free. */
export const freeSpot = (elements: PageElement[], left: number, w: number, h: number) =>
  findSpot(elements, left, w, h) ?? { x: roundMm(left + (PAGE_WIDTH_MM - w) / 2), y: roundMm((PAGE_HEIGHT_MM - h) / 2) };

/** Around a chosen point, but not over the edges of the page that was pointed at. */
export function spotAround(point: { x: number; y: number }, w: number, h: number): { x: number; y: number } {
  const left = point.x < PAGE_WIDTH_MM ? 0 : PAGE_WIDTH_MM;
  const inside = (value: number, room: number) => Math.max(SAFE_MARGIN_MM, Math.min(value, room - SAFE_MARGIN_MM));
  return { x: roundMm(left + inside(point.x - left - w / 2, PAGE_WIDTH_MM - w)), y: roundMm(inside(point.y - h / 2, PAGE_HEIGHT_MM - h)) };
}
