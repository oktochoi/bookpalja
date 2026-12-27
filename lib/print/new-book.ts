import { type BookDocument, createBook } from "./book";
import { safeArea } from "./booklet";
import { coverCrop } from "./image-fit";
import { BLEED_MM, PAGE_WIDTH_MM, type PageElement } from "./page-schema";

const NEW_BOOK_PAGES = 8;

/** A blank book with its title, and the photo they picked, on the front cover; both are ordinary things to move or delete. */
export function newBook(title: string, photo?: { id: string; width: number; height: number }): BookDocument {
  const book = createBook(NEW_BOOK_PAGES);
  const { x, w } = safeArea(1);
  if (photo) {
    // To the cut edges and beyond them, with the title below.
    const frame = { x: PAGE_WIDTH_MM, y: -BLEED_MM, w: PAGE_WIDTH_MM + BLEED_MM, h: 145 + BLEED_MM };
    book.spreads[0].elements.push({ type: "image", id: "el-2", zIndex: 0, ...frame, rotation: 0, assetId: photo.id, crop: coverCrop(photo, frame) });
  }
  book.spreads[0].elements.push({
    type: "text", id: "el-1", zIndex: 1, x: PAGE_WIDTH_MM + x, y: photo ? 154 : 28, w, h: 48, rotation: 0,
    text: title, fontId: "pretendard-bold", sizePt: 25, lineHeight: 1.3, color: "#22241f", align: "left",
  });
  return book;
}

type Usable = { assets: ReadonlySet<string>; memories: ReadonlySet<string> };
const allowed = ({ assets, memories }: Usable) => (element: PageElement) =>
  element.type === "image" ? assets.has(element.assetId)
  : element.type === "text" && element.memoryId ? memories.has(element.memoryId)
  : true;

/** Takes out photos and words that were deleted or may no longer be in the book. */
export function withoutLost(book: BookDocument, usable: Usable): { book: BookDocument; removed: number } {
  let removed = 0;
  const spreads = book.spreads.map((spread) => {
    const elements = spread.elements.filter(allowed(usable));
    removed += spread.elements.length - elements.length;
    return elements.length === spread.elements.length ? spread : { ...spread, elements };
  });
  return { book: removed ? { ...book, spreads } : book, removed };
}
