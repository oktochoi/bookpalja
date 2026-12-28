import { type Page, expect, test } from "@playwright/test";
import { FAKE, befriend, createAlbum, signUp, someoneElse } from "./accounts";
import { fillOrder, makeBook, menu, orderFromShelf, put, saved, tool, unprinted, visible, write } from "./book-steps";

async function giveAway(page: Page) {
  await menu(page, "공유하기");
  await page.getByRole("button", { name: /선물 링크 만들기/ }).click();
  return page.getByLabel("선물 링크").inputValue();
}
const wantsGift = "선물 링크로 보여도 돼요";

test("a gift shows only what its writers allow, and ends with its maker's stay", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "방장");
  const album = await createAlbum(page, "겨울 바다");
  await page.goto(`${album}/friends`);
  const mine = page.getByLabel(wantsGift).filter({ visible: true });
  await mine.check();
  await expect(mine).toBeEnabled();
  await write(page, album, ["#3248be"], "보여도 되는 바다", "2026-12-18");
  await page.goto(`${album}/friends`);
  await mine.uncheck();
  await expect(mine).toBeEnabled();
  await write(page, album, ["#c0392b"], "우리만 보는 바다", "2026-12-19");
  const friend = await befriend(page, browser, album, "하린");

  await makeBook(friend, album, "하린의 책");
  await put(friend, { photo: 1 });
  await put(friend, { photo: 2 });
  await saved(friend);
  const link = await giveAway(friend);
  await expect(friend.getByText("선물하는 책에서는 사진 1장이 빠져요.")).toBeVisible();
  const receiver = await someoneElse(browser);
  await receiver.setViewportSize({ width: 390, height: 844 });
  await receiver.goto(link);
  await receiver.getByRole("button", { name: "책 열어보기" }).click();
  const reader = receiver.getByRole("region", { name: "책 보기" });
  await receiver.getByRole("button", { name: "다음 쪽" }).click();
  // Both pages of a spread draw what is on it, so addresses are counted.
  await expect.poll(async () => new Set(await reader.locator("image").evaluateAll((all) => all.map((image) => image.getAttribute("href")))).size).toBe(1);
  const photo = (await reader.locator("image").first().getAttribute("href"))!;
  expect((await receiver.request.get(photo)).status()).toBe(200);
  const etag = (await receiver.request.get(photo)).headers().etag;

  // The owner sees it, and is told before the friend goes.
  await page.goto(`${album}/friends`);
  await expect(page.getByRole("heading", { name: "앨범 밖으로 보낸 선물 1" })).toBeVisible();
  await expect(visible(page, /하린님이 만듦.*1명이 봄/)).toBeVisible();
  await page.getByRole("button", { name: "하린 내보내기" }).click();
  await expect(visible(page, /이 멤버가 만든 책 ‘하린의 책’은 방장이 이어받아요\.\s‘하린의 책’의 선물 링크는 꺼지고/)).toBeVisible();
  await page.getByRole("button", { name: "내보내기", exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByRole("button", { name: "하린 내보내기" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /앨범 밖으로 보낸 선물/ })).toHaveCount(0);

  // At once: the link, the page, the photo, and the copy the browser kept.
  await receiver.reload();
  await expect(receiver.getByText("이 책을 볼 수 없어요.")).toBeVisible();
  expect((await receiver.request.get(photo)).status()).toBe(404);
  expect((await receiver.request.get(photo, { headers: { "If-None-Match": etag } })).status()).toBe(404);
  await receiver.goto(link);
  await expect(receiver.getByRole("heading", { name: "이 책을 열 수 없어요." })).toBeVisible();
  await friend.context().close();
  await receiver.context().close();
});

test("the owner ends a friend's gift, and answers given when joining start each new memory", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "방장");
  const album = await createAlbum(page, "답하는 앨범");
  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();
  const invitation = await page.getByLabel("초대 링크", { exact: true }).inputValue();
  const friend = await someoneElse(browser);
  await friend.goto(invitation);
  await friend.getByLabel("이름").fill("하린");
  await expect(friend.getByLabel(wantsGift)).not.toBeChecked();
  await friend.getByRole("button", { name: "참여 요청하기" }).click();
  await page.getByRole("button", { name: "하린 승인" }).click();
  await expect(friend).toHaveURL(album);

  await friend.goto(`${album}/memories/new`);
  await expect(friend.getByText("앨범 멤버가 만드는 책과 종이책에 들어가요. 앨범 밖으로 보내는 선물에는 보이지 않아요.")).toBeVisible();
  await friend.goto(`${album}/friends`);
  await friend.getByLabel(wantsGift).filter({ visible: true }).check();
  await expect(friend.getByLabel(wantsGift).filter({ visible: true })).toBeEnabled();
  await write(friend, album, ["#3248be"], "새 답으로", "2026-12-18");
  await friend.getByRole("link", { name: /2026년 12월 18일.*기록 보기/ }).click();
  await expect(friend.getByText("선물 링크", { exact: true })).toBeVisible();
  await expect(friend.getByRole("definition")).toHaveText(["보임"]);

  await makeBook(friend, album, "하린의 책");
  await put(friend, { photo: 1 });
  await saved(friend);
  const link = await giveAway(friend);
  await page.reload();
  await page.getByRole("button", { name: "하린의 책 선물 링크 끄기" }).click();
  await page.getByRole("button", { name: "끄기", exact: true }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: /앨범 밖으로 보낸 선물/ })).toHaveCount(0);
  const receiver = await someoneElse(browser);
  await receiver.goto(link);
  await expect(receiver.getByRole("heading", { name: "이 책을 열 수 없어요." })).toBeVisible();
  await friend.reload();
  await expect(friend.getByText("방장이 이 책의 선물 링크를 껐어요.")).toBeVisible();
  await friend.context().close();
  await receiver.context().close();
});

test("permission to print is asked for and given before any address is typed", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "방장");
  const album = await createAlbum(page, "인쇄할 앨범");
  const friend = await befriend(page, browser, album, "하린");
  await write(friend, album, ["#3248be", "#c0392b"], "첫 바다", "2026-12-18");
  await write(friend, album, ["#27ae60"], "둘째 바다", "2026-12-19");
  // From when printing was asked for; what is written now may be printed.
  for (const caption of ["첫 바다", "둘째 바다"]) await unprinted(friend, caption);
  await makeBook(page, album, "우리 책");
  // The picker says so once, and marks only those photos.
  await tool(page, "사진");
  const picker = page.getByRole("dialog", { name: "앨범에서 가져오기" });
  await expect(picker.getByText("종이책으로 주문하려면 올린 사람의 허락이 필요한 사진이에요.", { exact: false })).toBeVisible();
  await expect(picker.getByRole("button", { name: /인쇄 허락 필요/ })).toHaveCount(3);
  await picker.getByRole("button", { name: "닫기" }).click();
  for (const photo of [1, 2, 3]) await put(page, { photo });
  await saved(page);
  // From the album, where nothing was checked before.
  await page.goto(`${album}?tab=books`);
  await orderFromShelf(page, "우리 책");
  const check = page.getByRole("region", { name: "인쇄 확인" });
  await expect(check.getByText("하린님의 허락이 필요한 기록 2개")).toBeVisible();
  await expect(check.getByRole("link", { name: "3쪽 사진 고치기" })).not.toHaveCount(0);
  await expect(page.getByRole("button", { name: "주소 적기" })).toHaveCount(0);
  await expect(page.getByLabel("받는 사람")).toHaveCount(0);
  // Others of the album are told whose business it is.
  await friend.goto(page.url());
  await expect(friend.getByText("주문은 책을 만든 사람이 할 수 있어요.")).toBeVisible();

  await friend.goto(album);
  await check.getByRole("button", { name: "인쇄 허락 부탁하기" }).click();
  await expect(check.getByText("허락을 기다리고 있어요.", { exact: false })).toBeVisible();
  // Nobody reloads anything.
  await expect(friend.getByText("방장님이 ‘우리 책’ 종이책에 내 기록 2개를 담고 싶어 해요.")).toBeVisible();
  await friend.getByRole("button", { name: "우리 책 허락하기" }).click();
  await expect(page.getByRole("button", { name: "주소 적기" })).toBeVisible();
  await fillOrder(page);
  await expect(page.getByRole("button", { name: "주문 신청하기" })).toBeEnabled();

  // Taken back while the address was typed, and the news of it lost: the server looks again.
  await page.request.get(`${FAKE}/test/signals?lost=1`);
  await unprinted(friend, "둘째 바다");
  await friend.getByRole("link", { name: /12월 19일.*기록 보기/ }).click();
  await expect(friend.getByRole("definition").first()).toHaveText("담지 않음");
  await page.getByRole("button", { name: "주문 신청하기" }).click();
  await expect(check.getByText("하린님의 허락이 필요한 기록 1개")).toBeVisible();
  await page.request.get(`${FAKE}/test/signals?lost=0`);
  await expect(page).toHaveURL(/\/order$/);
  await expect(page.getByLabel("받는 사람")).toBeHidden();
  // Allowed again: what was typed is still there.
  await friend.getByRole("button", { name: "수정하기" }).click();
  await friend.getByLabel("다른 멤버의 종이책에도 담기").check();
  await friend.getByRole("button", { name: "저장" }).click();
  await expect(friend.getByRole("definition")).not.toHaveText(["담지 않음", "보이지 않음"]);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByLabel("받는 사람")).toBeVisible();
  await expect(page.getByLabel("받는 사람")).toHaveValue("김하린");
  await friend.context().close();
});

test("a friend's photo is asked for before the book is given to people outside", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "방장");
  const album = await createAlbum(page, "선물할 앨범");
  const friend = await befriend(page, browser, album, "하린");
  await write(friend, album, ["#3248be"], "첫 바다", "2026-12-18");
  await makeBook(page, album, "우리 선물");
  await put(page, { photo: 1 });
  await saved(page);
  await page.goto(page.url().replace("/edit", "/share"));
  const left = page.getByRole("region", { name: "선물에서 빠지는 기록" });
  await expect(left.getByText("하린님이 앨범 밖에서 보는 것을 허락하지 않은 기록 1개")).toBeVisible();
  await friend.goto(album);
  await left.getByRole("button", { name: "선물 허락 부탁하기" }).click();
  await expect(left.getByText("답을 기다리고 있어요", { exact: false })).toBeVisible();
  await expect(left.getByRole("button", { name: "선물 허락 부탁하기" })).toHaveCount(0);
  // Nobody reloads anything.
  await expect(friend.getByText("방장님이 ‘우리 선물’ 책을 선물할 때 내 기록 1개도 보여 주고 싶어 해요.")).toBeVisible();
  await friend.getByRole("button", { name: "우리 선물 선물 허락하기" }).click();
  await expect(friend.getByText("선물에 보이는 것을 허락했어요.")).toBeVisible();
  await expect(left).toHaveCount(0);
  await friend.getByRole("link", { name: /12월 18일.*기록 보기/ }).click();
  await expect(friend.getByRole("definition")).toHaveText(["보임"]);
  await friend.context().close();
});
