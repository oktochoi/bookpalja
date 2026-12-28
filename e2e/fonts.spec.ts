import { readFileSync, rmSync } from "node:fs";
import { type Page, expect, test } from "@playwright/test";
import { bookToPages } from "../lib/print/book";
import { FONT_IDS } from "../lib/print/fonts";
import type { TextElement } from "../lib/print/page-schema";
import { createAlbum, signUp } from "./accounts";
import { makeBook, saved as stored } from "./book-steps";
import { measureShift, photographPaper, rasterizePdf } from "./compare";
import { DATA, addText, allDrawn, canvas, drag, items, open, save, saved } from "./lab";

const texts = () => saved().document.spreads[1].elements as TextElement[];
const panel = (page: Page) => page.getByRole("region", { name: "선택한 항목" }).filter({ visible: true });
/** The list closes once a font is chosen. */
async function choose(page: Page, name: string) {
  const list = panel(page).getByRole("group", { name: "글꼴 고르기" });
  if (!(await list.count())) await panel(page).getByRole("button", { name: /^글꼴 / }).click();
  await list.getByRole("button", { name, exact: true }).click();
  await expect(list).toHaveCount(0);
}
/** Font files the page has asked for. */
function fetched(page: Page) {
  const files: string[] = [];
  page.on("response", (response) => response.url().endsWith(".woff2") && files.push(response.url()));
  return () => files.filter((url) => /gowun|nanum|gaegu|dokdo|jua|hyeon|myung/i.test(url));
}
test.beforeEach(() => rmSync(DATA, { recursive: true, force: true }));

test("a font is chosen by its look, keeps its weight, and only that one is loaded", async ({ browser }) => {
  for (const width of [1440, 390]) {
    rmSync(DATA, { recursive: true, force: true });
    const page = await browser.newPage({ viewport: { width, height: 900 } }); // nothing cached
    const files = fetched(page);
    await open(page);
    await addText(page, "봄·여름 우리들");
    if (width < 768) await page.getByRole("button", { name: "설정", exact: true }).click();
    await panel(page).getByRole("button", { name: "굵게" }).click();
    await panel(page).getByRole("button", { name: "글꼴 Pretendard" }).click();
    await page.screenshot({ path: `test-results/fonts-${width}.png` });
    const box = (await panel(page).getByRole("group", { name: "글꼴 고르기" }).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(files()).toEqual([]);
    await choose(page, "고운바탕");
    await expect(panel(page).getByRole("button", { name: "글꼴 고운바탕" })).toBeVisible();
    await expect.poll(() => files().length).toBe(1);
    await expect.poll(() => items(page).locator("text").first().evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/gowunBatangBold/i);
    await choose(page, "주아"); // comes in one weight, and has no middle dot
    await expect(panel(page).getByRole("button", { name: /^굵게/ })).toBeDisabled();
    await expect(items(page).locator("text")).toHaveText(["봄", "·", "여름 우리들"]);
    await expect(page.getByText("인쇄할 수 없는 글자가 있어요")).toHaveCount(0);
    if (width < 768) await page.keyboard.press("Escape");
    await save(page);
    expect(texts()[0].fontId).toBe("jua");
    await page.close();
  }
});

test("words in every font are printed where they are shown, and wrap alike while typed", async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 3 });
  const page = await context.newPage();
  await open(page);
  await addText(page, "자리");
  await save(page);
  const file = saved();
  const text = "우리들의 여름, 값진 하루·2026 Summer Trip! 제주에서 보낸 사흘";
  file.document.spreads[1].elements = FONT_IDS.map((fontId, i): TextElement => ({
    type: "text", id: fontId, x: i < 7 ? 12 : 160, y: 8 + (i % 7) * 28, w: 90, h: 22, rotation: 0, zIndex: i, text, fontId, sizePt: 18, lineHeight: 1.6, color: "#22241f", align: "left",
  }));
  const response = await page.request.put("/api/lab/book", { data: { expectedRevision: file.revision, document: file.document } });
  expect(response.ok(), await response.text()).toBe(true);
  await page.reload();
  await expect(items(page)).toHaveCount(FONT_IDS.length);
  await allDrawn(page);
  await page.addStyleTag({ content: "[data-book-shade]{display:none}" });
  const screen = await photographPaper(canvas(page));
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "디지털 PDF" }).click()]);
  const pdf = readFileSync(await download.path());
  let worst = 0;
  for (const number of [2, 3]) {
    const sheet = await rasterizePdf(pdf, number);
    for (const element of bookToPages(saved().document, 0)[number - 1].elements) {
      const { shiftMm, difference } = await measureShift(screen, sheet, element, number, 0);
      worst = Math.max(worst, shiftMm);
      expect.soft(shiftMm, element.id).toBeLessThanOrEqual(0.3);
      expect.soft(difference, element.id).toBeLessThan(12);
    }
  }
  console.log(`worst shift: ${worst}mm`);
  // The box for typing breaks lines in the same places.
  for (const element of texts()) {
    const lines = new Set(await canvas(page).locator(`[data-element-id="${element.id}"] text`).evaluateAll((all) => all.map((el) => el.getAttribute("y"))));
    const at: [number, number] = [element.x + 5, element.y + 4];
    await drag(page, [at, at]);
    await drag(page, [at, at]);
    const typing = page.getByLabel("글 내용");
    await expect(typing).toHaveValue(text);
    const typed = await typing.evaluate((field) => {
      (field as HTMLElement).style.height = "0";
      return Math.round(field.scrollHeight / parseFloat(getComputedStyle(field).lineHeight));
    });
    expect.soft(typed, element.id).toBe(lines.size);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  }
  await context.close();
});

test("a cover keeps its font on the shelf", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 앨범");
  await makeBook(page, album, "우리의 겨울");
  await page.getByRole("button", { name: "뒤표지–앞표지" }).click();
  await items(page).first().click();
  await panel(page).getByRole("button", { name: "글꼴 Pretendard" }).click();
  await choose(page, "개구");
  await stored(page);
  await page.goto(`${album}?tab=books`);
  const title = page.locator("svg text").filter({ hasText: "우리의 겨울" });
  await expect(title).toBeVisible();
  // Bold as the title was before, and really loaded.
  const family = await title.evaluate((el) => getComputedStyle(el).fontFamily);
  expect(family).toMatch(/gaeguBold/i);
  await expect.poll(() => page.evaluate((name) => [...document.fonts].some((font) => font.status === "loaded" && name.includes(font.family.replaceAll('"', ""))), family)).toBe(true);
});
