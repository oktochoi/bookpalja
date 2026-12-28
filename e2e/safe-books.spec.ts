import { type Page, expect, test } from "@playwright/test";
import { befriend, createAlbum, signUp } from "./accounts";
import { orderFromShelf, saved, visible, write, unprinted } from "./book-steps";

/** A diary of everything in the album, up to where it is confirmed. */
async function diary(page: Page, album: string) {
  await page.goto(`${album}/books/new`);
  await page.getByRole("button", { name: "템플릿으로 시작하기" }).click();
  await page.getByRole("button", { name: /다이어리/ }).click();
  await page.getByRole("button", { name: "모두 고르기" }).click();
}
const frames = (page: Page) => page.getByTestId("book-canvas").getByRole("button", { name: /^꾸밈 .*(네모|테이프)/ });

test("who has to allow printing is known before the book is made, and asked along with it", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "방장");
  const album = await createAlbum(page, "허락 앨범");
  await write(page, album, ["#3248be"], "내 바다", "2026-08-14");
  const friend = await befriend(page, browser, album, "하린");
  await write(friend, album, ["#c0392b"], "하린의 바다", "2026-08-15");
  await unprinted(friend, "하린의 바다"); // from when printing was asked for
  await friend.goto(album);

  await diary(page, album);
  await expect(page.getByText("종이책으로 주문하려면 하린님의 허락이 필요한 기록이에요.")).toBeVisible();
  await page.getByRole("button", { name: "미리보기" }).click();
  await expect(page.getByText("종이책으로 주문하려면 하린님의 허락이 필요해요.")).toBeVisible();
  await expect(page.getByLabel("책을 만들면서 허락 부탁하기")).not.toBeChecked();
  await page.getByLabel("책을 만들면서 허락 부탁하기").check();
  await page.getByRole("button", { name: "이대로 책 만들기" }).click();
  await expect(page.getByTestId("book-canvas")).toBeVisible();
  await expect(friend.getByText("방장님이 ‘허락 앨범’ 종이책에 내 기록 1개를 담고 싶어 해요.")).toBeVisible();
  await page.getByRole("link", { name: "종이책 주문" }).click();
  await expect(page.getByText("하린님의 허락이 필요한 기록 1개")).toBeVisible();
  await expect(page.getByText("허락을 기다리고 있어요.", { exact: false })).toBeVisible();
  await friend.context().close();
});

test("a photo that leaves the album takes its frame along, and the order goes on without reloading", async ({ page, browser }) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, "방장");
  const album = await createAlbum(page, "빈 액자 앨범");
  await write(page, album, ["#3248be"], "남는 바다", "2026-08-15");
  const friend = await befriend(page, browser, album, "하린");
  await write(friend, album, ["#c0392b"], "하린의 바다", "2026-08-14");
  await friend.context().close();
  await diary(page, album);
  await page.getByRole("button", { name: "미리보기" }).click();
  await page.getByRole("button", { name: "이대로 책 만들기" }).click();
  const canvas = page.getByTestId("book-canvas");
  await expect(canvas.locator("image")).toHaveCount(2);
  expect(await frames(page).count()).toBeGreaterThan(3);
  const all = await frames(page).count();

  // All of it by links, as people do, so that the editor is the one that was open before.
  await page.getByRole("link", { name: /^앨범으로/ }).first().click();
  await page.getByRole("link", { name: "멤버 초대·관리" }).first().click();
  await page.getByRole("button", { name: "하린 내보내기" }).click();
  await page.getByRole("button", { name: "내보내기", exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByRole("button", { name: "하린 내보내기" })).toHaveCount(0);
  await page.getByRole("link", { name: /^← 빈 액자 앨범/ }).click();
  await page.getByRole("link", { name: /^우리의 책/ }).click();
  await orderFromShelf(page, "빈 액자 앨범");
  await expect(page.getByText(/더 이상 쓸 수 없는 사진이나 글/)).toBeVisible();
  await page.getByRole("link", { name: "책 열기" }).click();
  await expect(visible(page, /사진과 글이 빠졌어요/)).toBeVisible();
  await expect(canvas.locator("image")).toHaveCount(1);
  await expect.poll(() => frames(page).count()).toBeLessThan(all);
  await saved(page);
  await page.getByRole("link", { name: "종이책 주문" }).click();
  await expect(page.getByRole("button", { name: "주소 적기" })).toBeVisible();
  await expect(page.getByText("빈 액자만 남았어요", { exact: false })).toHaveCount(0);
});

test("a photo that does not arrive keeps its place and can be asked for again", async ({ page }) => {
  await signUp(page, "방장");
  const album = await createAlbum(page, "끊긴 앨범");
  await write(page, album, ["#3248be"], "한 장", "2026-08-14");
  const first = page.getByRole("button", { name: /크게 보기/ }).locator("img");
  await expect.poll(() => first.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
  const before = await first.boundingBox();
  await page.route("**/api/photos/**", (route) => route.abort());
  await page.reload();
  const trouble = page.getByRole("button", { name: "다시 불러오기" });
  await expect(trouble).toBeVisible();
  const place = page.getByRole("button", { name: /크게 보기/ }).locator("img");
  await expect(place).toHaveAttribute("alt", "불러오지 못한 사진");
  expect(await place.boundingBox()).toMatchObject({ width: before!.width, height: before!.height });
  // Large, over the page, it has a button of its own.
  await page.getByRole("button", { name: /크게 보기/ }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "다시 불러오기" })).toBeVisible();
  await page.unroute("**/api/photos/**");
  await page.getByRole("dialog").getByRole("button", { name: "다시 불러오기" }).click();
  await expect(page.getByRole("dialog").getByAltText(/방장의 사진/)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "닫기" }).click();
  await trouble.click();
  await expect(place).toHaveAttribute("alt", "");
  await expect(trouble).toHaveCount(0);
  await expect.poll(() => place.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});
