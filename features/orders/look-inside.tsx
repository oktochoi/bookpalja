"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { BookPreview } from "@/features/editor/book-preview";
import { albumPhoto } from "@/features/editor/element-view";
import { editorFonts } from "@/features/editor/fonts";
import type { BookDocument } from "@/lib/print/book";

/** The pages themselves, before an address is typed. */
export function LookInside({ book, className }: { book: BookDocument; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={editorFonts}>
      <Button variant="outline" className={className} onClick={() => setOpen(true)}>책 넘겨 보기</Button>
      {open && <BookPreview book={book} photoUrl={albumPhoto} onClose={() => setOpen(false)} />}
    </div>
  );
}
