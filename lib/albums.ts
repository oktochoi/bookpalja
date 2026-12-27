import { z } from "zod";

export const TITLE_MAX = 40;
export const PURPOSES = { daily: "함께한 일상", club: "동아리·모임", travel: "여행", gift: "선물" } as const;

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
    purpose: z.enum(["daily", "club", "travel", "gift"]).nullable(),
    cover_color: z.enum(["cobalt", "coral", "butter", "sage"]),
    closes_on: z.iso.date("날짜를 확인해 주세요.").refine((day) => day >= today, "오늘이나 그 뒤의 날짜로 정해 주세요.").nullable(),
  });
