import { z } from "zod";
import { FONT_IDS } from "./fonts";
import { DESIGN_IDS, frameRing } from "./materials";
import { BLEED_MM, PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from "./paper";

export { BLEED_MM, PAGE_HEIGHT_MM, PAGE_WIDTH_MM };
/** Of books as a whole. Which file a font id means never changes; see fonts.ts. */
export const FONT_VERSION = "pretendard-1.3.9";

const mm = z.number().min(-1000).max(1000);
const sizeMm = z.number().positive().max(1000);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const frame = {
  id: z.string().min(1).max(64),
  x: mm,
  y: mm,
  w: sizeMm,
  h: sizeMm,
  /** Degrees clockwise around the centre of the frame. */
  rotation: z.number().min(-360).max(360),
  zIndex: z.number().int(),
  // Later additions; books made before have none of them. See PART_DEFAULTS.
  /** Stays where and as it is until unlocked. */
  locked: z.boolean().optional(),
  /** Parts with the same one are selected and moved together. */
  groupId: z.string().min(1).max(64).nullable().optional(),
  opacity: z.number().min(0).max(1).optional(),
};
/**
 * What a missing property means. A value that is taken back is sent as its default,
 * since a property that is simply gone would not arrive in JSON.
 */
export const PART_DEFAULTS: Record<string, unknown> = {
  locked: false, groupId: null, opacity: 1, borderMm: 0, footMm: 0, borderColor: "#ffffff", radiusMm: 0, letterSpacing: 0,
};

const EPSILON = 1e-6;
/** Fraction (0..1) of the upright source image that fills the frame. */
export const cropSchema = z
  .strictObject({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    w: z.number().positive().max(1),
    h: z.number().positive().max(1),
  })
  .refine((c) => c.x + c.w <= 1 + EPSILON && c.y + c.h <= 1 + EPSILON, {
    message: "crop must stay inside the image",
  });

export const imageElementSchema = z.strictObject({
  type: z.literal("image"),
  ...frame,
  assetId: z.uuid(),
  crop: cropSchema,
  /** Drawn inside the frame, over the edge of the photo. */
  borderMm: z.number().min(0).max(30).optional(),
  borderColor: color.optional(),
  /** More border at the bottom, as on an instant photo. */
  footMm: z.number().min(0).max(60).optional(),
  /** Of the corners. */
  radiusMm: z.number().min(0).max(200).optional(),
});

export const textElementSchema = z.strictObject({
  type: z.literal("text"),
  ...frame,
  text: z.string().max(5000),
  /** The memory these words came from, so they leave the book when consent does. */
  memoryId: z.uuid().optional(),
  fontId: z.enum(FONT_IDS),
  sizePt: z.number().min(4).max(200),
  /** Multiple of sizePt. */
  lineHeight: z.number().min(0.8).max(4),
  color,
  align: z.enum(["left", "center", "right"]),
  /** Extra room between letters, as a multiple of sizePt. */
  letterSpacing: z.number().min(-0.2).max(2).optional(),
});

export const strokeElementSchema = z.strictObject({
  type: z.literal("stroke"),
  ...frame,
  /** [x, y, pressure 0..1]; x/y are mm relative to the frame's top-left. */
  points: z
    .array(z.tuple([mm, mm, z.number().min(0).max(1)]))
    .min(1)
    .max(20000),
  /** "simulated" derives width from speed, for mouse and finger input. */
  pressureSource: z.enum(["pen", "simulated"]),
  widthMm: z.number().positive().max(50),
  color,
});

/** Shapes, lines, tape, stickers, stamps and paper; see materials.ts. */
export const shapeElementSchema = z.strictObject({
  type: z.literal("shape"),
  ...frame,
  design: z.enum(DESIGN_IDS),
  color,
  /** 0 fills a shape instead. */
  lineMm: z.number().min(0).max(20),
});

export const pageElementSchema = z.discriminatedUnion("type", [imageElementSchema, textElementSchema, strokeElementSchema, shapeElementSchema]);

export const elementsSchema = z
  .array(pageElementSchema)
  .max(500)
  .refine((els) => new Set(els.map((e) => e.id)).size === els.length, {
    message: "element ids must be unique",
  });

export const pageSchema = z.strictObject({
  schemaVersion: z.literal(1),
  page: z.strictObject({
    widthMm: z.literal(PAGE_WIDTH_MM),
    heightMm: z.literal(PAGE_HEIGHT_MM),
    bleedMm: z.literal(BLEED_MM),
  }),
  fontVersion: z.literal(FONT_VERSION),
  elements: elementsSchema,
});

export type Crop = z.infer<typeof cropSchema>;
export type ImageElement = z.infer<typeof imageElementSchema>;
export type TextElement = z.infer<typeof textElementSchema>;
export type StrokeElement = z.infer<typeof strokeElementSchema>;
export type ShapeElement = z.infer<typeof shapeElementSchema>;
export type PageElement = ImageElement | TextElement | StrokeElement | ShapeElement;
export type PageDocument = z.infer<typeof pageSchema>;

/** The border and corners of a photo as they fit into its frame. */
export function photoEdge({ w, h, borderMm = 0, footMm = 0, radiusMm = 0, borderColor = "#ffffff" }: ImageElement) {
  const most = Math.min(w, h) / 2;
  const border = Math.min(borderMm, most);
  const radius = Math.min(radiusMm, most);
  const foot = Math.min(footMm, h - border * 2);
  return { radius, color: borderColor, ring: border || foot ? frameRing(w, h, border, foot, radius) : null };
}

/** Paint order: zIndex, then array order for ties. */
export function paintOrder(elements: PageElement[]): PageElement[] {
  return [...elements].sort((a, b) => a.zIndex - b.zIndex);
}
