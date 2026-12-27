import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, processPhoto } from "@/lib/storage/process-photo";

const solid = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#ffffff" } });

describe("processPhoto", () => {
  it("applies EXIF rotation and removes EXIF and GPS", async () => {
    // Stored landscape with red on the left; orientation 6 means "turn right".
    const input = await solid(60, 40)
      .composite([{ input: { create: { width: 20, height: 40, channels: 3, background: "#ff0000" } }, left: 0, top: 0 }])
      .withExif({ IFD0: { Model: "Phone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "36/1 6/1 0/1" } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const photo = await processPhoto(input);
    expect([photo.width, photo.height]).toEqual([40, 60]);
    const meta = await sharp(photo.data).metadata();
    expect(meta.format).toBe("jpeg");
    expect([meta.exif, meta.xmp, meta.orientation]).toEqual([undefined, undefined, undefined]);
    const { data, info } = await sharp(photo.data).raw().toBuffer({ resolveWithObject: true });
    const pixel = (x: number, y: number) => [...data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)];
    expect(pixel(20, 5)[1]).toBeLessThan(40); // red strip is now on top
    expect(pixel(20, 55)[1]).toBeGreaterThan(215);
  });
  it("shrinks large photos only as far as a full bleed page needs", async () => {
    const photo = await processPhoto(await solid(6000, 4000).jpeg().toBuffer());
    expect(photo.height).toBe(2552);
    expect(photo.width).toBe(3828);
  });
  it("never enlarges small photos and flattens transparency to white", async () => {
    const input = await sharp({ create: { width: 30, height: 20, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const photo = await processPhoto(input);
    expect([photo.width, photo.height]).toEqual([30, 20]);
    expect((await sharp(photo.data).raw().toBuffer())[0]).toBeGreaterThan(250);
  });
  it("rejects files by content", async () => {
    const jpeg = await solid(200, 200).jpeg().toBuffer();
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic"), Buffer.alloc(40)]);
    const code = (input: Buffer) => processPhoto(input).then(() => "accepted", (e) => e.code);
    expect(await code(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe("unsupported");
    expect(await code(Buffer.alloc(0))).toBe("unsupported");
    expect(await code(heic)).toBe("heic");
    expect(await code(jpeg.subarray(0, jpeg.length / 2))).toBe("unreadable");
    expect(await code(Buffer.concat([jpeg, Buffer.alloc(MAX_UPLOAD_BYTES)]))).toBe("too-large");
  });
});
