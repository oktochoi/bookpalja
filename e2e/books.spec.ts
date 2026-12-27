import { readFileSync } from "node:fs";
import { type Page, expect, test } from "@playwright/test";
import { createAlbum, file, jpeg, signUp, someoneElse } from "./accounts";

const items = (page: Page) => page.getByTestId("book-canvas").locator("[data-element-id]");
const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true });
const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: /^저장됨$/ })).toBeVisible();

async function write(page: Page, album: string, colors: string[], caption: string, day: string, choose?: () => Promise<void>) {
  await page.goto(`${album}/memories/new`);
  if (colors.length) await page.locator('input[type="file"]').setInputFiles(await Promise.all(colors.map(async (color, i) => file(`${i}.jpg`, await jpeg(900, 1200, color)))));
  await expect(page.getByAltText(/고른 사진/)).toHaveCount(colors.length);
  await page.getByLabel("그때 어떤 일이 있었나요?").fill(caption);
  await page.getByLabel("날짜 (선택)").fill(day);
  await choose?.();
  await page.getByText("기록 남기기").click();
  await expect(page).toHaveURL(album);
}
async function pdf(page: Page, name: string) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name }).filter({ visible: true }).click()]);
  return readFileSync((await download.path())!);
}
const tool = (page: Page, name: string) => page.getByRole("toolbar").getByRole("button", { name }).click();
/** From the album: a photo, or the words or date of a memory. */
async function put(page: Page, what: { photo: number } | { words: string; date?: boolean }) {
  await tool(page, "사진");
  const dialog = page.getByRole("dialog", { name: "앨범에서 가져오기" });
  if ("photo" in what) return dialog.getByRole("button", { name: new RegExp(`^사진 ${what.photo} 넣기`) }).click();
  await dialog.getByRole("button", { name: "앨범 글·날짜" }).click();
  await dialog.getByRole("listitem").filter({ hasText: what.words }).getByRole("button", { name: what.date ? "날짜 넣기" : "글 넣기" }).click();
}
async function makeBook(page: Page, album: string, title: string) {
  await page.goto(`${album}/books/new`);
  await page.getByLabel("책 제목").fill(title);
  await page.getByRole("button", { name: "책 만들기" }).click();
  await expect(page.getByTestId("book-canvas")).toBeVisible();
  return page.url();
}

test("an album becomes a book that saves itself and turns into a PDF", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 이야기");
  await write(page, album, ["#c0392b"], "첫눈 오던 날", "2026-12-18");
  await write(page, album, ["#3248be", "#f4c86b"], "바다", "2026-12-20");
  await write(page, album, [], "편지", "2026-12-21");

  await page.getByRole("link", { name: "책 만들기" }).filter({ visible: true }).click();
  await expect(page.getByLabel("책 제목")).toHaveValue("겨울 이야기");
  await page.getByLabel("책 제목").fill("우리의 겨울");
  await page.getByRole("button", { name: "책 만들기" }).click();
  await expect(page.getByRole("heading", { name: "우리의 겨울" })).toBeVisible();
  // Nothing but the title is put in for them, and that can go too.
  await expect(page.getByTestId("book-canvas")).toBeVisible();
  await expect(items(page)).toHaveCount(0);
  await expect(page.getByText("빈 종이예요.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "뒤표지–앞표지" }).click();
  await expect(items(page)).toHaveText("우리의 겨울");
  await page.getByRole("button", { name: "뒤로 넘기기" }).click();
  await expect(page.getByRole("status")).toHaveText("저장됨");
  const address = page.url();

  // Photos, words and dates come one by one, each a thing of its own.
  await put(page, { photo: 1 });
  await put(page, { words: "바다" });
  await put(page, { words: "바다", date: true });
  await expect(items(page)).toHaveCount(3);
  await page.keyboard.press("Delete"); // the date, still selected
  await expect(items(page)).toHaveCount(2);
  await items(page).filter({ hasText: "바다" }).focus();
  await page.keyboard.press("Enter");
  await page.getByLabel("글 내용").fill("바다, 고쳐 쓴 말");
  await expect(page.getByRole("status")).toHaveText("저장하지 않은 변경이 있어요");
  await saved(page);
  await page.keyboard.press("Escape");
  const source = () => items(page).locator("image").getAttribute("href");
  const first = await source();
  await page.locator('[data-element-type="image"]').focus();
  await page.getByRole("button", { name: "사진 바꾸기" }).click();
  await page.getByRole("dialog", { name: "사진 바꾸기" }).getByRole("button", { name: /^사진 2 넣기/ }).click();
  expect(await source()).not.toBe(first);
  await put(page, { photo: 3 });
  await expect(items(page)).toHaveCount(3);
  // Leaving at once still keeps the photo.
  await page.getByRole("link", { name: "앨범으로" }).click();
  await expect(page).toHaveURL(album);
  await page.getByRole("link", { name: /우리의 겨울/ }).filter({ visible: true }).click();
  await expect(items(page).filter({ visible: true })).toHaveCount(3);
  await page.reload();
  await expect(items(page)).toHaveCount(3);
  await expect(page.getByTestId("book-canvas").getByText("바다, 고쳐 쓴 말")).toBeVisible();

  const digital = await pdf(page, "디지털 PDF");
  expect(digital.subarray(0, 5).toString()).toBe("%PDF-");
  expect(digital.toString("latin1").match(/\/Type \/Page\b/g)).toHaveLength(8);
  expect((await pdf(page, "인쇄 후보 PDF")).toString("latin1")).toContain("TrimBox");

  await page.goto("/library");
  await expect(page.getByRole("link", { name: /우리의 겨울/ })).toBeVisible();

  // Somebody else gets nothing, whichever way they ask.
  const stranger = await someoneElse(browser);
  const id = address.split("/").at(-2)!;
  expect((await stranger.request.put(`http://localhost:3100/api/books/${id}`, { data: {} })).status()).toBe(401);
  await signUp(stranger, "손님");
  await stranger.goto(address);
  await expect(stranger.getByText("이 책을 볼 수 없어요.")).toBeVisible();
  const document = { schemaVersion: 2, fontVersion: "pretendard-1.3.9", pageCount: 4, spreads: [{ elements: [] }, { elements: [] }] };
  expect((await stranger.request.put(`/api/books/${id}`, { data: { expectedRevision: 1, document } })).status()).toBe(404);
  expect((await stranger.request.post(`/api/books/${id}/pdf`, { data: { format: "digital", document } })).status()).toBe(404);
  await stranger.context().close();

  await page.goto(address);
  await page.getByRole("button", { name: "이 책 지우기" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "지우기", exact: true }).click();
  await expect(page).toHaveURL(album);
  await expect(visible(page, "모은 사진과 글을 A5 책으로 묶어 보세요.")).toBeVisible();
});

test("two windows do not overwrite each other's book", async ({ page, context }) => {
  await signUp(page, "두 창");
  const album = await createAlbum(page, "충돌");
  await write(page, album, [], "편지", "2026-12-18");
  const address = await makeBook(page, album, "한 권");
  const other = await context.newPage();
  await other.goto(address);
  await expect(other.getByTestId("book-canvas")).toBeVisible();
  await put(page, { words: "편지" });
  await saved(page);
  await put(other, { words: "편지" });
  await expect(other.getByText("다른 창에서 먼저 저장했어요.", { exact: false })).toBeVisible();
  await expect(other.getByRole("button", { name: "저장", exact: true })).toBeDisabled();
});

test("friends join by link, share memories, and leave the book when they say so", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "여름 동아리");
  await write(page, album, ["#3248be"], "나만 보던 기록", "2026-08-01");

  await page.getByRole("link", { name: "친구 초대" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();
  const link = await page.getByLabel("초대 링크").inputValue();
  expect(link).toMatch(/^http:\/\/localhost:3100\/invite\/[0-9a-f]{64}$/);

  // The link leads through signing up and back.
  const friend = await someoneElse(browser);
  await friend.goto(link);
  await expect(friend.getByText("옥토님이 앨범에 초대했어요.")).toBeVisible();
  await expect(friend.getByText("나만 보던 기록")).toHaveCount(0);
  await signUp(friend, "하린", (await friend.getByRole("link", { name: "가입하고 참여하기" }).getAttribute("href"))!);
  await expect(friend).toHaveURL(link);
  await friend.getByRole("button", { name: "참여 요청하기" }).click();
  await expect(friend.getByRole("heading", { name: "참여를 요청했어요." })).toBeVisible();
  await friend.goto(album);
  await expect(friend.getByText("이 앨범을 볼 수 없어요.")).toBeVisible();
  await friend.goto("/library");
  await expect(friend.getByText("승인을 기다리는 앨범: 여름 동아리")).toBeVisible();

  await page.goto(album);
  await page.getByRole("link", { name: "참여 요청이 1개 있어요" }).click();
  await page.getByRole("button", { name: "하린 승인" }).click();
  await expect(visible(page, "앨범을 보는 사람 2")).toBeVisible();

  // Nothing written before is shown until its author says so.
  await friend.goto(album);
  await expect(friend.getByRole("heading", { level: 1, name: "여름 동아리" })).toBeVisible();
  await expect(friend.getByRole("article")).toHaveCount(0);
  await page.getByRole("button", { name: "모두 함께 보기로 바꾸기" }).click();
  await expect(visible(page, "나만 보기로 둔 내 기록이 있어요")).toHaveCount(0);
  await friend.reload();
  await expect(friend.getByRole("article")).toContainText("나만 보던 기록");
  await expect.poll(() => friend.getByRole("article").locator("img").evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(friend.getByRole("link", { name: "책 만들기" })).toHaveCount(0);

  // With friends around, who can see it has to be chosen.
  await friend.goto(`${album}/memories/new`);
  await friend.getByLabel("그때 어떤 일이 있었나요?").fill("고르지 않음");
  await friend.getByText("기록 남기기").click();
  await expect(friend.getByText("누가 볼 수 있는지 골라 주세요.")).toBeVisible();
  await write(friend, album, ["#c0392b"], "하린의 사진", "2026-08-02", async () => {
    await friend.getByText("함께 보기", { exact: true }).click();
    await friend.getByLabel("디지털 책에 담아도 좋아요.").check();
  });
  await write(friend, album, [], "하린의 비밀", "2026-08-03", () => friend.getByText("나만 보기", { exact: true }).click());

  await page.goto(album);
  await expect(page.getByRole("article")).toHaveCount(2);
  await expect(page.getByText("하린의 비밀")).toHaveCount(0);
  await page.getByRole("link", { name: "2026년 8월 2일 (일) 기록 보기" }).click();
  await expect(visible(page, "하린의 사진")).toBeVisible();
  await expect(page.getByRole("button", { name: "수정하기" }).filter({ visible: true })).toHaveCount(0);

  const address = await makeBook(page, album, "우리 여름");
  await put(page, { photo: 2 });
  await put(page, { words: "하린의 사진" });
  await put(page, { words: "하린의 사진", date: true });
  await expect(page.getByTestId("book-canvas").getByText("하린의 사진")).toBeVisible();
  await saved(page);
  await pdf(page, "디지털 PDF");
  await page.getByRole("button", { name: "인쇄 후보 PDF" }).filter({ visible: true }).click();
  await expect(page.getByText("친구가 인쇄에는 동의하지 않은 사진이나 글이 있어요.", { exact: false })).toBeVisible();

  await friend.goto(album);
  await friend.getByRole("link", { name: "2026년 8월 2일 (일) 기록 보기" }).click();
  await friend.getByRole("button", { name: "수정하기" }).click();
  await friend.getByLabel("디지털 책에 담아도 좋아요.").uncheck();
  await friend.getByRole("button", { name: "저장" }).click();
  await expect(visible(friend, "책에 담기: 동의 안 함")).toBeVisible();
  // Also for a book that is already open.
  await page.getByRole("button", { name: "디지털 PDF" }).filter({ visible: true }).click();
  await expect(page.getByText("더 이상 책에 쓸 수 없는 사진이나 글이 있어요.", { exact: false })).toBeVisible();
  await page.goto(address);
  await expect(page.getByText("동의가 거두어진 부분 3개가 빠졌어요.", { exact: false })).toBeVisible();
  await expect(page.getByTestId("book-canvas").getByText("하린의 사진")).toHaveCount(0);

  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "하린 내보내기" }).click();
  await page.getByRole("button", { name: "내보내기", exact: true }).filter({ visible: true }).last().click();
  await expect(visible(page, "앨범을 보는 사람 1")).toBeVisible();
  await friend.goto(album);
  await expect(friend.getByText("이 앨범을 볼 수 없어요.")).toBeVisible();
  await friend.goto(link);
  await expect(friend.getByText("이 링크로는 참여할 수 없어요.")).toBeVisible();
  await page.getByRole("button", { name: "링크 끄기" }).click();
  await expect(page.getByRole("button", { name: "초대 링크 만들기" })).toBeVisible();
  await friend.reload();
  await expect(friend.getByText("쓸 수 없는 초대 링크예요.")).toBeVisible();
  await friend.context().close();
});

test("book and friend pages fit phone, tablet and PC", async ({ page }) => {
  test.slow();
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));
  await signUp(page, "가나다라마바사아자차카타파하가나다라마바");
  const album = await createAlbum(page, "띄어쓰기없는아주긴앨범이름".repeat(3));
  await write(page, album, ["#3248be"], "띄어쓰기없는긴글".repeat(20), "2026-08-01");
  const book = await makeBook(page, album, "띄어쓰기없는아주긴책이름이에요".repeat(2));
  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();
  const link = await page.getByLabel("초대 링크").inputValue();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of [album, `${album}/friends`, `${album}/books/new`, "/library", book, link]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBeLessThanOrEqual(width);
    }
  }
  expect(problems).toEqual([]);
});
