import { type Page, expect, test } from "@playwright/test";
import { createAlbum, signUp, someoneElse } from "./accounts";
import { makeBook, put, saved, visible, write } from "./book-steps";

const reader = (page: Page) => page.getByRole("region", { name: "책 보기" });
const drawn = (page: Page) => expect.poll(() => reader(page).locator("image").first().evaluate((image) => {
  // An SVG image has no naturalWidth, so load the same address once more.
  const probe = new Image();
  probe.src = image.getAttribute("href")!;
  return probe.decode().then(() => probe.naturalWidth, () => 0);
})).toBeGreaterThan(0);
async function finish(page: Page) {
  await page.getByRole("link", { name: "책 완성하기" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: "우리의 책, 마지막으로 확인해요." })).toBeVisible();
  await page.getByRole("button", { name: "이 책 완성하기" }).click();
  await expect(page).toHaveURL(/\/finished\/[0-9a-f-]{36}$/);
  return page.url();
}

test("a book is finished, given away without an account, and taken back", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 앨범");
  await write(page, album, ["#3248be"], "나만 보던 바다", "2026-12-18");
  const draft = await makeBook(page, album, "우리의 겨울");
  await put(page, { photo: 1 });
  await put(page, { words: "나만 보던 바다" });
  const address = await finish(page); // at once: leaving the editor saves first
  await expect(page.getByRole("heading", { level: 1, name: "우리의 겨울" })).toBeVisible();
  await page.getByRole("button", { name: "다음 장" }).click();
  await expect(reader(page).getByText("나만 보던 바다").first()).toBeVisible();
  await drawn(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "PDF 받기" }).click()]);
  expect(download.suggestedFilename()).toBe("우리의 겨울.pdf");

  // Changing the book leaves the finished one alone.
  await page.goto(draft);
  await page.locator('[data-element-type="image"]').focus();
  await page.keyboard.press("Delete");
  await saved(page);
  await page.goto(address);
  await page.getByRole("button", { name: "다음 장" }).click();
  await drawn(page);

  await page.getByLabel("함께 보낼 한마디").fill("한 해 동안 고마웠어");
  await page.getByRole("button", { name: "선물 링크 만들기" }).click();
  const link = await page.getByLabel("선물 링크").inputValue();
  expect(link).toMatch(/\/gift\/[0-9a-f]{64}$/);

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
  await expect(receiver.getByRole("heading", { name: "선물하기" })).toHaveCount(0);
  expect((await receiver.request.get(`/api/finished/${address.split("/").at(-1)}/pdf`)).status()).toBe(404);
  await receiver.reload(); // photos are asked for again, with the browser's copy
  await receiver.getByRole("button", { name: "다음 쪽" }).click();
  await drawn(receiver);
  await receiver.goto(album);
  await expect(receiver.getByText("이 앨범을 볼 수 없어요.")).toBeVisible();
  await receiver.goto("/library");
  await expect(receiver.getByRole("link", { name: /우리의 겨울.*옥토님이 만든 책/ })).toBeVisible();

  await page.reload();
  await expect(page.getByText("지금까지 1명이 열었어요.")).toBeVisible();
  await page.getByRole("button", { name: "선물 거두기" }).click();
  await page.getByRole("button", { name: "거두기", exact: true }).click();
  await expect(page.getByText("지금까지 1명이 열었어요.")).toHaveCount(0);
  await receiver.goto(address);
  await expect(receiver.getByText("이 책을 볼 수 없어요.")).toBeVisible();
  expect((await receiver.request.get(photo)).status()).toBe(404);
  await receiver.goto(link);
  await expect(receiver.getByRole("heading", { name: "이 책을 열 수 없어요." })).toBeVisible();
  await receiver.context().close();

  await page.getByRole("button", { name: "완성한 책 지우기" }).click();
  await page.getByRole("button", { name: "지우기", exact: true }).click();
  await expect(page).toHaveURL(/\/library$/);
  await expect(page.getByRole("heading", { name: "완성한 책" })).toHaveCount(0);
  await expect(visible(page, "만들고 있는 책")).toBeVisible();
});

test("friends see a shared book, and what they take back leaves it", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "여름 앨범");
  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();
  const invite = await page.getByLabel("초대 링크").inputValue();
  await write(page, album, ["#f4c86b"], "옥토의 글", "2026-08-01", () => page.getByText("나만 보기", { exact: true }).click().catch(() => {}));

  // Someone who first opened a gift gives a name when joining.
  await makeBook(page, album, "첫 책");
  await finish(page);
  await page.getByRole("button", { name: "선물 링크 만들기" }).click();
  const gift = await page.getByLabel("선물 링크").inputValue();
  const friend = await someoneElse(browser);
  await friend.goto(gift);
  await friend.getByRole("button", { name: "책 열어보기" }).click();
  await expect(friend.getByRole("heading", { level: 1, name: "첫 책" })).toBeVisible();
  await friend.goto(invite);
  await friend.getByLabel("이름").fill("하린");
  await friend.getByRole("button", { name: "이름만 적고 참여하기" }).click();
  await expect(friend.getByRole("heading", { name: "참여를 요청했어요." })).toBeVisible();
  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "하린 승인" }).click();
  await expect(visible(page, "앨범을 보는 사람 2")).toBeVisible();
  await write(friend, album, ["#c0392b"], "하린의 글", "2026-08-02", async () => {
    await friend.getByText("함께 보기", { exact: true }).click();
    await friend.getByLabel("디지털 책에 담아도 좋아요.").check();
  });

  const draft = await makeBook(page, album, "우리 여름");
  await put(page, { words: "옥토의 글" });
  await put(page, { words: "하린의 글" });
  const address = await finish(page);
  await friend.goto(address);
  await expect(friend.getByText("이 책을 볼 수 없어요.")).toBeVisible();
  await page.getByRole("button", { name: "앨범 친구들에게 보여주기" }).click();
  await expect(page.getByRole("button", { name: "나만 보기로 바꾸기" })).toBeVisible();
  await friend.goto(album);
  await friend.getByRole("link", { name: /우리 여름.*옥토님이 만든 책/ }).click();
  await friend.getByRole("button", { name: "다음 장" }).click();
  await expect(reader(friend).getByText("옥토의 글").first()).toBeVisible();
  await expect(reader(friend).getByText("하린의 글").first()).toBeVisible();

  await friend.goto(album);
  await friend.getByRole("link", { name: "2026년 8월 2일 (일) 기록 보기" }).click();
  await friend.getByRole("button", { name: "수정하기" }).click();
  await friend.getByLabel("디지털 책에 담아도 좋아요.").uncheck();
  await friend.getByRole("button", { name: "저장" }).click();
  await expect(visible(friend, "책에 담기: 동의 안 함")).toBeVisible();
  await friend.context().close();

  await page.goto(address);
  await expect(page.getByText("동의가 거두어진 부분 1개는 보이지 않아요.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "다음 장" }).click();
  await expect(reader(page).getByText("옥토의 글").first()).toBeVisible();
  await expect(reader(page).getByText("하린의 글")).toHaveCount(0);
  // Finishing again needs a look at the book first; opening it takes the part out for good.
  await page.goto(draft.replace(/edit$/, "finish"));
  await page.getByRole("link", { name: "책 열어 확인하기" }).click();
  await expect(page.getByText("부분 1개가 빠졌어요.", { exact: false })).toBeVisible();
  await saved(page);
  expect(await finish(page)).not.toBe(address);
});

test("finished books and gifts fit phone, tablet and PC", async ({ page }) => {
  test.slow();
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));
  await signUp(page, "가나다라마바사아자차카타파하가나다라마바");
  const album = await createAlbum(page, "긴 이름");
  await write(page, album, ["#3248be"], "글", "2026-08-01");
  const draft = await makeBook(page, album, "띄어쓰기없는아주긴책이름이에요".repeat(2));
  await put(page, { photo: 1 });
  const address = await finish(page);
  await page.getByLabel("함께 보낼 한마디").fill("띄어쓰기없는말".repeat(20));
  await page.getByRole("button", { name: "선물 링크 만들기" }).click();
  const gift = await page.getByLabel("선물 링크").inputValue();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of [address, gift, draft.replace(/edit$/, "finish"), "/library", album]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBeLessThanOrEqual(width);
      if (process.env.SHOTS) await page.waitForTimeout(500).then(() => page.screenshot({ path: `${process.env.SHOTS}/${width}-${["finished", "gift", "finish", "library", "album"][[address, gift, draft.replace(/edit$/, "finish"), "/library", album].indexOf(path)]}.png`, fullPage: true }));
    }
  }
  expect(problems).toEqual([]);
});
