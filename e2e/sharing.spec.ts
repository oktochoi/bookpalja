import { type Page, expect, test } from "@playwright/test";
import { createAlbum, signUp, someoneElse } from "./accounts";
import { makeBook, menu, put, saved, visible, write } from "./book-steps";

const reader = (page: Page) => page.getByRole("region", { name: "책 보기" });
const drawn = (page: Page) => expect.poll(() => reader(page).locator("image").first().evaluate((image) => {
  // An SVG image has no naturalWidth, so load the same address once more.
  const probe = new Image();
  probe.src = image.getAttribute("href")!;
  return probe.decode().then(() => probe.naturalWidth, () => 0);
})).toBeGreaterThan(0);
async function share(page: Page) {
  await menu(page, "공유하기");
  await expect(page.getByRole("heading", { name: "누구에게 보여줄까요?" })).toBeVisible();
}
async function makeGift(page: Page) {
  await page.getByRole("button", { name: /선물 링크 만들기/ }).click();
  return page.getByLabel("선물 링크").inputValue();
}
const seen = async (page: Page) => (await page.getByRole("link", { name: "선물 받은 사람이 보는 화면" }).getAttribute("href"))!;

test("a book is given away without an account, sent again, and taken back", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 앨범");
  await write(page, album, ["#3248be"], "나만 보던 바다", "2026-12-18");
  const book = await makeBook(page, album, "우리의 겨울");
  await put(page, { photo: 1 });
  await share(page); // at once: leaving the editor saves first
  await page.getByLabel("함께 보낼 한마디").fill("한 해 동안 고마웠어");
  const link = await makeGift(page);
  expect(link).toMatch(/\/gift\/[0-9a-f]{64}$/);
  const address = await seen(page);

  const receiver = await someoneElse(browser);
  await receiver.setViewportSize({ width: 390, height: 844 });
  await receiver.goto(address);
  await expect(receiver).toHaveURL(/\/login/);
  await receiver.goto(link);
  await expect(receiver.getByRole("heading", { name: "옥토님이 ‘우리의 겨울’ 책을 선물했어요." })).toBeVisible();
  await expect(receiver.getByText("한 해 동안 고마웠어")).toBeVisible();
  await receiver.getByRole("button", { name: "책 열어보기" }).click();
  await expect(receiver).toHaveURL(address);
  // Phones start page by page.
  await expect(receiver.getByRole("button", { name: "한 쪽씩" })).toHaveAttribute("aria-pressed", "true");
  for (const name of ["2쪽", "3쪽"]) {
    await receiver.getByRole("button", { name: "다음 쪽" }).click();
    await expect(reader(receiver).locator("[aria-live]")).toHaveText(name);
  }
  await drawn(receiver);
  const photo = (await reader(receiver).locator("image").first().getAttribute("href"))!;
  expect((await receiver.request.get(photo)).status()).toBe(200);
  await receiver.goto(album);
  await expect(receiver.getByText("이 앨범을 볼 수 없어요.")).toBeVisible();
  await receiver.goto("/library");
  await expect(receiver.getByRole("link", { name: /우리의 겨울.*옥토님이 선물한 책/ })).toBeVisible();

  // Later changes reach the reader when they are sent.
  await page.goto(book);
  await put(page, { words: "나만 보던 바다" });
  await share(page);
  await expect(page.getByText("지금까지 1명이 열었어요.")).toBeVisible();
  await receiver.goto(address);
  await receiver.getByRole("button", { name: "펼쳐 보기" }).click();
  await receiver.getByRole("button", { name: "다음 장" }).click();
  await drawn(receiver); // with the browser's own copy of the photo
  await expect(reader(receiver).getByText("나만 보던 바다")).toHaveCount(0);
  await page.getByRole("button", { name: "바뀐 내용 보내기" }).click();
  await expect(page.getByText("선물한 뒤에 고친 내용이 있어요.")).toHaveCount(0);
  await receiver.reload();
  await receiver.getByRole("button", { name: "펼쳐 보기" }).click();
  await receiver.getByRole("button", { name: "다음 장" }).click();
  await expect(reader(receiver).getByText("나만 보던 바다").first()).toBeVisible();

  await page.getByRole("button", { name: "선물 거두기" }).click();
  await page.getByRole("button", { name: "거두기", exact: true }).click();
  await expect(page.getByText("지금까지 1명이 열었어요.")).toHaveCount(0);
  await receiver.goto(address);
  await expect(receiver.getByText("이 책을 볼 수 없어요.")).toBeVisible();
  expect((await receiver.request.get(photo)).status()).toBe(404);
  await receiver.goto(link);
  await expect(receiver.getByRole("heading", { name: "이 책을 열 수 없어요." })).toBeVisible();
  await receiver.context().close();
});

test("friends see a book at once, and what they take back leaves it", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "여름 앨범");
  await write(page, album, [], "옥토의 글", "2026-08-01");
  await page.getByRole("link", { name: "친구에게 링크 보내기" }).click();
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();
  const invite = await page.getByLabel("초대 링크").inputValue();

  // Someone who first opened a gift gives a name when joining.
  await makeBook(page, album, "첫 책");
  await share(page);
  await expect(page.getByRole("link", { name: "친구 초대하기" })).toBeVisible();
  const gift = await makeGift(page);
  const friend = await someoneElse(browser);
  await friend.goto(gift);
  await friend.getByRole("button", { name: "책 열어보기" }).click();
  await expect(friend.getByRole("heading", { level: 1, name: "첫 책", exact: true })).toBeVisible();
  await friend.goto(invite);
  await friend.getByLabel("이름").fill("하린");
  await friend.getByRole("button", { name: "이름만 적고 참여하기" }).click();
  await expect(friend.getByRole("heading", { name: "참여를 요청했어요." })).toBeVisible();
  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "하린 승인" }).click();
  await expect(visible(page, "앨범을 보는 사람 2")).toBeVisible();
  await write(friend, album, [], "하린의 글", "2026-08-02", async () => {
    await friend.getByLabel("디지털 책에 담아도 좋아요.").check();
  });

  const book = await makeBook(page, album, "우리 여름");
  await put(page, { words: "옥토의 글" });
  await put(page, { words: "하린의 글" });
  await saved(page);
  await friend.goto(`${album}?tab=books`);
  await friend.getByRole("link", { name: /우리 여름.*옥토님이 만드는 책/ }).click();
  await expect(friend).toHaveURL(book.replace("/edit", ""));
  const address = friend.url();
  await friend.getByRole("button", { name: "다음 장" }).click();
  await expect(reader(friend).getByText("옥토의 글").first()).toBeVisible();
  await expect(reader(friend).getByText("하린의 글").first()).toBeVisible();

  await friend.goto(album);
  await friend.getByRole("link", { name: "2026년 8월 2일 (일) 기록 보기" }).click();
  await friend.getByRole("button", { name: "수정하기" }).click();
  await friend.getByLabel("디지털 책에 담아도 좋아요.").uncheck();
  await friend.getByRole("button", { name: "저장" }).click();
  await expect(visible(friend, "책에 담기: 동의 안 함")).toBeVisible();

  await friend.goto(address);
  await friend.getByRole("button", { name: "다음 장" }).click();
  await expect(reader(friend).getByText("옥토의 글").first()).toBeVisible();
  await expect(reader(friend).getByText("하린의 글")).toHaveCount(0);
  // The maker goes straight to the editor; a friend may go there, without what only the maker does.
  await page.goto(address);
  await expect(page.getByText("부분 1개가 빠졌어요.", { exact: false })).toBeVisible();
  await friend.getByRole("link", { name: "함께 꾸미기" }).click();
  await expect(friend).toHaveURL(book);
  await expect(friend.getByTestId("book-canvas")).toBeVisible();
  await friend.getByRole("button", { name: "미리보기" }).click();
  for (const name of ["공유하기", "인쇄 주문하기"]) await expect(friend.getByRole("link", { name })).toHaveCount(0);
  await friend.getByRole("button", { name: "닫기" }).click();
  for (const name of ["더보기", /PDF/, "우리의 겨울"]) await expect(friend.getByRole("button", { name })).toHaveCount(0);

  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "하린 내보내기" }).click();
  await page.getByRole("button", { name: "내보내기", exact: true }).filter({ visible: true }).last().click();
  await expect(visible(page, "앨범을 보는 사람 1")).toBeVisible();
  await friend.goto(address);
  await expect(friend.getByText("이 책을 볼 수 없어요.")).toBeVisible();
  await friend.goto("/library");
  await expect(friend.getByRole("link", { name: /우리 여름/ })).toHaveCount(0);
  await expect(friend.getByRole("link", { name: /첫 책.*옥토님이 선물한 책/ })).toBeVisible();
  await friend.context().close();
});

test("shared books and gifts fit phone, tablet and PC", async ({ page }) => {
  test.slow();
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));
  await signUp(page, "가나다라마바사아자차카타파하가나다라마바");
  const album = await createAlbum(page, "긴 이름");
  await write(page, album, ["#3248be"], "글", "2026-08-01");
  await makeBook(page, album, "띄어쓰기없는아주긴책이름이에요".repeat(2));
  await put(page, { photo: 1 });
  await share(page);
  await page.getByLabel("함께 보낼 한마디").fill("띄어쓰기없는말".repeat(20));
  const gift = await makeGift(page);
  const pages = [page.url(), await seen(page), gift];
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of pages) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBeLessThanOrEqual(width);
    }
  }
  expect(problems).toEqual([]);
});
