import { readFileSync, rmSync } from "node:fs";
import { type Page, expect, test } from "@playwright/test";
import sharp from "sharp";
import type { PageDocument, PageElement } from "../lib/print/page-schema";
import { measureShift, rasterizePdf } from "./compare";

const SAVED = ".poc-data/e2e/page.json";
const saved = () => JSON.parse(readFileSync(SAVED, "utf8")) as { revision: number; document: PageDocument };
const canvas = (page: Page) => page.getByTestId("page-canvas");

async function photo(width: number, height: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#dfe6f5"/>
    <circle cx="${width * 0.4}" cy="${height * 0.45}" r="${height * 0.3}" fill="#3248be"/><rect x="${width * 0.6}" y="${height * 0.2}" width="${width * 0.2}" height="${height * 0.6}" fill="#c0392b"/></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 95 }).toBuffer();
}

async function open(page: Page) {
  await page.goto("/lab/page-editor");
  await expect(canvas(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
async function addPhoto(page: Page, buffer: Buffer) {
  await page.getByLabel("사진 추가").setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer });
  await expect(page.locator("[data-element-id] image").last()).toBeVisible();
}
async function save(page: Page) {
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("저장됨");
}
/** Client pixels for a page position in mm. */
async function at(page: Page, x: number, y: number) {
  return canvas(page).evaluate((svg, [px, py]) => {
    const p = new DOMPoint(px, py).matrixTransform((svg as SVGSVGElement).getScreenCTM()!);
    return { x: p.x, y: p.y };
  }, [x, y]);
}
async function drag(page: Page, points: [number, number][]) {
  const [first, ...rest] = await Promise.all(points.map(([x, y]) => at(page, x, y)));
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (const p of rest) await page.mouse.move(p.x, p.y);
  await page.mouse.up();
}

test.beforeEach(() => rmSync(".poc-data/e2e", { recursive: true, force: true }));

test("screen and PDF match after edit, save and reload", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1200 }, deviceScaleFactor: 2.5 });
  const page = await context.newPage();
  await open(page);
  await addPhoto(page, await photo(2400, 1800));
  await page.getByLabel(/^회전/).fill("8");
  await page.getByLabel(/^확대/).fill("1.5");
  await page.getByRole("button", { name: "글 추가" }).click();
  await page.getByLabel("내용").fill("우리가 함께 걸었던 그 여름밤, 바다 냄새와 웃음소리가 아직도 선명해. AVATAR To 1997 office\n다음에도 꼭 같이 가자!");
  await page.getByRole("button", { name: "펜", exact: true }).click();
  await drag(page, Array.from({ length: 40 }, (_, i): [number, number] => [40 + i * 1.7, 188 + 6 * Math.sin(i / 4)]));
  await save(page);
  const before = saved().document;
  expect(before.elements.map((e) => e.type)).toEqual(["image", "text", "stroke"]);

  await page.reload();
  await expect(page.getByRole("status")).toHaveText("저장됨");
  await expect(page.locator("[data-element-id]")).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  await page.getByLabel(/안내선/).uncheck();

  for (const [button, format] of [["디지털 PDF", "digital"], ["인쇄 후보 PDF", "print"]] as const) {
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: button }).click();
    const pdf = readFileSync(await (await download).path());
    const bleed = format === "print" ? 3 : 0;
    const paper = await rasterizePdf(pdf);
    const screen = await canvas(page).screenshot();
    for (const element of before.elements) {
      const { shiftMm, difference } = await measureShift(screen, paper, element, bleed);
      console.log(`${format} ${element.type}: shift ${shiftMm.toFixed(2)}mm, difference ${difference.toFixed(1)}/255`);
      expect(shiftMm).toBeLessThanOrEqual(0.3);
      expect(difference).toBeLessThan(6);
    }
  }
  await context.close();
});

test("the same edits give the same coordinates at every screen size", async ({ page }) => {
  const results: PageElement[] = [];
  for (const width of [390, 768, 1440]) {
    rmSync(".poc-data/e2e", { recursive: true, force: true });
    await page.setViewportSize({ width, height: 1200 });
    await open(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "글 추가" }).click();
    await drag(page, [[60, 150], [65, 120], [70, 100]]); // move by +10, -50
    await drag(page, [[146, 120], [140, 125], [126, 130]]); // bottom-right handle by -20, +10
    await save(page);
    results.push(saved().document.elements[0]);

    const stored = readFileSync(SAVED, "utf8");
    await page.setViewportSize({ width: 600, height: 900 });
    await page.reload();
    await expect(page.locator("[data-element-id]")).toHaveCount(1);
    expect(readFileSync(SAVED, "utf8")).toBe(stored);
  }
  for (const element of results) {
    const expected = { x: 22, y: 90, w: 104, h: 40 };
    for (const key of ["x", "y", "w", "h"] as const) {
      expect(Math.abs(element[key] - expected[key]), `${key}: ${element[key]}`).toBeLessThanOrEqual(0.3);
    }
  }
});

test("keyboard still moves an element after resizing, even past the page edge", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await open(page);
  await page.getByRole("button", { name: "글 추가" }).click();
  await page.locator("[data-element-id]").focus();
  await drag(page, [[136, 170], [150, 200], [154, 215]]); // corner now outside the page
  await drag(page, [[154, 215], [150, 200], [146, 190]]); // and can be brought back
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Shift+ArrowUp");
  await save(page);
  const { x, y, w, h } = saved().document.elements[0];
  expect([x, y]).toEqual([11, 135]);
  expect(Math.abs(w - 134)).toBeLessThanOrEqual(0.3);
  expect(Math.abs(h - 50)).toBeLessThanOrEqual(0.3);
});

test("shows why a photo was refused and warns about low resolution", async ({ page }) => {
  await open(page);
  await page.getByLabel("사진 추가").setInputFiles({ name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a photo") });
  await expect(page.getByRole("alert").filter({ hasText: "JPEG, PNG, WebP" })).toBeVisible();
  await addPhoto(page, await photo(400, 300));
  await expect(page.getByText(/인쇄하면 흐릴 수 있어요.*102ppi/)).toBeVisible();
});

test("does not overwrite a page saved in another window", async ({ page, context }) => {
  const other = await context.newPage();
  await open(page);
  await open(other);
  await page.getByRole("button", { name: "글 추가" }).click();
  await save(page);
  await other.getByRole("button", { name: "펜", exact: true }).click();
  await drag(other, [[20, 20], [40, 40], [60, 20]]);
  await other.getByRole("button", { name: "저장", exact: true }).click();
  await expect(other.getByRole("alert").filter({ hasText: "다른 창에서 먼저 저장" })).toBeVisible();
  expect(saved().document.elements.map((e) => e.type)).toEqual(["text"]);
});

test("records stylus pressure and ignores the resting palm", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "펜", exact: true }).click();
  // Chrome cannot fake a real stylus here, so dispatch the events it would send.
  await canvas(page).evaluate((svg) => {
    svg.setPointerCapture = () => {};
    const box = svg.getBoundingClientRect();
    const send = (type: string, pointerType: string, pointerId: number, i: number, pressure: number) =>
      svg.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, pointerId, pressure, button: 0, clientX: box.x + 60 + i * 5, clientY: box.y + 80 }));
    send("pointerdown", "pen", 7, 0, 0.1);
    send("pointerdown", "touch", 8, 30, 0.5);
    for (let i = 1; i < 20; i++) send("pointermove", "pen", 7, i, i / 20);
    send("pointerup", "pen", 7, 20, 0);
    send("pointerdown", "touch", 9, 30, 0.5);
    send("pointerup", "touch", 9, 30, 0);
  });
  await save(page);
  const elements = saved().document.elements;
  expect(elements).toHaveLength(1);
  const stroke = elements[0];
  if (stroke.type !== "stroke") throw new Error("expected a stroke");
  expect(stroke.pressureSource).toBe("pen");
  expect(stroke.points[0][2]).toBeCloseTo(0.1, 2);
  expect(stroke.points.at(-1)![2]).toBeCloseTo(0.95, 2);
});
