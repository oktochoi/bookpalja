import { type Page, expect } from "@playwright/test";
import { FAKE, file, jpeg } from "./accounts";

export const items = (page: Page) => page.getByTestId("book-canvas").locator("[data-element-id]");
export const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true });
export const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: /^저장됨$/ })).toBeVisible();

export async function write(page: Page, album: string, colors: string[], caption: string, day: string, choose?: () => Promise<void>) {
  await page.goto(`${album}/memories/new`);
  if (colors.length) await page.locator('input[type="file"][multiple]').setInputFiles(await Promise.all(colors.map(async (color, i) => file(`${i}.jpg`, await jpeg(900, 1200, color)))));
  await expect(page.getByAltText(/고른 사진/)).toHaveCount(colors.length);
  await page.getByLabel("그때 어떤 일이 있었나요?").fill(caption);
  await page.getByLabel("날짜 (선택)").fill(day);
  await choose?.();
  await page.getByRole("button", { name: "기록 남기기" }).click();
  await expect(page).toHaveURL(album);
}
/** Makes a memory one from before albums were shared as a whole. */
export const old = (page: Page, caption: string, visibility: "private" | "members") => page.request.get(`${FAKE}/test/old?${new URLSearchParams({ caption, visibility })}`);
/** Makes a memory one from when printing was asked for, and was not allowed. */
export const unprinted = (page: Page, caption: string) => page.request.get(`${FAKE}/test/unprinted?${new URLSearchParams({ caption })}`);
/** The same for showing it in gifts. */
export const ungiven = (page: Page, caption: string) => page.request.get(`${FAKE}/test/ungiven?${new URLSearchParams({ caption })}`);
export async function fillOrder(page: Page, quantity = "2") {
  // Books in tests are mostly empty, which is told first.
  await page.getByRole("button", { name: "주소 적기" }).or(page.getByLabel("몇 권")).first().waitFor();
  const go = page.getByRole("button", { name: "주소 적기" });
  if (await go.count()) await go.click();
  await page.getByLabel("몇 권").fill(quantity);
  await page.getByLabel("받는 사람").fill("김하린");
  await page.getByLabel("연락처").fill("010-1234-5678");
  await page.getByLabel("우편번호").fill("37554");
  await page.getByLabel("주소", { exact: true }).fill("포항시 북구 어딘가로 1");
  await page.getByLabel("위 내용에 동의해요.").check();
  const priced = page.getByLabel(/제작을 시작한 뒤에는 취소할 수 없는/);
  if (await priced.count()) await priced.check();
}
export const submit = (page: Page) => page.getByRole("button", { name: /^주문 신청하기$|원 주문하기$/ }).click();
/** Closes the editor's own menu as well, once something in it is pressed. */
export async function menu(page: Page, name: string) {
  await page.getByRole("button", { name: "더보기" }).click();
  await page.getByRole("menuitem", { name }).click();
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
  await page.getByRole("button", { name: "자유롭게 만들기" }).click();
  await page.getByLabel("책 제목").fill(title);
  await page.getByRole("button", { name: "책 만들기", exact: true }).click();
  await expect(page.getByTestId("book-canvas")).toBeVisible();
  return page.url();
}
/** Ordering is in the "⋯" of a book on a shelf. */
export async function orderFromShelf(page: Page, title: string) {
  await page.getByRole("button", { name: `${title} 관리` }).click();
  await page.getByRole("menuitem", { name: "종이책 주문" }).click();
}
