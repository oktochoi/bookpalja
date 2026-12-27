import { readFileSync } from "node:fs";
import { type Page, expect } from "@playwright/test";
import { file, jpeg } from "./accounts";

export const items = (page: Page) => page.getByTestId("book-canvas").locator("[data-element-id]");
export const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true });
export const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: /^(모든 변경사항 )?저장됨$/ })).toBeVisible();

export async function write(page: Page, album: string, colors: string[], caption: string, day: string, choose?: () => Promise<void>) {
  await page.goto(`${album}/memories/new`);
  if (colors.length) await page.locator('input[type="file"]').setInputFiles(await Promise.all(colors.map(async (color, i) => file(`${i}.jpg`, await jpeg(900, 1200, color)))));
  await expect(page.getByAltText(/고른 사진/)).toHaveCount(colors.length);
  await page.getByLabel("그때 어떤 일이 있었나요?").fill(caption);
  await page.getByLabel("날짜 (선택)").fill(day);
  await choose?.();
  await page.getByText("기록 남기기").click();
  await expect(page).toHaveURL(album);
}
export async function pdf(page: Page, name: string) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name }).filter({ visible: true }).click()]);
  return readFileSync((await download.path())!);
}
export const tool = (page: Page, name: string) => page.getByRole("toolbar").getByRole("button", { name }).click();
/** From the album: a photo, or the words or date of a memory. */
export async function put(page: Page, what: { photo: number } | { words: string; date?: boolean }) {
  await tool(page, "사진");
  const dialog = page.getByRole("dialog", { name: "앨범에서 가져오기" });
  if ("photo" in what) return dialog.getByRole("button", { name: new RegExp(`^사진 ${what.photo} 넣기`) }).click();
  await dialog.getByRole("button", { name: "앨범 글·날짜" }).click();
  await dialog.getByRole("listitem").filter({ hasText: what.words }).getByRole("button", { name: what.date ? "날짜 넣기" : "글 넣기" }).click();
}
export async function makeBook(page: Page, album: string, title: string) {
  await page.goto(`${album}/books/new`);
  await page.getByLabel("책 제목").fill(title);
  await page.getByRole("button", { name: "책 만들기" }).click();
  await expect(page.getByTestId("book-canvas")).toBeVisible();
  return page.url();
}
