import { type Page, expect, test } from "@playwright/test";
import { befriend, createAlbum, signUp } from "./accounts";
import { items, makeBook, put, saved, write } from "./book-steps";

const canvas = (page: Page) => page.getByTestId("book-canvas");
const image = (page: Page) => canvas(page).locator('[data-element-type="image"]');
const place = async (page: Page) => (await image(page).getAttribute("transform"))!;
const setting = (page: Page, name: RegExp) => page.getByRole("complementary", { name: "설정" }).getByLabel(name);

test("a friend sees a photo move while it is dragged, and how it was changed", async ({ page, browser }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 앨범");
  await write(page, album, ["#5a7ca8"], "첫눈 온 날", "2026-12-18", () => page.getByLabel("디지털 책에 담아도 좋아요.").check());
  const friend = await befriend(page, browser, album, "하린");
  await friend.setViewportSize({ width: 1440, height: 900 });
  const book = await makeBook(page, album, "우리의 겨울");
  await put(page, { photo: 1 });
  await saved(page);
  await friend.goto(book);
  await expect(items(friend)).toHaveCount(1);
  await expect(page.getByRole("list", { name: /함께 보고 있는 사람/ }).filter({ visible: true })).toBeVisible();

  const stored = async () => JSON.stringify(await (await page.request.get(`/api/books/${book.split("/").at(-2)}`)).json());
  const [before, was] = [await stored(), await place(friend)];
  // Every place the friend sees from here on, to tell a jump back.
  await image(friend).evaluate((el) => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => seen.push(el.getAttribute("transform")!)).observe(el, { attributes: true, attributeFilter: ["transform"] });
  });
  const box = (await image(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 120, y + 40, { steps: 5 });
  await expect.poll(async () => (await place(friend)) === (await place(page))).toBe(true);
  expect(await place(friend)).not.toBe(was);
  expect(await stored()).toBe(before); // seen, and not stored
  await page.mouse.move(x - 200, y + 60, { steps: 5 });
  await page.mouse.up();
  await saved(page);
  await page.waitForTimeout(2500);
  expect(await place(friend)).toBe(await place(page));
  const seen = await friend.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen).not.toContain(was);
  expect(new Set(seen).size).toBe(seen.length);

  // The new looks are stored in a real book: a friend gets them, and they are there again later.
  await setting(page, /^두께/).fill("5");
  await setting(page, /^투명도/).fill("40");
  await page.getByRole("region", { name: "선택한 항목" }).getByRole("button", { name: "잠그기" }).click();
  await saved(page);
  await expect(canvas(friend).getByRole("button", { name: "사진, 잠김" })).toBeVisible();
  await friend.reload();
  await expect(canvas(friend).getByRole("button", { name: "사진, 잠김" })).toBeVisible();
  const now = await stored();
  for (const part of ['"borderMm":5', '"opacity":0.6', '"locked":true']) expect(now).toContain(part);
  await friend.context().close();
});
