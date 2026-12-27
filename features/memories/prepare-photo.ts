import { UPLOAD_MAX_BYTES } from "@/lib/memories";

/** Enough for a full bleed A5 page at 300ppi, as on the server. */
const SHORT_SIDE = 2552;
/** iPhones refuse to draw on larger canvases. */
const CANVAS_PIXELS = 16_000_000;
const SENDABLE = ["image/jpeg", "image/png", "image/webp"];

/** Checks that the browser can open a photo and shrinks it when it is too big to send. */
export async function preparePhoto(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  try {
    if (file.size <= UPLOAD_MAX_BYTES && SENDABLE.includes(file.type)) return file;
    const { width, height } = image;
    const scale = Math.min(1, SHORT_SIDE / Math.min(width, height), Math.sqrt(CANVAS_PIXELS / (width * height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.92, 0.86, 0.78, 0.65]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= UPLOAD_MAX_BYTES) return blob;
    }
    throw new Error("still too large");
  } finally {
    image.close();
  }
}
