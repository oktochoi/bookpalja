import type { Crop } from "./page-schema";
import { MM_PER_INCH } from "./units";

type Size = { width: number; height: number };

/** Largest crop with the frame's aspect ratio, centred on `focus` (0..1). */
export function coverCrop(
  image: Size,
  frameMm: { w: number; h: number },
  focus = { x: 0.5, y: 0.5 },
): Crop {
  const ratio = frameMm.w / frameMm.h / (image.width / image.height);
  const w = Math.min(1, ratio);
  const h = Math.min(1, 1 / ratio);
  const place = (center: number, size: number) =>
    Math.min(Math.max(center - size / 2, 0), 1 - size);
  return { x: place(focus.x, w), y: place(focus.y, h), w, h };
}

/** How the photo sits in its frame: zoom >= 1, pan 0..1 across the spare area. */
export type CropView = { zoom: number; panX: number; panY: number };

export function cropFromView(
  image: Size,
  frameMm: { w: number; h: number },
  { zoom, panX, panY }: CropView,
): Crop {
  const cover = coverCrop(image, frameMm);
  const w = cover.w / zoom;
  const h = cover.h / zoom;
  return { x: panX * (1 - w), y: panY * (1 - h), w, h };
}

export function viewFromCrop(
  image: Size,
  frameMm: { w: number; h: number },
  crop: Crop,
): CropView {
  const pan = (start: number, size: number) =>
    size < 1 - 1e-9 ? Math.min(1, start / (1 - size)) : 0.5;
  return {
    zoom: Math.max(1, coverCrop(image, frameMm).w / crop.w),
    panX: pan(crop.x, crop.w),
    panY: pan(crop.y, crop.h),
  };
}

/** Whole source pixels covered by a crop; always at least 1x1 and in bounds. */
export function cropToPixels(image: Size, crop: Crop) {
  const left = Math.min(Math.round(crop.x * image.width), image.width - 1);
  const top = Math.min(Math.round(crop.y * image.height), image.height - 1);
  return {
    left,
    top,
    width: Math.max(1, Math.min(Math.round(crop.w * image.width), image.width - left)),
    height: Math.max(1, Math.min(Math.round(crop.h * image.height), image.height - top)),
  };
}

/** Resolution at the placed size, after cropping (the weaker axis). */
export function effectivePpi(
  image: Size,
  crop: Crop,
  frameMm: { w: number; h: number },
): number {
  return Math.min(
    (crop.w * image.width) / (frameMm.w / MM_PER_INCH),
    (crop.h * image.height) / (frameMm.h / MM_PER_INCH),
  );
}

/** 1 means undistorted. */
export function stretchRatio(
  image: Size,
  crop: Crop,
  frameMm: { w: number; h: number },
): number {
  return (crop.w * image.width) / (crop.h * image.height) / (frameMm.w / frameMm.h);
}
