import { readFileSync, rmSync } from "node:fs";
import { type Page, expect, test } from "@playwright/test";
import { bookToPages } from "../lib/print/book";
import type { ImageElement, PageElement, ShapeElement } from "../lib/print/page-schema";
import { FAKE, befriend, createAlbum, signUp } from "./accounts";
import { makeBook, saved as stored } from "./book-steps";
import { measureShift, rasterizePdf } from "./compare";
import { DATA, addPhoto, canvas, drag, items, open, photo, save, saved, setting, tool } from "./lab";

const parts = () => saved().document.spreads[1].elements;
const panel = (page: Page) => page.getByRole("region", { name: "선택한 항목" });
const papers = (page: Page) => page.getByRole("region", { name: "배경" });
const picked = (page: Page) => canvas(page).locator('[aria-pressed="true"][data-element-id]');
async function add(page: Page, tab: string, name: string) {
  await tool(page, "꾸미기");
  const dialog = page.getByRole("dialog", { name: "꾸미기" });
  await dialog.getByRole("button", { name: tab, exact: true }).click();
  await dialog.getByRole("button", { name, exact: true }).click();
  await expect(dialog).toHaveCount(0);
}
test.beforeEach(async ({ page }) => {
  rmSync(DATA, { recursive: true, force: true });
  await page.setViewportSize({ width: 1440, height: 900 });
});

test("what a net caught is dragged by the empty room in it, drawn lines too", async ({ page }) => {
  await open(page);
  await tool(page, "펜");
  await drag(page, [[20, 20], [40, 25], [60, 20]]);
  await drag(page, [[20, 80], [40, 85], [60, 80]]);
  await save(page);
  const before = parts();
  await tool(page, "선택");
  await drag(page, [[10, 10], [50, 60], [75, 95]]);
  await expect(picked(page)).toHaveCount(2);
  await drag(page, [[40, 50], [50, 55], [60, 60]]); // nothing is drawn at 40, 50
  await expect(picked(page)).toHaveCount(2);
  await save(page);
  const after = parts();
  for (const i of [0, 1]) {
    expect(after[i].x - before[i].x).toBeCloseTo(20, 0);
    expect(after[i].y - before[i].y).toBeCloseTo(10, 0);
  }
  // They turn together as well.
  await expect(page.getByTestId("handle-turn")).toBeVisible();
  const turn = (await page.getByTestId("handle-turn").boundingBox())!;
  const all = (await page.getByTestId("area").boundingBox())!;
  await page.mouse.move(turn.x + turn.width / 2, turn.y + turn.height / 2);
  await page.mouse.down();
  await page.mouse.move(all.x + all.width + 200, all.y + all.height / 2, { steps: 4 });
  await page.mouse.up();
  await save(page);
  expect(parts().map((el) => el.rotation)).toEqual([90, 90]);
  await page.keyboard.press("ControlOrMeta+z");
  // A press without a drag lets go, and one thin line alone is caught next to its ink.
  await drag(page, [[60, 60], [60, 60]]);
  await expect(picked(page)).toHaveCount(0);
  await drag(page, [[60, 33.2], [70, 40], [70, 43.2]]);
  await expect(picked(page)).toHaveCount(1);
  await save(page);
  expect(parts()[0].y - after[0].y).toBeCloseTo(10, 0);
  expect(parts()[1].y).toBe(after[1].y);
});

test("decorations are put on the page, coloured, and a stamp keeps its date as text", async ({ page }) => {
  await open(page);
  await add(page, "스티커", "꽃");
  await expect(canvas(page).getByRole("button", { name: "꾸밈 꽃" })).toBeVisible();
  await panel(page).getByRole("button", { name: "초록" }).click();
  await add(page, "도형·선", "하트");
  await setting(page, /^선 굵기/).fill("2");
  await tool(page, "꾸미기");
  const dialog = page.getByRole("dialog", { name: "꾸미기" });
  await dialog.getByRole("button", { name: "날짜", exact: true }).click();
  await dialog.getByLabel("날짜", { exact: true }).fill("2026-12-18");
  await dialog.getByRole("button", { name: /동그란 도장/ }).click();
  await expect(picked(page)).toHaveCount(2);
  await save(page);
  const [flower, heart, ring, date] = parts();
  // Each finds a place of its own.
  expect(Math.hypot(flower.x - heart.x, flower.y - heart.y)).toBeGreaterThan(20);
  expect(Math.hypot(ring.x - heart.x, ring.y - heart.y)).toBeGreaterThan(20);
  expect(flower).toMatchObject({ type: "shape", design: "flower", color: "#4f8a5b" });
  expect(heart).toMatchObject({ design: "heart", lineMm: 2 });
  expect(date).toMatchObject({ type: "text", text: "2026\n12. 18", groupId: ring.groupId });
  expect(date.y + date.h / 2).toBeCloseTo(ring.y + ring.h / 2, 1);
  await expect(page.getByText("글이 상자를 넘쳐요")).toHaveCount(0);
});

test("paper lies under everything and is never in the way", async ({ page }) => {
  await open(page);
  await papers(page).getByRole("button", { name: "모눈" }).click();
  await papers(page).getByRole("button", { name: "하늘색" }).click();
  await papers(page).getByRole("button", { name: "오른쪽", exact: true }).click();
  await papers(page).getByRole("button", { name: "한지" }).click();
  await expect(page.locator("[data-background]").first()).toBeAttached();
  await expect(items(page)).toHaveCount(0);
  await add(page, "도형·선", "별");
  await panel(page).getByRole("button", { name: "맨 뒤로" }).click();
  await drag(page, [[20, 20], [20, 20]]); // pressing the paper lets go instead of selecting it
  await expect(picked(page)).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+a");
  await expect(picked(page)).toHaveCount(1);
  await save(page);
  const shapes = parts() as ShapeElement[];
  expect(shapes.map(({ design, color, x }) => [design, color, x > 100])).toEqual([["paper-grid", "#9db8e8", false], ["paper-fiber", "#9db8e8", true], ["star", "#f4c95d", true]]);
  expect(shapes[2].zIndex).toBeGreaterThan(shapes[1].zIndex);
  await page.keyboard.press("Escape");
  await papers(page).getByRole("button", { name: "양쪽" }).click();
  await papers(page).getByRole("button", { name: "없음" }).click();
  await save(page);
  expect(parts()).toHaveLength(1);
});

test("decorations and instant photos are printed as shown", async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 3 });
  const page = await context.newPage();
  await open(page);
  await addPhoto(page, await photo(2400, 1800));
  await panel(page).getByRole("button", { name: "폴라로이드" }).click();
  await save(page);
  const [framed] = parts() as ImageElement[];
  expect(framed.footMm).toBeGreaterThan(framed.borderMm!);
  // One of each on the open pages, on paper with a pattern.
  const every = ["rect", "rounded", "ellipse", "triangle", "heart", "star", "bubble", "line", "dash", "dots", "wave", "arrow", "tape-plain", "tape-stripe", "tape-dot", "tape-check",
    "sparkle", "flower", "clover", "leaf", "sun", "moon", "cloud", "snow", "smile", "bow", "balloon", "cake", "camera", "stamp-round", "stamp-box"] as const;
  const file = saved();
  const drawn: PageElement[] = every.map((design, i) => ({
    type: "shape", id: design, x: (i < 16 ? 8 : 156) + (i % 4) * 34, y: (i < 16 ? 10 : 112) + Math.floor((i % 16) / 4) * 24, w: 28, h: 20, rotation: i % 3 ? 0 : 12, zIndex: 10 + i,
    design, color: "#b42318", lineMm: design.startsWith("stamp") || i % 2 ? 0.8 : i > 6 ? 0.8 : 0, ...(i % 5 === 0 && { opacity: 0.6 }),
  }));
  const paper: PageElement = { type: "shape", id: "paper", x: -3, y: -3, w: 302, h: 216, rotation: 0, zIndex: -1_000_000, locked: true, design: "paper-grid", color: "#f3ecdd", lineMm: 0 };
  file.document.spreads[1].elements = [paper, framed, ...drawn];
  const response = await page.request.put("/api/lab/book", { data: { expectedRevision: file.revision, document: file.document } });
  expect(response.ok(), await response.text()).toBe(true);
  await page.reload();
  await expect(items(page)).toHaveCount(every.length + 1);
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.locator("image").first().evaluate((el) => new Promise((done) => { const img = new Image(); img.onload = () => done(true); img.src = (el as SVGImageElement).href.baseVal; }))).toBe(true);
  await page.addStyleTag({ content: "[data-book-shade]{display:none}" });
  const screen = await canvas(page).screenshot();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "디지털 PDF" }).click()]);
  const pdf = readFileSync(await download.path());
  let worst = { id: "", shift: 0, difference: 0 };
  for (const number of [2, 3]) {
    const sheet = await rasterizePdf(pdf, number);
    for (const element of bookToPages(saved().document, 0)[number - 1].elements.filter((el) => el.id !== "paper")) {
      const { shiftMm, difference } = await measureShift(screen, sheet, element, number, 0);
      if (shiftMm > worst.shift || difference > worst.difference) worst = { id: element.id, shift: Math.max(shiftMm, worst.shift), difference: Math.max(difference, worst.difference) };
      expect.soft(shiftMm, element.id).toBeLessThanOrEqual(0.3);
      expect.soft(difference, element.id).toBeLessThan(7);
    }
  }
  console.log(`worst: ${JSON.stringify(worst)}`);
  await context.close();
});

test("friends see decorations at once, and none are offered before the database can hold them", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 앨범");
  const friend = await befriend(page, browser, album, "하린");
  const book = await makeBook(page, album, "우리의 겨울");
  await friend.goto(book);
  await expect(canvas(friend)).toBeVisible();
  await papers(page).getByRole("button", { name: "점", exact: true }).click();
  await add(page, "테이프", "줄무늬 테이프");
  await stored(page);
  await expect(canvas(friend).getByRole("button", { name: "꾸밈 줄무늬 테이프" })).toBeVisible();
  await expect(friend.locator("[data-background]").first()).toBeAttached();
  await friend.goto(book.replace("/edit", ""));
  await expect(friend.locator("svg path").first()).toBeAttached();
  // Without the newest SQL the rest still works, and nothing is offered that could not be saved.
  await page.request.get(`${FAKE}/test/missing?rpc=book_part_types`);
  try {
    await page.goto(book);
    await expect(items(page)).toHaveCount(1);
    await expect(page.getByRole("button", { name: "꾸미기", exact: true })).toHaveCount(0);
    await expect(papers(page)).toHaveCount(0);
    await tool(page, "텍스트");
    await page.keyboard.type("그래도 저장돼요");
    await stored(page);
  } finally {
    await page.request.get(`${FAKE}/test/missing`);
  }
  await friend.context().close();
});
