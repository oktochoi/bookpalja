import { type Page, expect, test } from "@playwright/test";
import { FAKE, befriend, createAlbum, signUp } from "./accounts";
import { items, makeBook, put, saved, visible, write } from "./book-steps";

const canvas = (page: Page) => page.getByTestId("book-canvas");
const part = (page: Page, text: string) => canvas(page).getByRole("button", { name: `글 ${text}` });
const marks = (page: Page) => page.getByTestId("peer-marks");
const cursor = (page: Page) => page.locator("[data-peer-cursor]");
const others = (page: Page) => page.getByRole("list", { name: /함께 보고 있는 사람/ }).filter({ visible: true });
const status = (page: Page) => page.getByRole("status").first();
const passedOn = async (page: Page) => (await (await page.request.get(`${FAKE}/test/signals`)).json()).passedOn as number;
/** Where on the paper something is, 0 to 1, whatever the size of the screen. */
async function onPaper(page: Page, target: ReturnType<Page["locator"]>) {
  const [paper, box] = [(await canvas(page).boundingBox())!, (await target.boundingBox())!];
  return [(box.x - paper.x) / paper.width, (box.y - paper.y) / paper.height];
}

async function together(page: Page, browser: Parameters<typeof befriend>[1], texts: string[]) {
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 앨범");
  for (const text of texts) await write(page, album, [], text, "2026-12-18");
  const friend = await befriend(page, browser, album, "하린");
  const book = await makeBook(page, album, "우리의 겨울");
  for (const text of texts) await put(page, { words: text });
  await saved(page);
  await friend.goto(book);
  await expect(items(friend)).toHaveCount(texts.length);
  await expect(others(friend)).toBeVisible(); // the page runs, not only its first drawing is there
  return { album, book, friend };
}

test("people see who is there, where they look and what they hold", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const { album, book, friend } = await together(page, browser, ["첫눈 온 날", "떡볶이 먹은 날"]);
  await expect(others(page).getByRole("button", { name: "하린님, 2–3쪽 보는 중" })).toBeVisible();
  await expect(others(friend).getByRole("button", { name: "옥토님, 2–3쪽 보는 중" })).toBeVisible();
  // Another window of one's own is not another person.
  const mine = await page.context().newPage();
  await mine.goto(book);
  await expect(others(mine).getByRole("listitem")).toHaveCount(1);
  await expect(others(page).getByRole("listitem")).toHaveCount(1);
  await mine.close();

  // The same place on the paper on a much smaller screen, also when zoomed in on one page.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "펼침", exact: true }).click();
  const paper = (await canvas(friend).boundingBox())!;
  await friend.mouse.move(paper.x + paper.width * 0.75, paper.y + paper.height * 0.4, { steps: 3 });
  await expect(cursor(page)).toContainText("하린");
  await expect.poll(async () => (await onPaper(page, cursor(page))).map((n) => Math.round(n * 100))).toEqual([75, 40]);
  await page.getByRole("button", { name: "한 쪽", exact: true }).click();
  await friend.mouse.move(paper.x + paper.width * 0.75, paper.y + paper.height * 0.41);
  await expect.poll(async () => (await onPaper(page, cursor(page))).map((n) => Math.round(n * 100))).toEqual([50, 41]);
  await page.setViewportSize({ width: 1280, height: 720 });
  // It goes when it rests, and when it leaves the paper.
  await expect(cursor(page)).toHaveCount(0, { timeout: 7000 });

  // Both may hold the same thing; each is shown.
  await part(friend, "첫눈 온 날").focus();
  await expect(marks(page).getByText("하린", { exact: true })).toBeVisible();
  await part(page, "첫눈 온 날").focus();
  await expect(marks(friend).getByText("옥토", { exact: true })).toBeVisible();
  // It is only on the screen: neither saved nor in the preview.
  const { book: stored } = await (await page.request.get(`/api/books/${book.split("/").at(-2)}`)).json().then((state) => ({ book: JSON.stringify(state) }));
  for (const word of ["옥토", "하린"]) expect(stored).not.toContain(word);
  await page.getByRole("button", { name: "미리보기" }).click();
  await expect(page.getByRole("dialog").getByText("하린", { exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await friend.goto(book.replace("/edit", ""));
  await expect(others(page)).toHaveCount(0);
  await expect(marks(page).locator("*")).toHaveCount(0);
  await friend.goto(book);

  // On another spread: shown in the list, not on this paper; pressing goes there.
  await friend.getByRole("button", { name: "뒤로 넘기기" }).click();
  await expect(others(page).getByRole("button", { name: "하린님, 4–5쪽 보는 중" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^4–5쪽/ }).locator('[data-tip="하린님이 보는 중"]')).toBeVisible();
  await others(page).getByRole("button", { name: /하린님/ }).click();
  await expect(page.locator('span[aria-live="polite"]')).toHaveText("4–5쪽");

  // Nothing is sent while nobody else is there, and not much when somebody is.
  const before = await passedOn(page);
  const area = (await canvas(friend).boundingBox())!;
  for (let i = 0; i < 40; i++) {
    await friend.mouse.move(area.x + 100 + i * 5, area.y + 100);
    await friend.waitForTimeout(25);
  }
  const sent = (await passedOn(page)) - before;
  console.log(`${sent} messages for 40 moves in about a second`);
  expect(sent).toBeLessThanOrEqual(15);
  expect(sent).toBeGreaterThan(2);

  // Someone sent away sees no more of the others.
  const owner = await page.context().newPage();
  await owner.goto(`${album}/friends`);
  await owner.getByRole("button", { name: "하린 내보내기" }).click();
  await owner.getByRole("button", { name: "내보내기", exact: true }).filter({ visible: true }).last().click();
  await expect(friend.getByText("더 이상 이 책을 고칠 수 없어요.", { exact: false })).toBeVisible();
  await expect(status(friend)).toHaveText("권한 없음");
  await expect(others(friend)).toHaveCount(0);
  await expect(others(page)).toHaveCount(0);
  await friend.context().close();
});

test("one person at a time types in a text", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const { friend } = await together(page, browser, ["첫눈 온 날", "떡볶이 먹은 날"]);
  await part(friend, "첫눈 온 날").focus();
  await friend.keyboard.press("Enter");
  const field = friend.getByLabel("글 내용");
  await field.fill("첫눈 온 날, 하린이 씀");
  await expect(marks(page).getByText("하린님이 쓰는 중")).toBeVisible();
  await expect(others(page).getByRole("button", { name: "하린님, 2–3쪽에서 글 쓰는 중" })).toBeVisible();
  await expect(part(page, "첫눈 온 날, 하린이 씀")).toBeVisible();

  await part(page, "첫눈 온 날").focus();
  for (const key of ["Enter", "Delete", "ArrowUp"]) {
    await page.keyboard.press(key);
    await expect(visible(page, "하린님이 이 글을 쓰고 있어요. 다른 사진이나 글은 고칠 수 있어요.")).toBeVisible();
  }
  await expect(page.getByLabel("글 내용")).toHaveCount(0);
  await expect(items(page)).toHaveCount(2);
  // Everything else stays free.
  await part(page, "떡볶이 먹은 날").focus();
  await page.keyboard.press("Enter");
  await page.getByLabel("글 내용").fill("떡볶이, 옥토가 씀");
  await expect(part(friend, "떡볶이, 옥토가 씀")).toBeVisible();
  await page.keyboard.press("Escape");

  // Also when it is typed in the settings.
  await page.getByRole("complementary", { name: "설정" }).getByLabel("내용").focus();
  await expect(marks(friend).getByText("옥토님이 쓰는 중")).toBeVisible();
  await part(page, "떡볶이").focus();
  await expect(marks(friend).getByText("옥토님이 쓰는 중")).toHaveCount(0);

  // The last words are there when the next person starts.
  await field.pressSequentially("!!");
  await friend.keyboard.press("Escape");
  await expect(marks(page).getByText("하린님이 쓰는 중")).toHaveCount(0);
  await expect(part(page, "첫눈 온 날, 하린이 씀!!")).toBeVisible();
  await part(page, "첫눈 온 날").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("글 내용")).toHaveValue("첫눈 온 날, 하린이 씀!!");
  await page.waitForTimeout(800);

  // The database decides, also for someone who has not heard of it.
  await page.request.get(`${FAKE}/test/signals?lost=1`);
  try {
    const late = await friend.context().newPage();
    await late.route("**/rpc/book_room", (route) => route.abort());
    await late.goto(friend.url());
    await part(late, "첫눈 온 날").focus();
    await expect(part(late, "첫눈 온 날")).toHaveAttribute("aria-pressed", "true"); // the page has just opened
    await late.keyboard.press("Enter");
    await expect(visible(late, /이 글을 쓰고 있어요/)).toBeVisible();
    await expect(late.getByLabel("글 내용")).toHaveCount(0);
    await part(late, "첫눈 온 날").press("ArrowDown");
    await expect(visible(late, "다른 멤버가 쓰고 있는 글은 바꾸지 않았어요.")).toBeVisible();
    await saved(late);
    await late.close();
  } finally {
    await page.request.get(`${FAKE}/test/signals?lost=0`);
  }

  // A closed browser does not keep it shut: the mark goes at once, the hold within 20 seconds.
  await page.close();
  await expect(marks(friend).locator("*")).toHaveCount(0);
  await expect(others(friend)).toHaveCount(0);
  await expect(async () => {
    await part(friend, "첫눈 온 날").focus();
    await friend.keyboard.press("Enter");
    await friend.waitForTimeout(500);
    await expect(friend.getByLabel("글 내용")).toBeVisible({ timeout: 100 });
  }).toPass({ timeout: 25_000 });
  await friend.context().close();
});
