import { type Page, devices, expect, test } from "@playwright/test";
import { createAlbum, file, jpeg, signUp } from "./accounts";
import { items, makeBook, put, saved } from "./book-steps";

/** Safari's own engine, with fingers. Needs `npx playwright install webkit` once. */
test.use({ ...devices["iPhone 13"], channel: "" });

/** Two fingers that were together move apart, as seen by the page. */
const spread = (page: Page, on: string, by: number) => page.locator(on).first().evaluate((el, by) => {
  Element.prototype.setPointerCapture = () => {}; // there are no real fingers
  const { left, top, width, height } = el.getBoundingClientRect();
  const [x, y] = [left + width / 2, top + height / 2];
  const send = (type: string, id: number, at: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: "touch", isPrimary: id === 11, clientX: at, clientY: y }));
  send("pointerdown", 11, x - 30);
  send("pointerdown", 12, x + 30);
  send("pointermove", 11, x - 30 * by);
  send("pointermove", 12, x + 30 * by);
  send("pointerup", 11, x - 30 * by);
  send("pointerup", 12, x + 30 * by);
}, by);

/** Safari does not follow `touch-action` on parts of a drawing, so the page itself has to refuse to scroll while something is held. */
const refusesScroll = (page: Page, held: boolean) => page.locator('[data-element-type="image"]').first().evaluate((part, held) => {
  Element.prototype.setPointerCapture = () => {};
  const send = (type: string) => part.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 5, pointerType: "touch", clientX: 200, clientY: 300 }));
  if (held) send("pointerdown");
  const move = new Event("touchmove", { bubbles: true, cancelable: true });
  part.dispatchEvent(move);
  if (held) send("pointercancel");
  return move.defaultPrevented;
}, held);

test("photos are chosen, looked at closely, put in order and edited in a book by finger", async ({ page }) => {
  test.slow();
  await signUp(page, "옥토");
  // Each page is ready before a finger comes; writing the same address again counts as going somewhere here.
  const goto = page.goto.bind(page);
  page.goto = async (to) => { await page.waitForLoadState("networkidle"); await page.waitForTimeout(500); return goto(to, { waitUntil: "networkidle" }); };
  const album = await createAlbum(page, "아이폰");
  await page.goto(`${album}/memories/new`);
  // The finger meets the input itself, all over the place to press.
  const chooser = page.waitForEvent("filechooser");
  const place = (await page.locator("label", { hasText: "사진 고르기" }).boundingBox())!;
  await page.touchscreen.tap(place.x + 12, place.y + 12);
  await (await chooser).setFiles(await Promise.all(["#3248be", "#c0392b", "#f4c86b", "#27ae60"].map(async (color, i) => file(`${i}.jpg`, await jpeg(900, 1200, color)))));
  await expect(page.getByAltText(/고른 사진/)).toHaveCount(4);
  // All of them at once, without moving anything sideways.
  for (const i of [1, 2, 3, 4]) {
    const box = (await page.getByAltText(`고른 사진 ${i}`, { exact: true }).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ip1.png` });
  await page.getByRole("button", { name: "사진 3 크게 보기" }).tap();
  if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOTS}/ip2.png` }); }
  const large = page.getByRole("dialog", { name: "고른 사진 크게 보기" });
  await large.getByRole("button", { name: "확대", exact: true }).tap();
  await expect(large.getByRole("button", { name: "원래 크기로" })).toBeVisible();
  await large.getByRole("button", { name: "원래 크기로" }).tap();
  await spread(page, "dialog[open] .touch-none img", 2);
  await expect(large.getByRole("button", { name: "원래 크기로" })).toBeVisible();
  await large.getByRole("button", { name: "대표로" }).tap();
  await expect(large.getByText("1 / 4 · 대표 사진")).toBeVisible();
  await large.getByRole("button", { name: "빼기", exact: true }).tap();
  await expect(large.getByText("1 / 3 · 대표 사진")).toBeVisible();
  await large.getByRole("button", { name: "닫기" }).tap();
  await page.getByRole("button", { name: "기록 남기기" }).tap();
  await expect(page).toHaveURL(album);
  await expect(page.getByRole("article").locator("img")).toHaveCount(3);

  await makeBook(page, album, "책");
  await put(page, { photo: 1 });
  await saved(page);
  const photo = items(page).last();
  expect(await refusesScroll(page, true)).toBe(true);
  expect(await refusesScroll(page, false)).toBe(false);
  const before = (await photo.boundingBox())!;
  await spread(page, '[data-element-type="image"]', 1.4);
  await expect.poll(async () => Math.round(((await photo.boundingBox())!.width / before.width) * 10) / 10).toBe(1.4);
  await page.getByRole("button", { name: "실행 취소" }).tap();
  await expect.poll(async () => Math.round((await photo.boundingBox())!.width - before.width)).toBe(0);
});
