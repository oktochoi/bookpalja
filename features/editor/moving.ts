import { z } from "zod";
import type { PageElement } from "@/lib/print/page-schema";
import { type Assets, withFrame } from "./element-ops";

const mm = z.number().min(-2000).max(2000);
const share = z.number().min(0).max(1);
/** Where something is while it is being dragged. Only its place and shape: no words, no photos. */
const movingPart = z.object({
  id: z.string().max(64),
  x: mm,
  y: mm,
  w: z.number().min(0.1).max(2000),
  h: z.number().min(0.1).max(2000),
  rotation: z.number().min(-360).max(360),
  crop: z.object({ x: share, y: share, w: share.min(0.001), h: share.min(0.001) }).optional(),
  sizePt: z.number().min(1).max(400).optional(),
});
const MOST = 30;
export const movingSchema = z.array(movingPart).max(MOST);
export type Moving = z.infer<typeof movingSchema>;

/** With very many at once the message would be too long; those are seen once they are stored. */
export const movingOf = (elements: PageElement[]): Moving =>
  elements.length > MOST ? [] : elements.map(({ id, x, y, w, h, rotation, ...rest }) => ({
    id, x, y, w, h, rotation, ...(rest.type === "image" && { crop: rest.crop }), ...(rest.type === "text" && { sizePt: rest.sizePt }),
  }));

/** The elements as others are moving them right now. For the screen only; the book stays as it is. */
export function withMoving(elements: PageElement[], moving: Moving, assets: Assets): PageElement[] {
  if (!moving.length) return elements;
  const byId = new Map(moving.map((part) => [part.id, part]));
  return elements.map((element) => {
    const part = byId.get(element.id);
    if (!part) return element;
    const { x, y, w, h, rotation, crop, sizePt } = part;
    const next = withFrame(element, { x, y, w, h, rotation }, assets);
    if (next.type === "image" && crop) return { ...next, crop };
    if (next.type === "text" && sizePt) return { ...next, sizePt };
    return next;
  });
}
