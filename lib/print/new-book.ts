import { newId } from "@/lib/new-id";
import type { NewBook } from "@/lib/books";
import { type BookDocument, createBook } from "./book";
import { safeArea } from "./booklet";
import { type AlbumLook, type Cover, THEME_COLORS, albumCover, coverPlaces, themeCover } from "./covers";
import { type Draft, type DraftMemory, draftBook, withCover } from "./draft";
import { coverCrop } from "./image-fit";
import type { PagePhoto } from "./page-layouts";
import { BLEED_MM, PAGE_WIDTH_MM } from "./page-schema";
import { themeOf } from "./themes";

const NEW_BOOK_PAGES = 8;

/** White paper with the title, and the photo they picked. */
function plainCover(title: string, photo?: PagePhoto): Cover {
  const { x, w } = safeArea(1);
  // To the cut edges and beyond them, with the title below.
  const frame = { x: PAGE_WIDTH_MM, y: -BLEED_MM, w: PAGE_WIDTH_MM + BLEED_MM, h: 145 + BLEED_MM };
  return {
    paper: null,
    elements: [
      ...(photo ? [{ type: "image" as const, id: newId(), zIndex: 0, ...frame, rotation: 0, assetId: photo.id, crop: coverCrop(photo, frame) }] : []),
      { type: "text", id: newId(), zIndex: 1, x: PAGE_WIDTH_MM + x, y: photo ? 154 : 28, w, h: 48, rotation: 0, text: title, fontId: "pretendard-bold", sizePt: 25, lineHeight: 1.3, color: "#22241f", align: "left" },
    ],
  };
}
/** A blank book with its cover; both the title and the photo are ordinary things to move or delete. */
export const newBook = (title: string, photo?: PagePhoto): BookDocument => withCover(createBook(NEW_BOOK_PAGES), plainCover(title, photo));

/**
 * What a new book begins with. The form shows this very result before anything is made,
 * and the server makes it again from what it reads itself.
 */
export function firstBook({ title, cover, coverId, template }: Pick<NewBook, "title" | "cover" | "coverId" | "template">, look: AlbumLook, photos: PagePhoto[], memories: DraftMemory[]): Draft {
  const front = frontCover({ title, cover, coverId, template }, look, photos, memories);
  return template ? draftBook({ theme: themeOf(template.theme), cover: front, memories }) : { book: withCover(createBook(NEW_BOOK_PAGES), front), left: [] };
}
export function frontCover({ title, cover, coverId, template }: Pick<NewBook, "title" | "cover" | "coverId" | "template">, look: AlbumLook, photos: PagePhoto[], memories: DraftMemory[]): Cover {
  const inside = memories.flatMap((memory) => memory.photos);
  const first = photos.find(({ id }) => id === coverId);
  const rest = inside.filter(({ id }) => id !== coverId);
  return cover === "theme" && template ? themeCover(template.theme, title, THEME_COLORS[template.theme], first)
    : cover === "plain" ? plainCover(title, first)
    // An album design with several places takes the others from the book.
    : albumCover(title, look, first ? [first, ...rest].slice(0, coverPlaces(look)) : [], template ? themeOf(template.theme).title : undefined);
}
