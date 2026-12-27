// Temporary local storage for the PoC. Stage 3-4 replaces it with Supabase
// Postgres, private Storage and RLS; nothing here checks who is asking.
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { type BookDocument, bookSchema, createBook, upgradeBook } from "@/lib/print/book";
import type { AssetInfo } from "@/features/editor/element-ops";
import { PAGE_WIDTH_MM, pageSchema } from "@/lib/print/page-schema";

export type SavedBook = { revision: number; document: BookDocument };

const savedBookSchema = z.object({ revision: z.number().int(), document: z.preprocess(upgradeBook, bookSchema) });
const isAssetId = (id: string) => z.uuid().safeParse(id).success;

// Without the ignore hint the build would bundle the whole project, local photos included.
const root = () =>
  path.resolve(/*turbopackIgnore: true*/ process.env.LAB_DATA_DIR ?? ".poc-data/lab");
const bookPath = () => path.join(root(), "book.json");
/** Left by the earlier single-page PoC. */
const oldPagePath = () => path.join(root(), "page.json");
const assetPath = (id: string) => path.join(root(), "assets", `${id}.jpg`);

export async function saveAsset(data: Buffer): Promise<string> {
  const id = randomUUID();
  mkdirSync(path.dirname(assetPath(id)), { recursive: true });
  await writeFile(assetPath(id), data);
  return id;
}

/** null for unknown or malformed ids, so a path can never escape the folder. */
export async function readAsset(id: string): Promise<Buffer | null> {
  return isAssetId(id) && existsSync(assetPath(id)) ? readFile(assetPath(id)) : null;
}

export function readBook(): SavedBook | null {
  if (!existsSync(bookPath())) return null;
  return savedBookSchema.parse(JSON.parse(readFileSync(bookPath(), "utf8")));
}

/** A new eight-page book; page 3 reuses the page made in the earlier PoC, if any. */
export function starterBook(): BookDocument {
  const book = createBook(8);
  if (!existsSync(oldPagePath())) return book;
  const old = z
    .object({ document: pageSchema })
    .safeParse(JSON.parse(readFileSync(oldPagePath(), "utf8")));
  if (old.success) {
    book.spreads[1].elements = old.data.document.elements.map((el) => {
      const x = el.x + PAGE_WIDTH_MM;
      if (el.type !== "image" || el.rotation !== 0 || el.x >= 0) return { ...el, x };
      // The old inner bleed would now cover part of page 2, so trim it at the fold.
      const cut = -el.x / el.w;
      const crop = { ...el.crop, x: el.crop.x + el.crop.w * cut, w: el.crop.w * (1 - cut) };
      return { ...el, x: PAGE_WIDTH_MM, w: el.w + el.x, crop };
    });
  }
  return book;
}

/** Returns null when someone saved in between. Synchronous, so check and write cannot interleave. */
export function writeBook(document: BookDocument, expectedRevision: number): number | null {
  const current = readBook()?.revision ?? 0;
  if (current !== expectedRevision) return null;
  const revision = current + 1;
  mkdirSync(root(), { recursive: true });
  const temporary = `${bookPath()}.tmp`;
  writeFileSync(temporary, JSON.stringify({ revision, document }));
  renameSync(temporary, bookPath());
  return revision;
}

export async function readAssetInfo(document: BookDocument): Promise<Record<string, AssetInfo>> {
  const info: Record<string, AssetInfo> = {};
  for (const element of document.spreads.flatMap((s) => s.elements)) {
    if (element.type !== "image" || info[element.assetId]) continue;
    const data = await readAsset(element.assetId);
    if (!data) continue;
    const { width, height } = await sharp(data).metadata();
    info[element.assetId] = { width, height };
  }
  return info;
}
