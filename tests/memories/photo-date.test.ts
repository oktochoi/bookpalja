import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { dayOfPhoto, takenOn } from "@/lib/photo-date";

const photo = (exif?: Record<string, string>) => {
  const image = sharp({ create: { width: 20, height: 10, channels: 3, background: "#fff" } });
  return (exif ? image.withExif({ IFD0: { DateTime: "2030:01:01 00:00:00" }, IFD2: exif }) : image).jpeg().toBuffer();
};

describe("the day a photo was taken", () => {
  it("is read from the photo", async () => {
    expect(takenOn(await photo({ DateTimeOriginal: "2026:08:14 23:59:01" }))).toBe("2026-08-14");
    expect(await dayOfPhoto(new Blob([new Uint8Array(await photo({ DateTimeOriginal: "2024:02:29 00:00:00" }))]))).toBe("2024-02-29");
    expect(takenOn(await photo({ DateTimeDigitized: "2026:08:15 10:00:00" }))).toBe("2026-08-15");
  });
  it("is not guessed", async () => {
    expect(takenOn(await photo())).toBeNull();
    expect(takenOn(await photo({ UserComment: "2026:08:14" }))).toBeNull(); // changed on another day is not taken on it
    for (const wrong of ["0000:00:00 00:00:00", "2026:02:30 10:00:00", "    :  :     :  :  "]) expect(takenOn(await photo({ DateTimeOriginal: wrong }))).toBeNull();
  });
  it("survives broken files", async () => {
    const whole = await photo({ DateTimeOriginal: "2026:08:14 23:59:01" });
    for (let end = 0; end < 260; end += 7) expect([null, "2026-08-14"]).toContain(takenOn(whole.subarray(0, end)));
    expect(takenOn(new TextEncoder().encode("Exif\0\0II*\0\xff\xff\xff\xff and more words"))).toBeNull();
  });
});
