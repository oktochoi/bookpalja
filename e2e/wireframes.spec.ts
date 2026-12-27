import { expect, test } from "@playwright/test";
import { type ScreenId, screens, wireframeHref } from "../features/wireframes/screens";

for (const id of Object.keys(screens) as ScreenId[]) {
  test(`${screens[id].code} fits every width in every state`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    page.on("pageerror", (error) => errors.push(error.message));
    for (const state of Object.keys(screens[id].states)) {
      await page.goto(wireframeHref(id, state));
      await expect(page.locator("h1")).toHaveCount(1);
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(overflow, `${state} at ${width}px`).toBeLessThanOrEqual(0);
        if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${id}-${state}-${width}.png`, fullPage: id !== "book-editor", caret: "initial" });
      }
    }
    expect(errors).toEqual([]);
  });
}

test("book consent needs shared visibility, and print needs digital", async ({ page }) => {
  await page.goto(wireframeHref("memory-new"));
  const digital = page.getByLabel(/디지털 포토북에 포함/);
  const print = page.getByLabel(/실물 인쇄에 포함/);
  await expect(page.getByLabel("나만 보기")).toBeChecked();
  await expect(digital).toBeDisabled();
  await page.getByLabel(/함께 보기/).check();
  await expect(digital).not.toBeChecked();
  await expect(print).toBeDisabled();
  await digital.check();
  await print.check();
  await digital.uncheck();
  await expect(print).not.toBeChecked();
  await expect(page.getByRole("button", { name: "기록 남기기" })).toBeDisabled();
  await page.getByRole("button", { name: "사진 선택하기" }).click();
  await expect(page.getByRole("button", { name: "기록 남기기" })).toBeEnabled();
});

test("the editor shows facing pages on PC and one page on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(wireframeHref("book-editor"));
  const pages = page.getByRole("main").getByRole("button", { name: /(쪽|표지) 선택$/ });
  await expect(pages).toHaveCount(2);
  await expect(page.getByText("6–7쪽 / 16쪽")).toBeVisible();
  const selected = page.getByRole("button", { name: "6쪽 선택" });
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  expect(await selected.evaluate((el) => getComputedStyle(el).boxShadow)).toContain("rgb(23, 23, 23)");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(pages).toHaveCount(1);
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "이전 쪽" }).click();
  await expect(page.getByRole("button", { name: "앞표지 선택" })).toBeVisible();
  await expect(page.getByRole("button", { name: "이전 쪽" })).toBeDisabled();
});

test("the whole page stays visible while a tool panel is open", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(wireframeHref("book-editor"));
  await page.getByRole("button", { name: "글", exact: true }).click();
  const paper = (await page.getByRole("button", { name: "6쪽 선택" }).boundingBox())!;
  const controls = (await page.getByRole("button", { name: "다음 쪽" }).boundingBox())!;
  expect(paper.height).toBeGreaterThan(150);
  expect(paper.width / paper.height).toBeCloseTo(148 / 210, 2);
  expect(paper.y + paper.height).toBeLessThanOrEqual(controls.y);
});
