import type { Crop } from "./page-schema";

export type Frame = { x: number; y: number; w: number; h: number; rotation: number };
/** Which way a handle pulls; 0 for the middle of a side. */
export type Handle = { sx: -1 | 0 | 1; sy: -1 | 0 | 1 };

export const MIN_SIZE_MM = 5;
/** Stored precision: 0.001 mm keeps JSON small and is far below print accuracy. */
export const roundMm = (mm: number) => Math.round(mm * 1000) / 1000;

export function rotate(x: number, y: number, degrees: number) {
  const a = (degrees * Math.PI) / 180;
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) };
}

/** A new size with the opposite corner or side staying put. */
function resized(frame: Frame, { sx, sy }: Handle, w: number, h: number): Frame {
  const shift = rotate((sx * (w - frame.w)) / 2, (sy * (h - frame.h)) / 2, frame.rotation);
  return {
    x: roundMm(frame.x + frame.w / 2 + shift.x - w / 2),
    y: roundMm(frame.y + frame.h / 2 + shift.y - h / 2),
    w: roundMm(w),
    h: roundMm(h),
    rotation: frame.rotation,
  };
}

/** Drags one handle by a page-space delta. `keepShape` keeps the proportions when a corner is pulled. */
export function resizeFrame(frame: Frame, handle: Handle, dx: number, dy: number, keepShape = false): Frame {
  const local = rotate(dx, dy, -frame.rotation);
  const { w, h } = frame;
  if (keepShape && handle.sx && handle.sy) {
    // How far the pull goes along the diagonal.
    const along = (handle.sx * local.x * w + handle.sy * local.y * h) / (w * w + h * h);
    const k = Math.max(1 + along, MIN_SIZE_MM / Math.min(w, h));
    return resized(frame, handle, w * k, h * k);
  }
  return resized(frame, handle, handle.sx ? Math.max(MIN_SIZE_MM, w + handle.sx * local.x) : w, handle.sy ? Math.max(MIN_SIZE_MM, h + handle.sy * local.y) : h);
}

type Cropped = Frame & { crop: Crop };
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Moves the photo inside its frame, which stays. */
export function panPhoto<T extends Cropped>(photo: T, dx: number, dy: number): T {
  const local = rotate(dx, dy, -photo.rotation);
  const { x, y, w, h } = photo.crop;
  return { ...photo, crop: { x: clamp(x - (local.x * w) / photo.w, 0, 1 - w), y: clamp(y - (local.y * h) / photo.h, 0, 1 - h), w, h } };
}

/** Moves an edge of the frame over the photo, which stays where and as large as it is. */
export function trimPhoto<T extends Cropped>(photo: T, handle: Handle, dx: number, dy: number): T {
  const local = rotate(dx, dy, -photo.rotation);
  const cut = (side: -1 | 0 | 1, pull: number, size: number, start: number, part: number) => {
    const whole = size / part;
    if (!side) return { size, start, part };
    const room = side > 0 ? (1 - start) * whole : (start + part) * whole;
    const next = clamp(size + side * pull, Math.min(MIN_SIZE_MM, room), room);
    const share = Math.min(1, next / whole);
    return { size: next, part: share, start: clamp(side > 0 ? start : start + part - share, 0, 1 - share) };
  };
  const across = cut(handle.sx, local.x, photo.w, photo.crop.x, photo.crop.w);
  const down = cut(handle.sy, local.y, photo.h, photo.crop.y, photo.crop.h);
  return { ...photo, ...resized(photo, handle, across.size, down.size), crop: { x: across.start, y: down.start, w: across.part, h: down.part } };
}

const NEAR_DEGREES = 3;
/** Degrees from the centre of a frame to a point, 0 straight up. Upright and level hold on a little. */
export function angleTo(frame: Frame, point: { x: number; y: number }, steps: boolean): number {
  const raw = (Math.atan2(point.x - frame.x - frame.w / 2, frame.y + frame.h / 2 - point.y) * 180) / Math.PI;
  if (steps) return Math.round(raw / 15) * 15;
  const upright = Math.round(raw / 45) * 45;
  return Math.abs(raw - upright) <= NEAR_DEGREES ? upright : Math.round(raw);
}
