// Temporary local storage for the PoC. Stage 3-4 replaces it with Supabase
// Postgres, private Storage and RLS; nothing here checks who is asking.
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { type PageDocument, pageSchema } from "@/lib/print/page-schema";

export type AssetInfo = { width: number; height: number };
export type SavedPage = { revision: number; document: PageDocument };

const savedPageSchema = z.object({ revision: z.number().int(), document: pageSchema });
const isAssetId = (id: string) => z.uuid().safeParse(id).success;

// Without the ignore hint the build would bundle the whole project, local photos included.
const root = () =>
  path.resolve(/*turbopackIgnore: true*/ process.env.LAB_DATA_DIR ?? ".poc-data/lab");
const pagePath = () => path.join(root(), "page.json");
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

export function readPage(): SavedPage | null {
  if (!existsSync(pagePath())) return null;
  return savedPageSchema.parse(JSON.parse(readFileSync(pagePath(), "utf8")));
}

/** Returns null when someone saved in between. Synchronous, so check and write cannot interleave. */
export function writePage(document: PageDocument, expectedRevision: number): number | null {
  const current = readPage()?.revision ?? 0;
  if (current !== expectedRevision) return null;
  const revision = current + 1;
  mkdirSync(root(), { recursive: true });
  const temporary = `${pagePath()}.tmp`;
  writeFileSync(temporary, JSON.stringify({ revision, document }));
  renameSync(temporary, pagePath());
  return revision;
}

export async function readAssetInfo(document: PageDocument): Promise<Record<string, AssetInfo>> {
  const info: Record<string, AssetInfo> = {};
  for (const element of document.elements) {
    if (element.type !== "image" || info[element.assetId]) continue;
    const data = await readAsset(element.assetId);
    if (!data) continue;
    const { width, height } = await sharp(data).metadata();
    info[element.assetId] = { width, height };
  }
  return info;
}
