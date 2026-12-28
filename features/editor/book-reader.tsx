"use client";

import type { BookDocument } from "@/lib/print/book";
import { LeafThrough } from "./book-preview";
import { albumPhoto } from "./element-view";

/** A book to leaf through, on a page of its own. */
export function BookReader({ book }: { book: BookDocument }) {
  return (
    <section aria-label="책 보기" className="overflow-hidden rounded-2xl bg-desk">
      <div className="h-[calc(min(72dvh,720px)+52px)] min-h-[412px]"><LeafThrough book={book} photoUrl={albumPhoto} choice /></div>
    </section>
  );
}
