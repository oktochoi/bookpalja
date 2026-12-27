import sharp from "sharp";
import { BLEED_MM, PAGE_WIDTH_MM, PAGE_HEIGHT_MM } from "@/lib/print/page-schema";
import { MM_PER_INCH, TARGET_PPI } from "@/lib/print/units";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const MAX_PIXELS = 120_000_000;
const JPEG_QUALITY = 92;
/**
 * A photo whose shorter side has this many pixels fills a whole bleed page at
 * 300ppi in either orientation, however it is cropped. Anything larger is waste.
 */
const MAX_SHORT_SIDE = Math.ceil(
  ((Math.max(PAGE_WIDTH_MM, PAGE_HEIGHT_MM) + BLEED_MM * 2) / MM_PER_INCH) * TARGET_PPI,
);

export type PhotoErrorCode = "too-large" | "heic" | "unsupported" | "unreadable";
export class PhotoError extends Error {
  constructor(readonly code: PhotoErrorCode) {
    super(code);
  }
}

/** Trusts the bytes, not the file name or the browser's MIME type. */
function sniff(data: Buffer): "ok" | "heic" | "unsupported" {
  const ascii = (start: number, end: number) => data.toString("latin1", start, end);
  if (data.length < 12) return "unsupported";
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "ok";
  if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return "ok";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "ok";
  if (ascii(4, 8) === "ftyp" && /^(hei|hev|mif1|msf1)/.test(ascii(8, 12))) return "heic";
  return "unsupported";
}

/** Smaller copies for screens; the JPEG itself is kept for print. */
export async function screenSizes(data: Buffer) {
  const fit = (side: number, quality: number) =>
    sharp(data).resize(side, side, { fit: "inside", withoutEnlargement: true }).webp({ quality }).toBuffer();
  const [view, thumb] = await Promise.all([fit(1800, 82), fit(800, 78)]);
  return { view, thumb };
}

/** Upright sRGB JPEG without EXIF/GPS, no larger than print needs. */
export async function processPhoto(input: Buffer) {
  if (input.length > MAX_UPLOAD_BYTES) throw new PhotoError("too-large");
  const kind = sniff(input);
  if (kind !== "ok") throw new PhotoError(kind);

  let width: number, height: number;
  try {
    ({ width, height } = await sharp(input, { limitInputPixels: false }).metadata());
  } catch {
    throw new PhotoError("unreadable");
  }
  if (width * height > MAX_PIXELS) throw new PhotoError("too-large");

  try {
    const { data, info } = await sharp(input, { limitInputPixels: MAX_PIXELS, failOn: "error" })
      .autoOrient()
      .resize(MAX_SHORT_SIDE, MAX_SHORT_SIDE, { fit: "outside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .toColourspace("srgb")
      .jpeg({ quality: JPEG_QUALITY, chromaSubsampling: "4:4:4" })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    throw new PhotoError("unreadable");
  }
}
