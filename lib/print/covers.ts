import type { CoverStyle } from "@/lib/albums";
import type { CoverLayout, Database } from "@/lib/supabase/database.types";
import { rotate, roundMm } from "./frame";
import { coverCrop } from "./image-fit";
import { type PagePhoto, arrange, fitted, heightOf, inRows, linePart, pageFill, shapePart } from "./page-layouts";
import { BLEED_MM, PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement, type TextElement } from "./page-schema";
import { type Letters, type Paper, THEMES, type ThemeId } from "./themes";
import { newId } from "@/lib/new-id";

type CoverColor = Database["public"]["Tables"]["albums"]["Row"]["cover_color"];
const DARK = "#27252d";
/** The colours an album cover may have, with letters that can be read on them; the same as in components/book-cover. */
export const COVER_COLORS: Record<CoverColor, { paper: string; ink: string }> = {
  cobalt: { paper: "#3b51ce", ink: "#ffffff" }, navy: { paper: "#27315e", ink: "#ffffff" }, sky: { paper: "#b4cfea", ink: DARK }, lavender: { paper: "#c6bce6", ink: DARK },
  blush: { paper: "#f2cdd0", ink: DARK }, coral: { paper: "#eba89c", ink: DARK }, wine: { paper: "#7a2f3d", ink: "#ffffff" }, butter: { paper: "#f4c86b", ink: DARK },
  ivory: { paper: "#f6efdf", ink: DARK }, sage: { paper: "#9cab91", ink: DARK }, forest: { paper: "#3d5b4b", ink: "#ffffff" }, charcoal: { paper: "#38363d", ink: "#ffffff" },
};

export type AlbumLook = { color: CoverColor; style: CoverStyle; layout: CoverLayout | null };
export type Cover = { paper: Paper | null; elements: PageElement[] };
const FRONT = PAGE_WIDTH_MM;
type Box = { x: number; y: number; w: number; h: number };

const picture = (photo: PagePhoto, box: Box, more: object = {}): PageElement => ({ type: "image", id: newId(), zIndex: 0, rotation: 0, ...box, assetId: photo.id, crop: coverCrop(photo, box), ...more });
/** A title in a box, at its top, middle or bottom. */
function titled(title: string, letters: Letters, color: string, box: Box, align: TextElement["align"], at: "top" | "middle" | "bottom" = "top"): TextElement {
  const style = fitted(title, letters, box.w, box.h);
  const h = Math.ceil(heightOf(title, style, box.w) * 10) / 10;
  const y = box.y + (at === "top" ? 0 : at === "middle" ? (box.h - h) / 2 : box.h - h);
  return { type: "text", id: newId(), zIndex: 0, rotation: 0, ...style, text: title, color, align, x: roundMm(box.x), y: roundMm(y), w: roundMm(box.w), h };
}
const stacked = (elements: PageElement[]) => elements.map((element, i) => ({ ...element, zIndex: i + 1 }));
const plain = (color: string): Paper => ({ design: "paper-plain", color });

/** The colour each style is shown with where it is chosen. */
export const THEME_COLORS: Record<ThemeId, CoverColor> = { minimal: "cobalt", diary: "coral", magazine: "butter", classic: "forest" };

/** The front cover of a theme. */
export function themeCover(id: ThemeId, title: string, color: CoverColor, photo?: PagePhoto): Cover {
  const theme = THEMES[id];
  const { paper, ink } = COVER_COLORS[color];
  if (id === "minimal") {
    const [x, w] = [FRONT + 22, PAGE_WIDTH_MM - 44];
    const frames = photo ? inRows([photo], { x, y: 30, w, h: 112 }, 0, false) : [];
    return { paper: null, elements: stacked([
      // At the left edge of the title, however narrow the photo is.
      ...frames.map((frame) => picture(photo!, { ...frame, x })),
      linePart(paper, x, photo ? 156 : 92, 16, 1.2),
      titled(title, theme.title, theme.ink, { x, y: photo ? 162 : 98, w, h: 36 }, "left"),
    ]) };
  }
  if (id === "diary") {
    const cards = photo ? arrange("polaroid", { ...theme, side: 20, top: 18 }, 1, [photo], null).map((el) => ({ ...el, y: roundMm(el.y - 20) })) : [];
    return { paper: { design: "paper-grid", color: "#f3e6cc" }, elements: stacked([
      ...cards.slice(0, -1),
      ...cards.slice(-1).map((tape) => (tape.type === "shape" ? { ...tape, color: paper } : tape)),
      titled(title, theme.title, theme.ink, { x: FRONT + 16, y: photo ? 160 : 78, w: PAGE_WIDTH_MM - 32, h: 38 }, "center", photo ? "top" : "middle"),
      shapePart("heart", paper, { x: FRONT + PAGE_WIDTH_MM - 28, y: photo ? 142 : 62, w: 10, h: 10 }, { rotation: 12 }),
    ]) };
  }
  if (id === "magazine") {
    const fill = pageFill(1);
    if (!photo) return { paper: plain(paper), elements: stacked([titled(title, { ...theme.title, sizePt: 64 }, ink, { x: FRONT + 14, y: 20, w: PAGE_WIDTH_MM - 26, h: 150 }, "left")]) };
    const FROM_MM = 146;
    return { paper: plain(paper), elements: stacked([
      picture(photo, { x: fill.x, y: fill.y, w: fill.w, h: FROM_MM + BLEED_MM }),
      titled(title, theme.title, ink, { x: FRONT + 14, y: FROM_MM + 8, w: PAGE_WIDTH_MM - 26, h: PAGE_HEIGHT_MM - FROM_MM - 18 }, "left"),
    ]) };
  }
  const EDGE_MM = 10;
  const frames = photo ? inRows([photo], { x: FRONT + 34, y: 92, w: PAGE_WIDTH_MM - 68, h: 84 }, 0) : [];
  // Without its photo the white under it goes too.
  const groupId = newId();
  return { paper: plain(paper), elements: stacked([
    shapePart("rect", ink, { x: FRONT + EDGE_MM, y: EDGE_MM, w: PAGE_WIDTH_MM - EDGE_MM * 2, h: PAGE_HEIGHT_MM - EDGE_MM * 2 }, { lineMm: 0.4 }),
    titled(title, theme.title, ink, { x: FRONT + 24, y: photo ? 30 : 60, w: PAGE_WIDTH_MM - 48, h: 50 }, "center", "middle"),
    ...frames.flatMap((frame) => [shapePart("rect", "#ffffff", { x: frame.x - 2.5, y: frame.y - 2.5, w: frame.w + 5, h: frame.h + 5 }, { groupId }), picture(photo!, frame, { groupId })]),
  ]) };
}

/** Whether somebody made the cover of the album their own; a new album has this one. */
export const isOwnLook = ({ color, style }: AlbumLook) => style !== "classic" || color !== "cobalt";

/** How many photos the look of an album has places for. */
export const coverPlaces = ({ style, layout }: AlbumLook) => (style === "classic" || (style === "custom" && layout?.photo === "none") ? 0 : style === "collage" ? 4 : 1);

/**
 * The cover of the album as a first cover of a book: the same colour, title and design,
 * drawn with ordinary parts. From here on the two have nothing to do with each other.
 */
export function albumCover(title: string, look: AlbumLook, chosen: PagePhoto[], /** The letters of the pages inside. */ inside?: Letters): Cover {
  const { paper, ink } = COVER_COLORS[look.color];
  const photos = chosen.slice(0, coverPlaces(look));
  const unit = PAGE_WIDTH_MM / 100;
  const length = [...title].length;
  // Sizes as in components/book-cover, where they are parts of the width.
  const fontId = inside?.fontId ?? "pretendard-bold";
  // Handwriting is small for its size.
  const share = fontId === "nanum-pen" ? 1.35 : 1;
  const letters: Letters = { fontId, sizePt: Math.round((length <= 12 ? 12 : length <= 24 ? 10 : 8) * unit * share * 2.8346 * 10) / 10, lineHeight: 1.22 };
  const area = { x: FRONT + 12 * unit, y: 12.5 * unit, w: 76 * unit, h: PAGE_HEIGHT_MM - 25 * unit };
  const align = look.style === "polaroid" || look.layout?.align === "center" ? "center" : "left";
  const style = photos.length ? look.style : "classic";
  const layout = look.style === "custom" ? look.layout : null;
  const at = layout?.title ?? (style === "full" ? "bottom" : "top");
  const cover = (...elements: PageElement[]): Cover => ({ paper: plain(paper), elements: stacked(elements) });

  if (style === "full" || (style === "custom" && layout?.photo === "full")) {
    const box = { ...area, x: area.x + 3 * unit, w: area.w - 3 * unit };
    // What the letters stand on is darkened, or they could not be read on a light photo.
    const words = titled(title, letters, "#ffffff", box, align, at);
    const shade = { x: FRONT, y: Math.max(-BLEED_MM, words.y - 12), w: PAGE_WIDTH_MM + BLEED_MM, h: words.h + 24 };
    if (at === "top") [shade.h, shade.y] = [shade.y + shade.h + BLEED_MM, -BLEED_MM];
    if (at === "bottom") shade.h = PAGE_HEIGHT_MM + BLEED_MM - shade.y;
    return cover(picture(photos[0], pageFill(1)), shapePart("rect", "#000000", shade, { opacity: 0.45 }), words);
  }
  if (style === "photo") {
    const words = titled(title, letters, ink, { ...area, h: 60 }, align);
    const top = words.y + words.h + 6 * unit;
    return cover(words, picture(photos[0], { x: roundMm(area.x), y: roundMm(top), w: roundMm(area.w), h: roundMm(area.y + area.h - top) }));
  }
  if (style === "polaroid") {
    const [w, h, rotation] = [68 * unit, 84 * unit, -3];
    const centre = { x: area.x + area.w / 2, y: area.y + h / 2 };
    const inside = { w: w - 8 * unit, h: h - 17 * unit };
    const moved = rotate(0, 4 * unit + inside.h / 2 - h / 2, rotation);
    const groupId = newId();
    return cover(
      shapePart("rect", "#ffffff", { x: centre.x - w / 2, y: centre.y - h / 2, w, h }, { rotation, groupId }),
      picture(photos[0], { x: roundMm(centre.x + moved.x - inside.w / 2), y: roundMm(centre.y + moved.y - inside.h / 2), w: roundMm(inside.w), h: roundMm(inside.h) }, { rotation, groupId }),
      titled(title, letters, ink, { ...area, y: area.y + h + 6 * unit, h: area.h - h - 6 * unit }, align, "middle"),
    );
  }
  if (style === "collage") {
    const words = titled(title, letters, ink, { ...area, h: 60 }, align, "bottom");
    const y = roundMm(PAGE_HEIGHT_MM - 9 * unit - words.h);
    const fill = pageFill(1);
    const box = { x: fill.x, y: fill.y, w: fill.w, h: y - 7 * unit - fill.y };
    const GAP_MM = 1.5 * unit;
    const [half, high] = [(box.w - GAP_MM) / 2, (box.h - GAP_MM) / 2];
    const right = box.x + half + GAP_MM;
    const lower = box.y + high + GAP_MM;
    const places: Box[] = photos.length === 1 ? [box]
      : photos.length === 2 ? [{ ...box, h: high }, { ...box, y: lower, h: high }]
      : photos.length === 3 ? [{ ...box, h: high * 1.2 }, { x: box.x, y: box.y + high * 1.2 + GAP_MM, w: half, h: high * 0.8 }, { x: right, y: box.y + high * 1.2 + GAP_MM, w: half, h: high * 0.8 }]
      : [{ ...box, w: half, h: high }, { ...box, x: right, w: half, h: high }, { ...box, y: lower, w: half, h: high }, { x: right, y: lower, w: half, h: high }];
    return cover(...places.map((place, i) => picture(photos[i], { x: roundMm(place.x), y: roundMm(place.y), w: roundMm(place.w), h: roundMm(place.h) })), { ...words, y });
  }
  if (style === "custom" && layout && photos.length) {
    const circle = layout.photo === "circle";
    const words = titled(title, letters, ink, { ...area, h: area.h - 64 * unit }, align);
    const high = circle ? 56 * unit : at === "middle" ? 50 * unit : area.h - words.h - 6 * unit;
    const gap = 5 * unit;
    const block = words.h + gap + high;
    const top = circle || at === "middle" ? area.y + (area.h - block) / 2 : area.y;
    const wide = circle ? high : area.w;
    const x = align === "center" ? area.x + (area.w - wide) / 2 : area.x;
    // The title goes over the photo only when it is at the top.
    const photoTop = at === "top" ? (circle ? top : area.y) + words.h + gap : top;
    return cover(
      { ...words, y: roundMm(at === "top" ? photoTop - gap - words.h : photoTop + high + gap) },
      picture(photos[0], { x: roundMm(x), y: roundMm(photoTop), w: roundMm(wide), h: roundMm(high) }, circle ? { radiusMm: roundMm(high / 2) } : {}),
    );
  }
  return cover(titled(title, letters, ink, area, align, at));
}

