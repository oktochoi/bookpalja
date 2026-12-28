/** Photos keep what we look for near their start. */
const READ_BYTES = 256 * 1024;
const EXIF_IFD = 0x8769;
/** When the picture was taken, or else when it was scanned. The date of a later change is no use. */
const TAKEN = [0x9003, 0x9004];

/**
 * The day a photo was taken, as its camera wrote it down (YYYY-MM-DD). Only that: whatever
 * else a camera writes, such as the place, is not looked at.
 */
export function takenOn(bytes: Uint8Array): string | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // "Exif\0\0" stands before it in JPEG and HEIC alike.
  for (let i = 0; i + 14 < bytes.length; i++) {
    if (bytes[i] !== 0x45 || view.getUint32(i) !== 0x45786966 || view.getUint16(i + 4) !== 0) continue;
    try {
      const day = readDay(view, i + 6);
      if (day) return day;
    } catch {
      // Cut off or broken: as good as nothing written.
    }
  }
  return null;
}

function readDay(view: DataView, base: number): string | null {
  const order = view.getUint16(base);
  if (order !== 0x4949 && order !== 0x4d4d) return null;
  const little = order === 0x4949;
  if (view.getUint16(base + 2, little) !== 42) return null;
  /** Where the value of a tag is written. */
  const find = (directory: number, tag: number) => {
    const count = view.getUint16(directory, little);
    for (let n = 0; n < count; n++) {
      const at = directory + 2 + n * 12;
      if (view.getUint16(at, little) === tag) return base + view.getUint32(at + 8, little);
    }
    return null;
  };
  const exif = find(base + view.getUint32(base + 4, little), EXIF_IFD);
  if (exif === null) return null;
  for (const tag of TAKEN) {
    const at = find(exif, tag);
    if (at === null) continue;
    const text = String.fromCharCode(...Array.from({ length: 10 }, (_, i) => view.getUint8(at + i)));
    const [, y, m, d] = /^(\d{4})[:-](\d\d)[:-](\d\d)$/.exec(text) ?? [];
    const day = `${y}-${m}-${d}`;
    // Cameras whose clock was never set say 0000 or a day that does not exist.
    if (y > "1900" && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().startsWith(day)) return day;
  }
  return null;
}

export const dayOfPhoto = async (file: Blob) => takenOn(new Uint8Array(await file.slice(0, READ_BYTES).arrayBuffer()));
