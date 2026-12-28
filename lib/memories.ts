import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";

export const CAPTION_MAX = 1000;
export const PHOTOS_MAX = 10;
/** Hosts commonly refuse larger requests, so the browser shrinks photos to this first. */
export const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

export const BUCKET = "photos";
export const PHOTO_FILES = { print: "print.jpg", view: "view.webp", thumb: "thumb.webp" } as const;
export const photoPaths = (assetId: string) => Object.values(PHOTO_FILES).map((file) => `${assetId}/${file}`);

export type Memory = Database["public"]["Views"]["memory_feed"]["Row"];
export type Photo = Memory["photos"][number];

export const MEMORY_COLUMNS =
  "id,album_id,author_id,author_name,caption,occurred_on,visibility,revision,created_at,photos,digital_consent,print_consent,book_ok,print_ok" as const;

/** Who sees a memory, and whether others may put it in a book or print it. */
export type Sharing = Pick<Memory, "visibility" | "digital_consent" | "print_consent"> & {
  /** May people outside the album see it in a book given by link? Undefined while the database cannot keep it. */
  gift_consent?: boolean;
};
/** Whoever is in an album shares what they add: in the album, in books, on paper and in gifts. Nothing is asked. See ADR-045. */
export const SHARED: Sharing = { visibility: "members", digital_consent: true, print_consent: true, gift_consent: true };
/** From when that was asked, and not (all) allowed. Only the writer opens these. */
export const NOT_SHARED = "digital_consent.eq.false,print_consent.eq.false,gift_consent.eq.false";
const sharing = {
  visibility: z.enum(["private", "members"], "누가 볼 수 있는지 골라 주세요."),
  digital_consent: z.boolean(),
  print_consent: z.boolean(),
  gift_consent: z.boolean().optional(),
};
/** A private memory is in nobody's book, so nobody prints it or gives it away either. */
const consistent = <T extends Sharing>(memory: T): T => {
  const digital_consent = memory.visibility === "members" && memory.digital_consent;
  const gift_consent = memory.gift_consent === undefined ? {} : { gift_consent: digital_consent && memory.gift_consent };
  return { ...memory, digital_consent, print_consent: digital_consent && memory.print_consent, ...gift_consent };
};

const text = {
  caption: z
    .string()
    .transform((value) => value.replace(/\r\n?/g, "\n").trim())
    .refine((value) => [...value].length <= CAPTION_MAX, `글은 ${CAPTION_MAX}자까지 쓸 수 있어요.`),
  occurred_on: z.iso.date("날짜를 확인해 주세요.").nullable(),
};

export const newMemorySchema = z
  .object({ id: z.uuid(), albumId: z.uuid(), ...text, ...sharing, assetIds: z.array(z.uuid()).max(PHOTOS_MAX) })
  .refine((memory) => memory.assetIds.length > 0 || memory.caption, "사진을 고르거나 글을 적어 주세요.")
  .transform(consistent);
export const memoryEditSchema = z.object({ id: z.uuid(), albumId: z.uuid(), revision: z.number().int(), ...text, ...sharing, /** Only when the photos changed: all of them, in order. */ assetIds: z.array(z.uuid()).max(PHOTOS_MAX).optional() }).transform(consistent);

export type NewMemory = z.input<typeof newMemorySchema>;
export type MemoryEdit = z.input<typeof memoryEditSchema>;

/** Written out by hand: Node and browsers punctuate Korean weekdays differently. */
export function formatDay(day: string | null) {
  if (!day) return "날짜 없음";
  const date = new Date(`${day}T00:00:00Z`);
  return `${date.getUTCFullYear()}년 ${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일 (${"일월화수목금토"[date.getUTCDay()]})`;
}

/** From the first day to the last, without saying the same twice. */
export function formatPeriod(first: string, last: string) {
  if (first === last) return formatDay(first);
  const part = (day: string) => day.split("-").map(Number);
  const [y, m, d] = part(first);
  const [y2, m2, d2] = part(last);
  return `${y}년 ${m}월 ${d}일 – ${y2 !== y ? `${y2}년 ` : ""}${y2 !== y || m2 !== m ? `${m2}월 ` : ""}${d2}일`;
}
