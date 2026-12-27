import { newId } from "@/lib/new-id";
import { type BookDocument, createBook } from "./book";
import { safeArea } from "./booklet";
import { coverCrop } from "./image-fit";
import { BLEED_MM, PAGE_WIDTH_MM } from "./page-schema";

const NEW_BOOK_PAGES = 8;

/** A blank book with its title, and the photo they picked, on the front cover; both are ordinary things to move or delete. */
export function newBook(title: string, photo?: { id: string; width: number; height: number }): BookDocument {
  const book = createBook(NEW_BOOK_PAGES);
  const { x, w } = safeArea(1);
  if (photo) {
    // To the cut edges and beyond them, with the title below.
    const frame = { x: PAGE_WIDTH_MM, y: -BLEED_MM, w: PAGE_WIDTH_MM + BLEED_MM, h: 145 + BLEED_MM };
    book.spreads[0].elements.push({ type: "image", id: newId(), zIndex: 0, ...frame, rotation: 0, assetId: photo.id, crop: coverCrop(photo, frame) });
  }
  book.spreads[0].elements.push({
    type: "text", id: newId(), zIndex: 1, x: PAGE_WIDTH_MM + x, y: photo ? 154 : 28, w, h: 48, rotation: 0,
    text: title, fontId: "pretendard-bold", sizePt: 25, lineHeight: 1.3, color: "#22241f", align: "left",
  });
  return book;
}
