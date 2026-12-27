import { type BookDocument, createBook } from "./book";
import { safeArea } from "./booklet";
import { PAGE_WIDTH_MM, type PageElement } from "./page-schema";

const NEW_BOOK_PAGES = 8;

/** A blank book with its title on the front cover; the title is an ordinary text to move or delete. */
export function newBook(title: string): BookDocument {
  const book = createBook(NEW_BOOK_PAGES);
  const { x, w } = safeArea(1);
  book.spreads[0].elements.push({
    type: "text", id: "el-1", zIndex: 1, x: PAGE_WIDTH_MM + x, y: 28, w, h: 48, rotation: 0,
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
