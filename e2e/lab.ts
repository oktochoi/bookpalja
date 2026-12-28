import { readFileSync } from "node:fs";
import { type Page, expect } from "@playwright/test";
import sharp from "sharp";
import type { BookDocument } from "../lib/print/book";

export const DATA = ".poc-data/e2e";
export const saved = () => JSON.parse(readFileSync(`${DATA}/book.json`, "utf8")) as { revision: number; document: BookDocument };
export const canvas = (page: Page) => page.getByTestId("book-canvas");
export const items = (page: Page) => canvas(page).locator("[data-element-id]");
export const setting = (page: Page, label: string | RegExp) => page.getByLabel(label).filter({ visible: true });

export async function photo(width: number, height: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#dfe6f5"/>
    <circle cx="${width * 0.3}" cy="${height * 0.45}" r="${height * 0.25}" fill="#3248be"/><rect x="${width * 0.6}" y="${height * 0.2}" width="${width * 0.2}" height="${height * 0.6}" fill="#c0392b"/></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 95 }).toBuffer();
}
export async function open(page: Page) {
  await page.goto("/lab/book-editor");
  await expect(canvas(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
/** Both pages at once, which phones do not begin with. */
export async function openBoth(page: Page) {
  await open(page);
  if (page.viewportSize()!.width < 768) await page.getByRole("button", { name: "펼침", exact: true }).click();
}
export async function addPhoto(page: Page, buffer: Buffer) {
  const count = await items(page).count();
  await page.locator('input[type="file"]').setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer });
  await expect(items(page)).toHaveCount(count + 1);
}
export async function save(page: Page) {
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("저장됨");
}
export const tool = (page: Page, name: string) => page.getByRole("toolbar").getByRole("button", { name, exact: true }).click();
/** Adds a text, types in it and stops typing, so that it can be moved. */
export async function addText(page: Page, text = "그때 어떤 일이 있었나요?") {
  await tool(page, "텍스트");
  await page.getByLabel("글 내용").fill(text);
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("글 내용")).toHaveCount(0);
}
/** Drags through points given in millimetres on the open spread; exactly there, unless it may hold on to lines. */
export async function drag(page: Page, points: [number, number][], keys: string[] = ["Alt"]) {
  const client = await canvas(page).evaluate((svg, all) => {
    const matrix = (svg as SVGSVGElement).getScreenCTM()!;
    return all.map(([x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform(matrix);
      return [p.x, p.y];
    });
  }, points);
  for (const key of keys) await page.keyboard.down(key);
  await page.mouse.move(client[0][0], client[0][1]);
  await page.mouse.down();
  for (const [x, y] of client.slice(1)) await page.mouse.move(x, y);
  await page.mouse.up();
  for (const key of keys) await page.keyboard.up(key);
}
/** Until photos and words are really there to be photographed. `document.fonts.ready` alone may answer before a font is asked for. */
export const allDrawn = (page: Page) =>
  expect.poll(() => page.evaluate(async () => {
    const photos = [...document.querySelectorAll<SVGImageElement>("svg image")].map((el) => {
      const photo = new Image();
      photo.src = el.href.baseVal;
      return photo.decode();
    });
    if ((await Promise.allSettled([document.fonts.ready, ...photos])).some(({ status }) => status === "rejected")) return false;
    return [...document.querySelectorAll<HTMLElement>("svg text, textarea[aria-label='글 내용']")].every((el) =>
      document.fonts.check(`16px ${getComputedStyle(el).fontFamily}`, (el as HTMLTextAreaElement).value ?? el.textContent));
  }), { timeout: 15_000 }).toBe(true);
