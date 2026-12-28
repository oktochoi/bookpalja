import { z } from "zod";
import type { CoverLayout, Database } from "@/lib/supabase/database.types";

export const TITLE_MAX = 40;
export const CATEGORY_MAX = 20;

type Album = Database["public"]["Tables"]["albums"]["Row"];
export type Purpose = NonNullable<Album["purpose"]>;
export type CoverStyle = Album["cover_style"];
export type Cover = { style: CoverStyle; layout: CoverLayout | null; /** Asset ids. */ photos: string[] };

export const PURPOSES: Record<Purpose, string> = {
  daily: "일상", travel: "여행", couple: "커플", friends: "친구", school: "학교생활", club: "동아리·모임",
  gift: "선물", faith: "신앙공동체", game: "게임", anniversary: "기념일", diary: "일기", other: "기타",
};
/** What a database holds until 20261228090000_album_covers.sql was run on it. */
export const FIRST_PURPOSES: Purpose[] = ["daily", "travel", "club", "gift"];
export const FIRST_COLORS: Album["cover_color"][] = ["cobalt", "coral", "butter", "sage"];

export const purposeName = (purpose: Purpose | null, custom?: string | null) => purpose && (custom || PURPOSES[purpose]);

export const COVER_PHOTOS_MAX = 4;
export const DEFAULT_LAYOUT: CoverLayout = { title: "top", align: "left", photo: "window" };
/** The fewest and most photos a cover shows; the database refuses any other number. */
export function coverPhotos(style: CoverStyle, layout: CoverLayout | null): [least: number, most: number] {
  if (style === "classic" || (style === "custom" && layout?.photo === "none")) return [0, 0];
  return style === "collage" ? [2, COVER_PHOTOS_MAX] : [1, 1];
}
export const coverSchema = z
  .object({
    albumId: z.uuid(),
    style: z.enum(["classic", "photo", "polaroid", "full", "collage", "custom"]),
    layout: z.strictObject({ title: z.enum(["top", "middle", "bottom"]), align: z.enum(["left", "center"]), photo: z.enum(["none", "window", "circle", "full"]) }).nullable(),
    photos: z.array(z.uuid()).max(COVER_PHOTOS_MAX),
  })
  .refine(({ style, layout }) => (style === "custom") === !!layout)
  .refine(({ style, layout, photos }) => {
    const [least, most] = coverPhotos(style, layout);
    return photos.length >= least && photos.length <= most;
  });

export const todayInKorea = (now = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(now);

/** `today` as YYYY-MM-DD, so a deadline cannot already have passed. */
export const albumSchema = (today: string) =>
  z.object({
    id: z.uuid(),
    title: z
      .string()
      .transform((value) => value.replace(/\s+/g, " ").trim())
      .refine((value) => value.length > 0, "앨범 이름을 적어 주세요.")
      // Counted like Postgres does, so an emoji is not two characters.
      .refine((value) => [...value].length <= TITLE_MAX, `앨범 이름은 ${TITLE_MAX}자까지 쓸 수 있어요.`),
    purpose: z.enum(Object.keys(PURPOSES) as Purpose[]).nullable(),
    /** Left out for a database that has no place for it. */
    custom_category: z
      .string()
      .transform((value) => value.replace(/\s+/g, " ").trim() || null)
      .refine((value) => [...(value ?? "")].length <= CATEGORY_MAX, `분류는 ${CATEGORY_MAX}자까지 쓸 수 있어요.`)
      .nullable()
      .optional(),
    cover_color: z.enum(["cobalt", "navy", "sky", "lavender", "blush", "coral", "wine", "butter", "ivory", "sage", "forest", "charcoal"]),
    closes_on: z.iso.date("날짜를 확인해 주세요.").refine((day) => day >= today, "오늘이나 그 뒤의 날짜로 정해 주세요.").nullable(),
  }).transform((album) => (album.custom_category && album.purpose !== "other" ? { ...album, custom_category: null } : album));
export type NewAlbum = z.input<ReturnType<typeof albumSchema>>;

/** How an album looks, also from a database that knows colours only. */
export const albumLook = (album: Pick<Album, "cover_color"> & Partial<Pick<Album, "cover_style" | "cover_layout">>) => ({ color: album.cover_color, style: album.cover_style ?? "classic", layout: album.cover_layout ?? null });
