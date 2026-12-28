import { type Page, expect, test } from "@playwright/test";
import { befriend, createAlbum, signUp } from "./accounts";
import { items, makeBook, put, saved, tool, visible, write } from "./book-steps";

const spreads = (page: Page) => page.getByRole("list", { name: "책 안쪽" }).getByRole("listitem");
const turnTo = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

test("a style and chosen memories become a book, which is made only when it is confirmed", async ({ page, browser }) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, "방장");
  const album = await createAlbum(page, "초안 앨범");
  await write(page, album, ["#3248be", "#c0392b"], "바다에 도착한 날", "2026-08-14");
  await write(page, album, ["#27ae60"], "", "2026-08-16");
  await write(page, album, [], "사진은 없지만 오래 기억할 날", "2026-08-17");
  const friend = await befriend(page, browser, album, "하린");
  await write(friend, album, ["#f4c86b"], "하린이 찍은 점심", "2026-08-15");

  await page.goto(`${album}/books/new`);
  await page.getByRole("button", { name: "템플릿으로 시작하기" }).click();
  await page.getByRole("button", { name: /다이어리/ }).click();
  // Nothing is chosen for them.
  await expect(page.getByText("아직 고르지 않았어요")).toBeVisible();
  await expect(page.getByRole("button", { name: "미리보기" })).toBeDisabled();
  await page.getByRole("button", { name: "모두 고르기" }).click();
  await expect(page.getByText("기록 4개, 사진 4장")).toBeVisible();
  await page.getByRole("button", { name: /8월 14일.*방장 사진 2/ }).click();
  await expect(page.getByText("기록 4개, 사진 3장")).toBeVisible();
  await page.getByRole("button", { name: "미리보기" }).click();

  await expect(page.getByRole("heading", { name: /다이어리, \d+쪽/ })).toBeVisible();
  await expect(spreads(page).locator("image")).toHaveCount(3);
  await expect(page.getByRole("list", { name: "책 안쪽" }).getByText("하린이 찍은 점심")).toBeVisible();
  // Still no book for anyone.
  await friend.goto(`${album}?tab=books`);
  await expect(friend.getByRole("link", { name: /님이 만드는 책/ })).toHaveCount(0);
  // One step back keeps what was chosen; another style shows the same memories.
  await page.goBack();
  await expect(page.getByText("기록 4개, 사진 3장")).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: /클래식/ }).click();
  await page.getByRole("button", { name: "미리보기" }).click();
  await expect(page.getByRole("heading", { name: /클래식, \d+쪽/ })).toBeVisible();
  // The album has the cover every new one has, so the book gets that of its style.
  await expect(page.getByLabel("스타일에 맞춰")).toBeChecked();
  await page.getByText("앨범 표지처럼").click();
  await page.getByText("스타일에 맞춰").click();
  await page.getByLabel("책 제목").fill("여름 책");
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.getByRole("button", { name: "이대로 책 만들기" }).click();
  await expect(page.getByTestId("book-canvas")).toBeVisible();
  const address = page.url();

  // An ordinary book: in order of the days, saved, and open to changes by both.
  await expect(page.getByTestId("book-canvas").getByText("바다에 도착한 날")).toBeVisible();
  await page.getByTestId("book-canvas").getByText("바다에 도착한 날").click();
  await page.keyboard.press("Delete");
  await saved(page);
  await friend.goto(address);
  await expect(friend.getByTestId("book-canvas")).toBeVisible();
  await expect(friend.getByTestId("book-canvas").getByText("바다에 도착한 날")).toHaveCount(0);
  await put(friend, { photo: 1 });
  await saved(friend);
  await friend.context().close();
});

test("a new book begins with the cover of its album, and never changes it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, "표지");
  const album = await createAlbum(page, "코발트 앨범");
  await write(page, album, ["#c0392b"], "빨간 날", "2026-12-18");
  await makeBook(page, album, "코발트 책");
  await turnTo(page, "뒤표지–앞표지");
  await expect(page.locator('[data-testid="book-canvas"] [data-background] path[fill="#3b51ce"]')).toHaveCount(1);
  await expect(items(page)).toHaveText("코발트 책");
  await items(page).focus();
  await page.keyboard.press("Delete");
  await page.getByRole("button", { name: "없음" }).click();
  await saved(page);
  await page.goto(album);
  await expect(page.locator('[class*="bg-[#3B51CE]"]').first()).toBeAttached();
  await expect(visible(page, "코발트 앨범").first()).toBeVisible();
});

test("a ready-made page brings the words of its photo", async ({ page }) => {
  await signUp(page, "배치");
  const album = await createAlbum(page, "배치 앨범");
  await write(page, album, ["#c0392b"], "빨간 등대 앞", "2026-12-18");
  await makeBook(page, album, "배치 책");
  await tool(page, "템플릿");
  const dialog = page.getByRole("dialog", { name: "쪽 배치 고르기" });
  await expect(dialog.getByRole("radio", { name: /사진|채우기|가득|폴라로이드|편지/ })).toHaveCount(10);
  await expect(dialog.getByRole("heading", { name: /12월 18일.*배치/ })).toBeVisible();
  await dialog.getByText("사진과 짧은 글").click();
  await dialog.getByRole("button", { name: "사진 1 고르기" }).click();
  await dialog.getByRole("button", { name: "사진 놓기" }).click();
  await expect(page.getByTestId("book-canvas").getByText("빨간 등대 앞")).toBeVisible();
  await expect(items(page)).toHaveCount(3); // the photo, its day and its words
  await tool(page, "템플릿");
  await dialog.getByText("사진 두 장").click();
  await dialog.getByRole("button", { name: "사진 1 고르기" }).click();
  await expect(dialog.getByRole("button", { name: "사진 놓기" })).toBeDisabled(); // it takes two
  // On the page that has something: the same photo in another layout, with its words.
  await dialog.getByText("3쪽", { exact: true }).click();
  await expect(dialog.getByRole("radio", { name: /다시 배치하기/ })).toBeChecked();
  await dialog.getByText("사진 한 장", { exact: true }).click();
  await dialog.getByRole("button", { name: "다시 배치하기" }).click();
  await expect(items(page)).toHaveCount(3);
  await expect(page.getByTestId("book-canvas").getByText("빨간 등대 앞")).toBeVisible();
  await saved(page);
});
