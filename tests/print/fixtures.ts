import sharp from "sharp";
import type { PageDocument } from "@/lib/print/page-schema";
import { coverCrop } from "@/lib/print/image-fit";

export const PHOTO_ID = "6f1f0c52-6d0e-4b6a-9a51-0d6b8f3f2a01";
export const SMALL_ID = "6f1f0c52-6d0e-4b6a-9a51-0d6b8f3f2a02";

/** Synthetic stand-in for a photo: gradient, fine lines, corner markers. */
async function testPhoto(width: number, height: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4c86b"/><stop offset="0.5" stop-color="#3248be"/><stop offset="1" stop-color="#101820"/></linearGradient>
    <pattern id="p" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M0 0H24M0 0V24" stroke="#fff" stroke-opacity="0.35" stroke-width="2"/></pattern></defs>
    <rect width="100%" height="100%" fill="url(#g)"/><rect width="100%" height="100%" fill="url(#p)"/>
    <circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) / 4}" fill="none" stroke="#fff" stroke-width="12"/>
    <rect width="120" height="120" fill="#e02020"/><rect x="${width - 120}" y="${height - 120}" width="120" height="120" fill="#20c040"/></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 95 }).toBuffer();
}

const PHOTO = { width: 3000, height: 2400 };
const SMALL = { width: 400, height: 400 };
const assets: Record<string, Promise<Buffer>> = {
  [PHOTO_ID]: testPhoto(PHOTO.width, PHOTO.height),
  [SMALL_ID]: testPhoto(SMALL.width, SMALL.height),
};
export const loadAsset = async (id: string) => {
  const asset = await assets[id];
  if (!asset) throw new Error(`unknown asset ${id}`);
  return asset;
};

const top = { x: -3, y: -3, w: 154, h: 123 };
export const BODY =
  "우리가 함께 걸었던 그 여름밤, 바다 냄새와 웃음소리가 아직도 선명해. Summer 2026, thank you!\n\n다음에도 꼭 같이 가자. 뷁쀍 같은 드문 글자도 빠지면 안 돼.";

export const samplePage: PageDocument = {
  schemaVersion: 1,
  page: { widthMm: 148, heightMm: 210, bleedMm: 3 },
  fontVersion: "pretendard-1.3.9",
  elements: [
    { type: "image", id: "photo", ...top, rotation: 0, zIndex: 0, assetId: PHOTO_ID, crop: coverCrop(PHOTO, top) },
    { type: "text", id: "title", x: 12, y: 126, w: 124, h: 12, rotation: 0, zIndex: 1, text: "함께한 시간이 사라지지 않도록", fontId: "pretendard-bold", sizePt: 20, lineHeight: 1.3, color: "#22241f", align: "center" },
    { type: "text", id: "body", x: 12, y: 142, w: 80, h: 44, rotation: 0, zIndex: 1, text: BODY, fontId: "pretendard-regular", sizePt: 11, lineHeight: 1.6, color: "#22241f", align: "left" },
    { type: "text", id: "tiny", x: 12, y: 192, w: 80, h: 5, rotation: 0, zIndex: 1, text: "작은 한글 6pt: 값, 닭, 읽, 뷁, 0123456789", fontId: "pretendard-regular", sizePt: 6, lineHeight: 1.4, color: "#686a63", align: "left" },
    { type: "image", id: "small", x: 100, y: 146, w: 34, h: 34, rotation: 6, zIndex: 2, assetId: SMALL_ID, crop: { x: 0, y: 0, w: 1, h: 1 } },
    {
      type: "stroke", id: "ink", x: 60, y: 184, w: 70, h: 14, rotation: 0, zIndex: 3, pressureSource: "pen", widthMm: 1.2, color: "#3248be",
      points: Array.from({ length: 90 }, (_, i): [number, number, number] => [
        i * 0.78, 7 + 5 * Math.sin(i / 5), 0.25 + 0.6 * Math.abs(Math.sin(i / 14)),
      ]),
    },
  ],
};
