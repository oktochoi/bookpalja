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

const text = {
  caption: z
    .string()
    .transform((value) => value.replace(/\r\n?/g, "\n").trim())
    .refine((value) => [...value].length <= CAPTION_MAX, `글은 ${CAPTION_MAX}자까지 쓸 수 있어요.`),
  occurred_on: z.iso.date("날짜를 확인해 주세요.").nullable(),
};

export const newMemorySchema = z
  .object({ id: z.uuid(), albumId: z.uuid(), ...text, assetIds: z.array(z.uuid()).max(PHOTOS_MAX) })
  .refine((memory) => memory.assetIds.length > 0 || memory.caption, "사진을 고르거나 글을 적어 주세요.");
export const memoryEditSchema = z.object({ id: z.uuid(), albumId: z.uuid(), revision: z.number().int(), ...text });

export type NewMemory = z.input<typeof newMemorySchema>;
export type MemoryEdit = z.input<typeof memoryEditSchema>;

/** Written out by hand: Node and browsers punctuate Korean weekdays differently. */
export function formatDay(day: string | null) {
  if (!day) return "날짜 없음";
  const date = new Date(`${day}T00:00:00Z`);
  return `${date.getUTCFullYear()}년 ${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일 (${"일월화수목금토"[date.getUTCDay()]})`;
}
