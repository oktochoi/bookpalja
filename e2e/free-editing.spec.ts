import { readFileSync, rmSync } from "node:fs";
import { type Page, expect, test } from "@playwright/test";
import { bookToPages } from "../lib/print/book";
import type { ImageElement } from "../lib/print/page-schema";
import { measureShift, photographPaper, rasterizePdf } from "./compare";
import { DATA, addPhoto, addText, allDrawn, canvas, drag, items, open, openBoth, photo, save, saved, setting, tool } from "./lab";

const parts = () => saved().document.spreads[1].elements;
const panel = (page: Page) => page.getByRole("region", { name: "선택한 항목" });
const act = (page: Page, name: string) => panel(page).getByRole("button", { name, exact: true }).click();
const picked = (page: Page) => canvas(page).locator('[aria-pressed="true"][data-element-id]');
const undo = (page: Page) => page.keyboard.press("ControlOrMeta+z");

test.beforeEach(async ({ page }) => {
  rmSync(DATA, { recursive: true, force: true });
  await page.setViewportSize({ width: 1440, height: 900 });
});

// A 4:3 photo lands on page 3 at x 167, y 20, 110 x 82.5.
test("a photo is turned, sized by corner and side, and cut", async ({ page }) => {
  await open(page);
  await addPhoto(page, await photo(2400, 1800));
  await drag(page, [[277, 102.5], [285, 108], [255, 86]]); // the corner keeps its shape
  await save(page);
  let [el] = parts() as ImageElement[];
  expect(el.w / el.h).toBeCloseTo(4 / 3, 2);
  expect([el.x, el.y]).toEqual([167, 20]);
  expect(el.crop).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  await undo(page);
  await drag(page, [[277, 61], [260, 61], [237, 61]]); // a side does not, and the photo is not squeezed
  await save(page);
  [el] = parts() as ImageElement[];
  expect(el.w).toBeCloseTo(70, 0);
  expect(el.h).toBe(82.5);
  expect(el.crop.w).toBeCloseTo(70 / 110, 1);
  await undo(page);

  await drag(page, [[222, 9], [250, 20], [300, 61]]); // from above to the right: a quarter
  await save(page);
  expect(parts()[0].rotation).toBe(90);
  await undo(page);

  // Pressed twice, the photo moves inside its frame and the frame over the photo.
  await canvas(page).locator("[data-element-id]").dblclick();
  await expect(page.getByTestId("crop")).toBeVisible();
  await expect(page.getByTestId("handle-turn")).toHaveCount(0);
  await drag(page, [[277, 102.5], [250, 90], [222, 61.25]]);
  await drag(page, [[190, 40], [185, 38], [179, 36]]);
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("crop")).toHaveCount(0);
  await save(page);
  [el] = parts() as ImageElement[];
  for (const [got, want] of [[el.x, 167], [el.y, 20], [el.w, 55], [el.h, 41.25]]) expect(Math.abs(got - want)).toBeLessThan(0.5);
  expect(el.crop.w).toBeCloseTo(0.5, 1);
  expect(el.crop.x).toBeCloseTo(0.1, 1);
  expect(el.crop.y).toBeCloseTo(4 / 82.5, 1);
  await undo(page);
  await undo(page);
  await save(page);
  expect((parts()[0] as ImageElement).crop).toEqual({ x: 0, y: 0, w: 1, h: 1 });
});

test("things hold on to lines while they are dragged, unless Alt is held", async ({ page }) => {
  await open(page);
  await addPhoto(page, await photo(2400, 1800));
  // Its middle comes close to the middle of the left page.
  await drag(page, [[200, 50], [150, 50], [53.2, 60]], []);
  await expect(page.getByTestId("guides")).toHaveCount(0);
  await save(page);
  expect(parts()[0].x).toBe(74 - 55);
  await drag(page, [[50, 60], [60, 60], [51.2, 60]]);
  await save(page);
  expect(parts()[0].x).toBeCloseTo(20.2, 0);
  expect(parts()[0].x).not.toBe(19);
  await page.mouse.move(400, 400);
  await expect(canvas(page).getByTestId("guides")).toHaveCount(0);
});

test("several things are selected, grouped, copied, locked, layered and lined up", async ({ page }) => {
  await open(page);
  await tool(page, "펜");
  await drag(page, [[20, 20], [40, 25], [60, 20]]);
  await drag(page, [[20, 60], [40, 65], [60, 60]]);
  await tool(page, "선택");
  await addText(page, "가운데"); // on the left page
  await page.keyboard.press("Escape");
  await expect(picked(page)).toHaveCount(0);

  await drag(page, [[10, 10], [50, 40], [70, 75]]); // a net around the two lines
  await expect(picked(page)).toHaveCount(2);
  await act(page, "묶기");
  await page.keyboard.press("Escape");
  await drag(page, [[30, 22.5], [50, 33], [50, 43]]); // one of them takes the other along
  await expect(picked(page)).toHaveCount(2);
  await save(page);
  const [a, b, words] = parts();
  expect(a.groupId).toBeTruthy();
  expect([a.groupId, a.y - 20 > 15, b.y - 60 > 15]).toEqual([b.groupId, true, true]);
  expect(words.groupId ?? null).toBeNull();

  await page.keyboard.press("ControlOrMeta+d");
  await expect(items(page)).toHaveCount(5);
  await expect(picked(page)).toHaveCount(2);
  await save(page);
  expect(parts()[3].groupId).toBe(parts()[4].groupId);
  expect(parts()[3].groupId).not.toBe(a.groupId);
  await page.keyboard.press("Delete");
  await expect(items(page)).toHaveCount(3);

  // Shift takes one more along; they line up on the left.
  await items(page).nth(0).focus();
  await items(page).nth(2).click({ modifiers: ["Shift"], position: { x: 4, y: 4 } });
  await expect(picked(page)).toHaveCount(3);
  await page.getByRole("button", { name: "왼쪽 맞춤" }).click();
  await save(page);
  expect(new Set(parts().map((el) => Math.round(el.x))).size).toBe(1);

  // What is locked stays, whatever is tried.
  await page.keyboard.press("Escape");
  await items(page).nth(2).focus();
  await act(page, "잠그기");
  const before = await items(page).nth(2).getAttribute("transform");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Delete");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("글 내용")).toHaveCount(0);
  await expect(page.getByTestId("handle-1-1")).toHaveCount(0);
  const box = (await items(page).nth(2).boundingBox())!;
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + 80, { steps: 3 });
  await page.mouse.up();
  await expect(items(page)).toHaveCount(3);
  expect(await items(page).nth(2).getAttribute("transform")).toBe(before);
  await act(page, "잠금 풀기");
  const name = await items(page).nth(2).getAttribute("data-element-id");
  await act(page, "맨 뒤로");
  await expect(items(page).first()).toHaveAttribute("data-element-id", name!);
  await act(page, "한 칸 앞으로");
  await expect(items(page).nth(1)).toHaveAttribute("data-element-id", name!);
  await undo(page);
  await expect(items(page).first()).toHaveAttribute("data-element-id", name!);
});

test("borders, round corners, see-through photos and spaced letters are printed as shown", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 3 });
  const page = await context.newPage();
  await open(page);
  await addPhoto(page, await photo(2400, 1800));
  await setting(page, /^두께/).fill("5");
  await setting(page, "테두리 색").fill("#2f7a4f");
  await setting(page, /^모서리/).fill("12");
  await setting(page, /^투명도/).fill("40");
  await setting(page, /^회전/).fill("5");
  await addText(page, "띄엄띄엄 쓴 글자도 종이에서 같은 자리에 있어야 해요.");
  await setting(page, /^자간/).fill("0.2");
  await setting(page, /^행간/).fill("2");
  await drag(page, [[40, 200], [40, 200]]); // press empty paper
  await save(page);
  await page.addStyleTag({ content: "[data-book-shade]{display:none}" });
  await allDrawn(page);
  const screen = await photographPaper(canvas(page));
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "디지털 PDF" }).click()]);
  const paper = await rasterizePdf(readFileSync(await download.path()), 3);
  const elements = bookToPages(saved().document, 0)[2].elements;
  expect(elements.map((el) => el.type)).toEqual(["image", "text"]);
  for (const element of elements) {
    const { shiftMm, difference } = await measureShift(screen, paper, element, 3, 0);
    console.log(`${element.type}: shift ${shiftMm.toFixed(2)}mm, difference ${difference.toFixed(1)}/255`);
    expect(shiftMm).toBeLessThanOrEqual(0.3);
    expect(difference).toBeLessThan(6);
  }
  await context.close();
});

test("new things cover nothing: they go beside, get smaller, take the other page, or ask for a place", async ({ page }) => {
  await open(page);
  const wideOne = await photo(2400, 1800);
  await addText(page, "먼저 쓴 글"); // page 3, y 145
  await addPhoto(page, wideOne); // above it, where it always went
  await page.keyboard.press("Escape");
  await addPhoto(page, wideOne); // no more room here
  await save(page);
  const boxes = () => parts().map(({ x, y, w, h }) => ({ x, y, w, h }));
  const apart = () => boxes().every((a, i) => boxes().every((b, j) => i === j || a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y));
  expect(boxes()[1]).toMatchObject({ x: 167, y: 20 });
  expect(boxes()[2].x).toBeLessThan(148);
  expect(apart()).toBe(true);
  // A photo over all of both pages leaves no room.
  await act(page, "양쪽 가득");
  await tool(page, "텍스트");
  const ask = page.getByRole("status").filter({ hasText: "빈자리가 없어요. 놓을 곳을 눌러 주세요." });
  await expect(ask).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ask).toHaveCount(0);
  await expect(items(page)).toHaveCount(3);
  await tool(page, "텍스트");
  await drag(page, [[74, 60], [74, 60]]);
  await expect(ask).toHaveCount(0);
  await page.getByLabel("글 내용").fill("여기에");
  await page.keyboard.press("Escape");
  await save(page);
  const last = parts().at(-1)!;
  expect(Math.abs(last.x + last.w / 2 - 74)).toBeLessThanOrEqual(0.5);
  expect(last.zIndex).toBeGreaterThan(Math.max(...parts().slice(0, -1).map((el) => el.zIndex)));
});

test("one line of words is dragged by its letters, at any width, and is never flattened", async ({ page }) => {
  for (const width of [1440, 390]) {
    rmSync(DATA, { recursive: true, force: true });
    await page.setViewportSize({ width, height: 900 });
    await openBoth(page);
    await addText(page, "한 줄");
    await drag(page, [[163, 147], [170, 130], [173, 117]]); // the first letter, where a corner used to be
    await save(page);
    const [el] = parts();
    expect([Math.round(el.x), Math.round(el.y), el.w, el.h]).toEqual([172, 115, 120, 10]);
  }
});

test("a text box stays as high as its words, and its size can be written", async ({ page }) => {
  await open(page);
  await addText(page, "하나\n둘\n셋\n넷");
  await drag(page, [[286, 176], [286, 150], [286, 120]]);
  await save(page);
  expect(parts()[0].h).toBeGreaterThan(27);
  const size = setting(page, "글자 크기 숫자로 쓰기");
  await size.fill("1"); // half written
  await size.fill("18");
  await size.blur();
  await save(page);
  expect(parts()[0]).toMatchObject({ sizePt: 18 });
  await size.fill("900");
  await size.blur();
  await expect(size).toHaveValue("18");
});

test("a phone shows the page that is written on, and the whole book afterwards", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.getByRole("button", { name: "펼침", exact: true }).click();
  await tool(page, "텍스트");
  await expect(page.getByLabel("글 내용")).toBeFocused();
  await expect(canvas(page)).toHaveAttribute("viewBox", /^(0|148) 0 148 210$/);
  // What a keyboard leaves of the screen still shows the whole page.
  await page.setViewportSize({ width: 390, height: 480 });
  const paper = async () => (await canvas(page).boundingBox())!;
  await expect.poll(async () => (await paper()).y + (await paper()).height).toBeLessThanOrEqual(480);
  expect((await paper()).height).toBeGreaterThan(150);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("글 내용").fill("바다");
  await page.getByRole("button", { name: "완료" }).click();
  await expect(canvas(page)).toHaveAttribute("viewBox", "0 0 296 210");
});
