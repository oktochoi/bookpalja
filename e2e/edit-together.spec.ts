import { type Page, expect, test } from "@playwright/test";
import { FAKE, befriend, createAlbum, signUp } from "./accounts";
import { items, makeBook, put, saved, tool, visible, write } from "./book-steps";

const canvas = (page: Page) => page.getByTestId("book-canvas");
const part = (page: Page, text: string) => canvas(page).getByRole("button", { name: `글 ${text}` });
const place = async (page: Page, text: string) => (await part(page, text).getAttribute("transform"))!;
const stay = (page: Page) => page.evaluate(() => { (window as unknown as { stayed: boolean }).stayed = true; });
const stayed = (page: Page) => page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed === true);
const undo = (page: Page) => page.getByRole("button", { name: "실행 취소" }).click();
const spreadName = (page: Page) => page.locator('span[aria-live="polite"]');

async function drag(page: Page, text: string, dx: number, dy: number, whileDown?: () => Promise<void>) {
  await canvas(page).click({ position: { x: 8, y: 8 } }); // the bar of what is selected may cover it
  const box = (await part(page, text).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  await whileDown?.();
  await page.mouse.up();
}

test("two people edit the same book at once", async ({ page, browser }) => {
  test.setTimeout(150_000);
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 앨범");
  for (const text of ["첫눈 온 날", "떡볶이 먹은 날", "도서관 앞"]) await write(page, album, [], text, "2026-12-18", () => page.getByLabel("디지털 책에 담아도 좋아요.").check());
  const friend = await befriend(page, browser, album, "하린");
  const book = await makeBook(page, album, "우리의 겨울");
  await put(page, { words: "첫눈 온 날" });
  await saved(page);
  await friend.goto(book.replace("/edit", ""));
  await friend.getByRole("link", { name: "함께 꾸미기" }).click();
  await expect(part(friend, "첫눈 온 날")).toBeVisible();
  for (const window of [page, friend]) await stay(window);

  // Each sees what the other adds.
  const start = Date.now();
  await put(friend, { words: "떡볶이 먹은 날" });
  await expect(part(page, "떡볶이 먹은 날")).toBeVisible();
  console.log(`seen after ${Date.now() - start}ms, including the 0.6s pause before saving`);
  await saved(friend);

  // The same text, moved by one while the other makes it bigger: both stay.
  const before = await place(page, "첫눈 온 날");
  await part(friend, "첫눈 온 날").focus();
  await part(friend, "첫눈 온 날").press("Shift+ArrowUp");
  await drag(page, "떡볶이 먹은 날", 40, 60);
  await Promise.all([saved(page), saved(friend)]);
  await expect.poll(() => place(page, "첫눈 온 날")).not.toBe(before);
  await expect.poll(async () => (await place(friend, "떡볶이 먹은 날")) === (await place(page, "떡볶이 먹은 날"))).toBe(true);

  // Undo takes back one's own move and leaves the friend's.
  const theirs = await place(page, "첫눈 온 날");
  const moved = await place(page, "떡볶이 먹은 날");
  await undo(page);
  await expect.poll(() => place(friend, "떡볶이 먹은 날")).not.toBe(moved);
  expect(await place(page, "첫눈 온 날")).toBe(theirs);
  await saved(page);

  // Nothing jumps away under a drag; what came in shows once it ends.
  await drag(page, "첫눈 온 날", 30, 0, async () => {
    await put(friend, { words: "도서관 앞" });
    await saved(friend);
    await page.waitForTimeout(700);
    await expect(items(page)).toHaveCount(2);
  });
  await expect(items(page)).toHaveCount(3);
  await saved(page);
  await expect.poll(async () => (await place(friend, "첫눈 온 날")) === (await place(page, "첫눈 온 날"))).toBe(true);

  // Something deleted by a friend does not come back, and undo says so.
  await part(page, "도서관 앞").focus();
  await page.keyboard.press("Shift+ArrowDown");
  await saved(page);
  await part(friend, "도서관 앞").focus();
  await friend.keyboard.press("Delete");
  await expect(items(page)).toHaveCount(2);
  await undo(page);
  await expect(visible(page, "그사이 친구가 바꾸거나 지운 부분은 그대로 두었어요.")).toBeVisible();
  await expect(items(page)).toHaveCount(2);

  // The page on screen stays the same spread when a friend moves it.
  await expect(spreadName(page)).toHaveText(/2.*3/);
  await friend.getByRole("button", { name: "뒤로", exact: true }).click();
  await expect(spreadName(page)).toHaveText(/4.*5/);
  await expect(items(page)).toHaveCount(2);
  for (const window of [page, friend]) expect(await stayed(window)).toBe(true);

  // Out of the album: the open editor stops, and the book stays as it was.
  await saved(friend);
  const owner = await page.context().newPage();
  await owner.goto(`${album}/friends`);
  await owner.getByRole("button", { name: "하린 내보내기" }).click();
  await owner.getByRole("button", { name: "내보내기", exact: true }).filter({ visible: true }).last().click();
  await expect(visible(owner, "앨범을 보는 사람 1")).toBeVisible();
  await part(friend, "첫눈 온 날").focus();
  await friend.keyboard.press("Delete");
  await expect(friend.getByText("더 이상 이 책을 고칠 수 없어요.", { exact: false })).toBeVisible();
  await expect(friend.getByRole("button", { name: "저장", exact: true })).toBeDisabled();
  await page.reload();
  await page.getByRole("button", { name: "뒤로 넘기기" }).click();
  await expect(items(page)).toHaveCount(2);
  await friend.context().close();
});

test("work done without a connection is kept and put together later", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 앨범");
  for (const text of ["첫눈 온 날", "떡볶이 먹은 날"]) await write(page, album, [], text, "2026-12-18", () => page.getByLabel("디지털 책에 담아도 좋아요.").check());
  const friend = await befriend(page, browser, album, "하린");
  const book = await makeBook(page, album, "우리의 겨울");
  await saved(page);
  await friend.goto(book);
  await expect(canvas(friend)).toBeVisible();

  // The answer gets lost although the change arrived: sent again, it is there once.
  let lost = 0;
  await friend.route("**/api/books/*", async (route) => {
    if (route.request().method() !== "POST" || lost++) return route.fallback();
    await route.fetch();
    await route.abort();
  });
  await put(friend, { words: "첫눈 온 날" });
  await expect(friend.getByText("연결하지 못했어요. 연결되면 다시 저장할게요.")).toBeVisible();
  await expect(items(page)).toHaveCount(1);
  await friend.getByRole("button", { name: "저장", exact: true }).click();
  await saved(friend);
  await expect(items(friend)).toHaveCount(1);
  await expect(items(page)).toHaveCount(1);

  // Offline on one side, signals lost on the other.
  await page.request.get(`${FAKE}/test/signals?lost=1`);
  try {
    await friend.context().setOffline(true);
    await tool(friend, "텍스트");
    await friend.keyboard.type("끊긴 동안 쓴 글");
    await expect(friend.getByText("연결하지 못했어요.", { exact: false })).toBeVisible();
    await put(page, { words: "떡볶이 먹은 날" });
    await saved(page);
    await friend.context().setOffline(false);
    await saved(friend);
    for (const text of ["첫눈 온 날", "떡볶이 먹은 날", "끊긴 동안 쓴 글"]) await expect(part(friend, text)).toBeVisible();
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(part(page, "끊긴 동안 쓴 글")).toBeVisible();
  } finally {
    await page.request.get(`${FAKE}/test/signals?lost=0`);
  }
  // Leaving right after a change still saves it.
  await part(friend, "첫눈 온 날").focus();
  await friend.keyboard.press("Delete");
  await friend.getByRole("link", { name: "앨범으로" }).click();
  await expect(friend).toHaveURL(book.replace("/edit", ""));
  await expect(items(page)).toHaveCount(2);
  await friend.context().close();
});

test("a change made while the book is still being looked up is saved without another one", async ({ page }) => {
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 앨범");
  await write(page, album, [], "첫눈 온 날", "2026-12-18", () => page.getByLabel("디지털 책에 담아도 좋아요.").check());
  let looks = 0;
  await page.route(/\/api\/books\/[^/]+$|\/api\/books\/[^/]+\?/, async (route) => {
    if (route.request().method() === "GET") {
      looks++;
      await new Promise((resolve) => setTimeout(resolve, 4000)); // a slow connection
    }
    await route.continue();
  });
  await makeBook(page, album, "우리의 겨울");
  await expect.poll(() => looks).toBeGreaterThan(0);
  await put(page, { words: "첫눈 온 날" });
  await expect(page.getByRole("status").filter({ hasText: "저장 중…" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "모든 변경사항 저장됨" })).toBeVisible({ timeout: 8000 });
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.reload(); // opens at the first pages again
  await expect(items(page)).toHaveCount(1);
});
