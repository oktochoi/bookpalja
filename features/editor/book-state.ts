import { type BookDocument, bookSchema, readElements } from "@/lib/print/book";
import { FONT_VERSION } from "@/lib/print/page-schema";
import type { BookState } from "@/lib/supabase/database.types";

/** The book after an answer of the server; null when parts are missing and all of it has to be asked for. */
export function withState(known: BookDocument | null, state: BookState): BookDocument | null {
  const spreads = new Map(known?.spreads.map((spread) => [spread.id, spread]));
  for (const { id, elements } of state.spreads) spreads.set(id, { id, elements: readElements(elements) });
  const document = {
    schemaVersion: 3,
    fontVersion: FONT_VERSION,
    pageCount: state.order.length * 2,
    spreads: state.order.map((id) => spreads.get(id)),
  };
  return bookSchema.safeParse(document).data ?? null;
}
