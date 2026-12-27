export type Frame = { x: number; y: number; w: number; h: number; rotation: number };
export type Corner = { sx: -1 | 1; sy: -1 | 1 };

export const MIN_SIZE_MM = 5;
/** Stored precision: 0.001 mm keeps JSON small and is far below print accuracy. */
export const roundMm = (mm: number) => Math.round(mm * 1000) / 1000;

function rotate(x: number, y: number, degrees: number) {
  const a = (degrees * Math.PI) / 180;
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) };
}

/** Drags one corner by a page-space delta; the opposite corner stays put. */
export function resizeFrame(frame: Frame, { sx, sy }: Corner, dx: number, dy: number): Frame {
  const local = rotate(dx, dy, -frame.rotation);
  const w = Math.max(MIN_SIZE_MM, frame.w + sx * local.x);
  const h = Math.max(MIN_SIZE_MM, frame.h + sy * local.y);
  const shift = rotate((sx * (w - frame.w)) / 2, (sy * (h - frame.h)) / 2, frame.rotation);
  return {
    x: roundMm(frame.x + frame.w / 2 + shift.x - w / 2),
    y: roundMm(frame.y + frame.h / 2 + shift.y - h / 2),
    w: roundMm(w),
    h: roundMm(h),
    rotation: frame.rotation,
  };
}
