import { z } from "zod";
import { type BookDocument, evenedOut } from "./book";
import { PART_DEFAULTS, type PageElement, imageElementSchema, pageElementSchema, shapeElementSchema, strokeElementSchema, textElementSchema } from "./page-schema";

/**
 * What one person changed, part by part, so that two people can work on a book
 * at once. The database merges these (change_book in the migrations); the same
 * steps are applied here to put unsent changes on top of what others did.
 */
const id = z.string().min(1).max(64);
const fixed = { id: true, type: true } as const;
const patchOf = <T extends PageElement["type"], S extends z.ZodType>(type: T, set: S) => z.strictObject({ do: z.literal("patch"), id, type: z.literal(type), set });
const stepSchema = z.union([
  z.strictObject({ do: z.literal("put"), spread: id, element: pageElementSchema }),
  patchOf("image", imageElementSchema.omit(fixed).partial()),
  patchOf("text", textElementSchema.omit({ ...fixed, memoryId: true }).partial()),
  patchOf("stroke", strokeElementSchema.omit(fixed).partial()),
  patchOf("shape", shapeElementSchema.omit(fixed).partial()),
  z.strictObject({ do: z.literal("remove"), id }),
  z.strictObject({ do: z.literal("add_spread"), id, after: id }),
  /** `ifBlank`: it was empty when taken out, so it stays if someone has put something in. */
  z.strictObject({ do: z.literal("remove_spread"), id, ifBlank: z.boolean() }),
  z.strictObject({ do: z.literal("move_spread"), id, after: id }),
]);
export const stepsSchema = z.array(stepSchema).max(5000);
export type Step = z.infer<typeof stepSchema>;

/** Properties that only make sense together, so they are always sent together. */
const TOGETHER: Record<PageElement["type"], string[][]> = {
  image: [["w", "h", "assetId", "crop"]],
  stroke: [["w", "h", "points"]],
  text: [],
  shape: [["w", "h", "design"]],
};

export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const [left, right] = [a, b] as Record<string, unknown>[];
  const keys = Object.keys(left).filter((key) => left[key] !== undefined);
  return keys.length === Object.keys(right).filter((key) => right[key] !== undefined).length && keys.every((key) => same(left[key], right[key]));
}

type Part = Record<string, unknown>;
const valueOf = (part: Part, name: string) => part[name] ?? PART_DEFAULTS[name];
const sameValue = (a: object, b: object, name: string) => same(valueOf(a as Part, name), valueOf(b as Part, name));
/** Whether two parts look the same, however much of it is left unsaid. */
const samePart = (a?: PageElement, b?: PageElement) =>
  a === b || (!!a && !!b && Object.keys({ ...a, ...b }).every((name) => sameValue(a, b, name)));
const sameParts = (a: PageElement[], b?: PageElement[]) => !!b && a.length === b.length && a.every((part, i) => samePart(part, b[i]));
/** Names of the properties that differ, with those that belong to them. */
function changed(from: PageElement, to: PageElement): string[] {
  const names = new Set(Object.keys({ ...from, ...to }).filter((name) => !sameValue(from, to, name)));
  for (const group of TOGETHER[to.type]) if (group.some((key) => names.has(key))) group.forEach((key) => names.add(key));
  return [...names];
}
const partsOf = (book: BookDocument) => new Map(book.spreads.flatMap((spread) => spread.elements.map((element) => [element.id, { element, spread: spread.id }] as const)));
const pick = (from: object, names: string[]) => Object.fromEntries(names.map((name) => [name, valueOf(from as Part, name)]));

/** The steps that lead from one version of a book to another. */
export function stepsBetween(from: BookDocument, to: BookDocument): Step[] {
  if (from === to) return [];
  const steps: Step[] = [];
  const [before, after] = [partsOf(from), partsOf(to)];
  const kept = new Set(to.spreads.map((spread) => spread.id));

  for (const [key, { element, spread }] of before) if (!after.has(key) && kept.has(spread)) steps.push({ do: "remove", id: element.id });
  const order = from.spreads.map((spread) => spread.id);
  to.spreads.forEach((spread, i) => {
    if (order.includes(spread.id)) return;
    const previous = to.spreads[Math.max(0, i - 1)].id;
    steps.push({ do: "add_spread", id: spread.id, after: previous });
    order.splice(order.indexOf(previous) + 1, 0, spread.id);
  });
  for (const { element, spread } of after.values()) {
    const old = before.get(element.id)?.element;
    if (old === element) continue;
    const names = old?.type === element.type ? changed(old, element) : null;
    if (!names || names.includes("memoryId")) steps.push({ do: "put", spread, element });
    else if (names.length) steps.push({ do: "patch", id: element.id, type: element.type, set: pick(element, names) } as Step);
  }
  for (const spread of from.spreads) {
    if (kept.has(spread.id)) continue;
    steps.push({ do: "remove_spread", id: spread.id, ifBlank: !spread.elements.length });
    order.splice(order.indexOf(spread.id), 1);
  }
  to.spreads.forEach((spread, i) => {
    if (order[i] === spread.id || i === 0) return;
    steps.push({ do: "move_spread", id: spread.id, after: order[i - 1] });
    order.splice(order.indexOf(spread.id), 1);
    order.splice(i, 0, spread.id);
  });
  return steps;
}

/**
 * Applies steps to a book that may have changed since they were made. With
 * `seen`, the book they started from, only what is still as it was there is
 * touched: undoing must not take back what somebody else did afterwards.
 * `skipped` counts what could not be done.
 */
export function applySteps(book: BookDocument, steps: Step[], seen?: BookDocument): { book: BookDocument; skipped: number } {
  if (!steps.length) return { book, skipped: 0 };
  let skipped = 0;
  const spreads = book.spreads.map((spread) => ({ ...spread }));
  const place = (key: string) => spreads.findIndex((spread) => spread.id === key);
  const seenParts = seen && partsOf(seen);
  for (const step of steps) {
    if (step.do === "put" || step.do === "patch" || step.do === "remove") {
      const key = step.do === "put" ? step.element.id : step.id;
      const holder = spreads.find((spread) => spread.elements.some((element) => element.id === key));
      const current = holder?.elements.find((element) => element.id === key);
      const expected = seenParts?.get(key)?.element;
      const swap = (next: PageElement) => { holder!.elements = holder!.elements.map((element) => (element.id === key ? next : element)); };
      if (step.do === "remove") {
        if (!holder) continue;
        if (seen && !samePart(current, expected)) skipped++;
        else holder.elements = holder.elements.filter((element) => element.id !== key);
      } else if (step.do === "put") {
        const target = spreads.find((spread) => spread.id === step.spread);
        if (current) swap(step.element);
        else if (target) target.elements = [...target.elements, step.element];
        else skipped++;
      } else if (!current || current.type !== step.type) skipped++;
      else {
        const names = Object.keys(step.set);
        const touched = expected ? names.filter((name) => !sameValue(current, expected, name)) : [];
        for (const name of [...touched]) for (const group of TOGETHER[current.type]) if (group.includes(name)) touched.push(...group);
        const free = names.filter((name) => !touched.includes(name));
        if (free.length < names.length) skipped++;
        if (free.length) swap({ ...current, ...pick(step.set, free) } as PageElement);
      }
      continue;
    }
    const at = place(step.id);
    if (step.do === "add_spread") {
      if (at >= 0) continue;
      const after = place(step.after);
      spreads.splice(after < 0 ? spreads.length : after + 1, 0, { id: step.id, elements: [] });
    } else if (step.do === "remove_spread") {
      if (at <= 0) continue;
      const { elements } = spreads[at];
      if (step.ifBlank && elements.length) skipped++;
      else if (seen && !sameParts(elements, seen.spreads.find((spread) => spread.id === step.id)?.elements)) skipped++;
      else spreads.splice(at, 1);
    } else {
      if (at <= 0 || place(step.after) < 0 || step.after === step.id) continue;
      const [moved] = spreads.splice(at, 1);
      spreads.splice(place(step.after) + 1, 0, moved);
    }
  }
  return { book: evenedOut({ ...book, spreads }), skipped };
}
