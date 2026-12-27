import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Memory } from "@/lib/memories";
import type { BookDocument } from "@/lib/print/book";
import type { Database } from "@/lib/supabase/database.types";

export const BOOK_TITLE_MAX = 40;
/** Hosts commonly refuse larger requests. */
export const BOOK_MAX_BYTES = 4 * 1024 * 1024;

export const bookTitleSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
  .refine((value) => value.length > 0, "책 제목을 적어 주세요.")
  .refine((value) => [...value].length <= BOOK_TITLE_MAX, `책 제목은 ${BOOK_TITLE_MAX}자까지 쓸 수 있어요.`);
export const newBookSchema = z.object({ id: z.uuid(), albumId: z.uuid(), title: bookTitleSchema, coverId: z.uuid().nullable() });
export type NewBook = z.input<typeof newBookSchema>;

export type BookMemory = Pick<Memory, "id" | "author_id" | "author_name" | "caption" | "occurred_on" | "photos" | "print_ok" | "visibility" | "digital_consent">;
type Client = SupabaseClient<Database>;
const PAGE = 1000; // Supabase returns at most this many rows at once.

/** Everything in the album this person may put in a book, oldest first. Null when it could not be read. */
export async function bookMemories(supabase: Client, albumId: string): Promise<BookMemory[] | null> {
  const all: BookMemory[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("memory_feed")
      .select("id,author_id,author_name,caption,occurred_on,photos,print_ok,visibility,digital_consent")
      .eq("album_id", albumId)
      .eq("book_ok", true)
      .order("occurred_on", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) {
      console.error("bookMemories", error.code, error.message);
      return null;
    }
    all.push(...data);
    if (data.length < PAGE) return all;
  }
}

/**
 * What can be put in from now on. Older books may still hold private memories of their
 * maker. Into a friend's book even one's own memories go only with consent.
 */
export const offered = (memories: BookMemory[], mine = true) => memories.filter((memory) => memory.visibility === "members" && (mine || memory.digital_consent));

export const usableIn = (memories: BookMemory[]) => ({
  assets: new Set(memories.flatMap((memory) => memory.photos.map((photo) => photo.id))),
  memories: new Set(memories.map((memory) => memory.id)),
});

/** The parts of a book that come from the album. */
export function sources(book: BookDocument) {
  const elements = book.spreads.flatMap((spread) => spread.elements);
  return {
    assets: new Set(elements.flatMap((el) => (el.type === "image" ? [el.assetId] : []))),
    memories: new Set(elements.flatMap((el) => (el.type === "text" && el.memoryId ? [el.memoryId] : []))),
  };
}

/** Whether every photo and word may be in the file that is being made. */
export function checkSources(book: BookDocument, memories: BookMemory[], print: boolean): "ok" | "not-allowed" | "no-print-consent" {
  const wanted = sources(book);
  const covers = (from: BookMemory[]) => {
    const usable = usableIn(from);
    return [...wanted.assets].every((id) => usable.assets.has(id)) && [...wanted.memories].every((id) => usable.memories.has(id));
  };
  if (!covers(memories)) return "not-allowed";
  return print && !covers(memories.filter((memory) => memory.print_ok)) ? "no-print-consent" : "ok";
}

