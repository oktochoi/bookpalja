import { type Browser, type Page, expect, test } from "@playwright/test";
import { FAKE, createAlbum, signUp, someoneElse } from "./accounts";
import { makeBook, put, saved, visible, write } from "./book-steps";

const reader = (page: Page) => page.getByRole("region", { name: "책 보기" });
const live = (page: Page) => expect(visible(page, "고치는 내용이 바로 보여요.")).toBeVisible();
const look = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

async function befriend(page: Page, browser: Browser, album: string, name: string) {
  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: /초대 링크 만들기|새 링크 만들기/ }).click();
  const link = await page.getByLabel("초대 링크").inputValue();
  const friend = await someoneElse(browser);
  await friend.goto(link);
  await friend.getByLabel("이름").fill(name);
  await friend.getByRole("button", { name: "이름만 적고 참여하기" }).click();
  await expect(friend.getByRole("heading", { name: "참여를 요청했어요." })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: `${name} 승인` }).click();
  await expect(page.getByRole("button", { name: `${name} 내보내기` })).toBeVisible();
  return friend;
}

test("an open book follows its maker without reloading", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 앨범");
  for (const text of ["첫눈 온 날", "떡볶이 먹은 날", "도서관 앞"]) await write(page, album, [], text, "2026-12-18");
  const book = await makeBook(page, album, "우리의 겨울");
  await saved(page);
  const friend = await befriend(page, browser, album, "하린");
  const reading = book.replace("/edit", "");
  await friend.goto(reading);
  await live(friend);
  await friend.getByRole("button", { name: "다음 장" }).click();
  await friend.evaluate(() => { (window as unknown as { stayed: boolean }).stayed = true; });

  await page.goto(book);
  const start = Date.now();
  await put(page, { words: "첫눈 온 날" });
  await expect(reader(friend).getByText("첫눈 온 날").first()).toBeVisible();
  console.log(`seen after ${Date.now() - start}ms, including the 1.2s pause before saving`);
  await expect(visible(friend, "바뀐 내용을 반영했어요.")).toBeVisible();

  // A lost signal is made up for when looking again, and after a lost connection.
  await page.request.get(`${FAKE}/test/signals?lost=1`);
  try {
    await put(page, { words: "떡볶이 먹은 날" });
    await saved(page);
    await friend.waitForTimeout(1500);
    await expect(reader(friend).getByText("떡볶이 먹은 날")).toHaveCount(0);
    await look(friend);
    await expect(reader(friend).getByText("떡볶이 먹은 날").first()).toBeVisible();
    await put(page, { words: "도서관 앞" });
    await saved(page);
    await page.request.get(`${FAKE}/test/signals?lost=1&drop=1`);
    await expect(reader(friend).getByText("도서관 앞").first()).toBeVisible({ timeout: 20_000 });
  } finally {
    await page.request.get(`${FAKE}/test/signals?lost=0`);
  }
  // Still the same page, at the same place in the book.
  expect(await friend.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);

  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "하린 내보내기" }).click();
  await page.getByRole("button", { name: "내보내기", exact: true }).filter({ visible: true }).last().click();
  await expect(visible(page, "앨범을 보는 사람 1")).toBeVisible();
  await look(friend);
  await expect(visible(friend, "이 책을 볼 수 없어요.")).toBeVisible();
  await friend.context().close();
});

test("a friend makes a book too, with what others allow", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signUp(page, "옥토");
  const album = await createAlbum(page, "여름 앨범");
  await write(page, album, [], "허락한 글", "2026-08-01");
  await write(page, album, [], "나만의 글", "2026-08-02", () => page.getByText("나만 보기", { exact: true }).click());
  const friend = await befriend(page, browser, album, "하린");

  const theirs = await makeBook(friend, album, "하린의 책");
  const words = async () => {
    await friend.getByRole("toolbar").getByRole("button", { name: "사진" }).click();
    await friend.getByRole("button", { name: "앨범 글·날짜" }).click();
  };
  await words();
  await expect(friend.getByText("책에 넣을 수 있는 글이 아직 앨범에 없어요.")).toBeVisible();
  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "디지털 책에 모두 담아도 좋아요" }).click();
  await expect(visible(page, "친구가 만드는 책에 내 기록 담기")).toHaveCount(0);
  await friend.goto(theirs);
  await words();
  await expect(friend.getByRole("dialog").getByRole("listitem")).toHaveCount(1);
  await friend.getByRole("button", { name: "글 넣기" }).click();
  await saved(friend);

  // The album's owner reads it and cannot change it; their own private words stay out of their books.
  await page.goto(`${album}?tab=books`);
  await page.getByRole("link", { name: /하린의 책.*하린님이 만드는 책/ }).click();
  await live(page);
  await page.getByRole("button", { name: "다음 장" }).click();
  await expect(reader(page).getByText("허락한 글").first()).toBeVisible();
  await makeBook(page, album, "옥토의 책");
  await page.getByRole("toolbar").getByRole("button", { name: "사진" }).click();
  await page.getByRole("button", { name: "앨범 글·날짜" }).click();
  await expect(page.getByRole("dialog").getByRole("listitem")).toHaveCount(1);

  // Out of the album, out of the book they made there.
  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "하린 내보내기" }).click();
  await page.getByRole("button", { name: "내보내기", exact: true }).filter({ visible: true }).last().click();
  await expect(visible(page, "앨범을 보는 사람 1")).toBeVisible();
  await friend.goto(theirs);
  await expect(friend.getByText("이 책을 볼 수 없어요.")).toBeVisible();
  await friend.context().close();
});
