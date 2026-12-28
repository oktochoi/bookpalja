import { newId } from "@/lib/new-id";
import { type BookDocument, MAX_PAGES, createBook, fillFrame } from "./book";
import type { Cover } from "./covers";
import { KEEP, type PageLayout, type PagePhoto, type PageWords, arrange, clearArea, heightOf, kept, levelled, linedLoss, pageFill, wordsHeight } from "./page-layouts";
import type { PageElement } from "./page-schema";
import type { Letters, Paper, Theme } from "./themes";
import { coverCrop, effectivePpi } from "./image-fit";

export type DraftMemory = { id: string; caption: string; /** YYYY-MM-DD */ date: string | null; photos: PagePhoto[] };
type Sheet = { photos: PagePhoto[]; words: PageWords | null; layout: PageLayout; from: string; date: string | null; /** Has its page to itself. */ lead?: boolean };
export type Draft = { book: BookDocument; /** Memories there was no page for, or not for all of them. */ left: string[] };

/** Paper lies under everything, as background.ts knows it. */
const LOWEST = -1_000_000;
const INSIDE = MAX_PAGES - 2;
/** Below this a photo is not made as large as a page. */
const SHARP_PPI = 150;
/** Words up to here stay under their photo. */
const NOTE_MM = 42;
const STORY_MM = 80;

/** What fits on a page, and the rest; cut between words. */
export function cutWords(text: string, letters: Letters, w: number, h: number): [string, string] {
  if (heightOf(text, letters, w) <= h) return [text, ""];
  const ends = [...text.matchAll(/\s+/g)].map((match) => match.index).filter((at) => at > 0);
  const fits = (end: number) => heightOf(text.slice(0, end), letters, w) <= h;
  let [low, high] = [0, ends.length];
  while (low < high) {
    const mid = (low + high) >> 1;
    if (fits(ends[mid])) low = mid + 1;
    else high = mid;
  }
  let end = low ? ends[low - 1] : 0;
  // One endless word: wherever the page is full.
  if (!end) for (end = 1; end < text.length && fits(end + 1); ) end++;
  return [text.slice(0, end).trimEnd(), text.slice(end).trimStart()];
}

const LARGE = pageFill(3);
const canFill = (photo: PagePhoto, frame: { w: number; h: number }) => kept(photo, frame) >= KEEP && effectivePpi(photo, coverCrop(photo, frame), frame) >= SHARP_PPI;

function layoutFor(theme: Theme, photos: PagePhoto[], words: PageWords | null, nth: number): PageLayout {
  if (!photos.length) return "letter";
  if (theme.photo === "polaroid") return "polaroid";
  if (photos.length > 1) return (["two", "three", "four"] as const)[photos.length - 2];
  if (words) return "caption";
  // Large photos and white paper take turns.
  return theme.photo === "bleed" && nth % 2 === 0 && canFill(photos[0], LARGE) ? "full" : "one";
}
/** As even as possible, so that no photo is left alone on the last page. */
function shares(count: number, most: number): number[] {
  const pages = Math.ceil(count / most);
  return Array.from({ length: pages }, (_, i) => Math.floor(count / pages) + (i < count % pages ? 1 : 0));
}

function sheetsOf(theme: Theme, memories: DraftMemory[], most: number, leads: boolean): Sheet[] {
  const sheets: Sheet[] = [];
  const { w, h } = clearArea(theme, 2);
  for (const { id, caption, date, photos } of memories) {
    const text = caption.trim();
    const words: PageWords = { memoryId: id, text, date };
    const add = (some: PagePhoto[], says: PageWords | null, layout: PageLayout = "one", lead = false) => sheets.push({ photos: some, words: says, layout, from: id, date, lead });
    const last = sheets.at(-1);
    // Photos of the same day without words share a page.
    const goesOn = !text && !!date && !!last?.photos.length && !last.words?.text && last.date === date;
    if (goesOn && photos.length && !last.lead && last.photos.length + photos.length <= most) {
      last.photos = [...last.photos, ...photos];
      continue;
    }
    let rest = photos;
    const high = text ? heightOf(text, theme.note, w) : 0;
    if (text && (high > NOTE_MM || !photos.length)) {
      const story = photos.length > 0 && wordsHeight(theme, words, theme.body, w) <= h - STORY_MM - 6;
      if (story) {
        const first = shares(photos.length, 2)[0];
        add(photos.slice(0, first), words, "story");
        rest = photos.slice(first);
      } else {
        let more = text;
        for (let part = 0; more; part++) {
          const dated = part ? null : date;
          const room = h - linedLoss(theme) - (dated ? wordsHeight(theme, { text: "", date: dated }, theme.body, w) : 0);
          const [now, later] = cutWords(more, theme.body, w, room);
          add([], { memoryId: id, text: now, date: dated }, "letter");
          more = later;
        }
      }
    }
    if (!rest.length) continue;
    const told = rest !== photos || (text && high > NOTE_MM) || (leads && goesOn);
    let at = 0;
    // A large photo to begin each memory with, and the others after it.
    const lead = leads && rest.length > 1 && !told;
    (lead ? [1, ...shares(rest.length - 1, most)] : shares(rest.length, most)).forEach((count, i) => {
      add(rest.slice(at, (at += count)), i || told || (!text && !date) ? null : words, "one", lead && !i);
    });
  }
  return sheets;
}

/** Paper comes in fours, the two covers included. */
const blanksAfter = (sheets: Sheet[]) => (4 - ((sheets.length + 2) % 4)) % 4;
/** Splits the fullest pages until the last folded sheet is full too. */
function filledUp(sheets: Sheet[]): Sheet[] {
  const all = [...sheets];
  while (blanksAfter(all)) {
    const at = all.reduce((best, sheet, i) => (sheet.layout === "one" && sheet.photos.length > (all[best]?.photos.length ?? 1) ? i : best), -1);
    if (at < 0) break;
    const sheet = all[at];
    const half = Math.ceil(sheet.photos.length / 2);
    all.splice(at, 1, { ...sheet, photos: sheet.photos.slice(0, half) }, { ...sheet, photos: sheet.photos.slice(half), words: null });
  }
  return all;
}

function paperParts(left: Paper | null, right: Paper | null): PageElement[] {
  const part = (area: "left" | "right" | "both", paper: Paper): PageElement => ({ type: "shape", id: newId(), ...fillFrame(area), zIndex: LOWEST, locked: true, lineMm: 0, ...paper });
  if (left && right && left.design === right.design && left.color === right.color) return [part("both", left)];
  return [...(left ? [part("left", left)] : []), ...(right ? [part("right", right)] : [])];
}

/** The outside of a book: its paper goes around the back. */
export function withCover(book: BookDocument, { paper, elements }: Cover): BookDocument {
  return { ...book, spreads: book.spreads.map((spread, i) => (i ? spread : { ...spread, elements: [...paperParts(paper, paper), ...elements] })) };
}

/**
 * A first version of a book: the memories in the order they are given, every photo once.
 * Only rules, no guessing; the same choice always gives the same pages. It is an ordinary
 * book, so everything in it can be moved, changed or taken out afterwards.
 */
export function draftBook({ theme, cover, memories }: { theme: Theme; cover: Cover; memories: DraftMemory[] }): Draft {
  const seen = new Set<string>();
  const once = memories.map((memory) => ({ ...memory, photos: memory.photos.filter(({ id }) => !seen.has(id) && seen.add(id)) })).filter((memory) => memory.photos.length || memory.caption.trim());
  // As airy as the theme likes it, or fuller where that leaves out nothing or fewer blank pages.
  const tries = (theme.photo === "bleed" ? [true, false] : [false]).flatMap((leads) => Array.from({ length: 5 - theme.perPage }, (_, i) => {
    const all = sheetsOf(theme, once, theme.perPage + i, leads);
    const sheets = filledUp(all.slice(0, INSIDE));
    return { sheets, leads, over: all.slice(INSIDE), blanks: blanksAfter(sheets) };
  }));
  const { sheets, over } = tries.reduce((best, one) => (one.over.length < best.over.length || (one.over.length === best.over.length && one.leads === best.leads && one.blanks < best.blanks) ? one : best));
  const left = [...new Set(over.map((sheet) => sheet.from))];

  // Pages after this are fixed: which side of the fold one is on matters now.
  const pages: (Sheet | "covered")[] = [];
  let spare = blanksAfter(sheets);
  let single = 0;
  for (const sheet of sheets) {
    const onLeft = pages.length % 2 === 0;
    const [photo] = sheet.photos;
    let layout = sheet.layout === "one" ? layoutFor(theme, sheet.photos, sheet.words, single) : sheet.layout;
    if (sheet.layout === "one" && sheet.photos.length === 1) single++;
    if (theme.photo === "bleed" && spare && onLeft && !sheet.words && sheet.photos.length === 1 && canFill(photo, fillFrame("both"))) layout = "spread";
    pages.push({ ...sheet, layout });
    if (layout === "spread") { pages.push("covered"); spare--; }
  }
  const book = createBook(Math.max(4, Math.ceil((pages.length + 2) / 4) * 4));
  const paperOn = (page: number): Paper | null => {
    const sheet = pages[page - 2];
    return (sheet && sheet !== "covered" && sheet.layout === "letter" && theme.letterPaper) || theme.paper;
  };
  book.spreads.forEach((spread, i) => {
    if (i === 0) return;
    const [left, right] = [i * 2, i * 2 + 1].map((page) => {
      const sheet = pages[page - 2];
      return { area: clearArea(theme, page), parts: sheet && sheet !== "covered" ? arrange(sheet.layout, theme, page, sheet.photos, sheet.words, page) : [] };
    });
    const parts = levelled(theme, left, right).flat();
    spread.elements = [...paperParts(paperOn(i * 2), paperOn(i * 2 + 1)), ...parts.map((part, z) => ({ ...part, zIndex: z + 1 }))];
  });
  return { book: withCover(book, cover), left };
}

