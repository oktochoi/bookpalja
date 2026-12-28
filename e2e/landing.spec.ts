import { expect, test } from "@playwright/test";

test("example books take turns in one place", async ({ page }) => {
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const section = page.locator("section").filter({ has: page.getByRole("tablist", { name: "이런 책을 만들 수 있어요." }) });
    const heights = new Set<number>();
    for (const [name, title] of [["여행", "바다까지 세 시간"], ["모임", "산악부 스물한 번째 가을"], ["둘이서", "둘의 토요일"]]) {
      await page.getByRole("tab", { name }).click();
      await expect(page.getByRole("tab", { selected: true })).toHaveText(name);
      const book = page.getByRole("tabpanel"); // once the last one has faded, the others are hidden to everyone
      await expect(book.getByRole("heading")).toHaveText([title]);
      await expect(book.getByRole("img")).toHaveCount(2);
      await expect.poll(() => book.getByRole("img").evaluateAll((all) => all.every((image) => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
      heights.add((await section.boundingBox())!.height);
    }
    expect(heights.size, `${width}`).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.getByRole("tab", { name: "둘이서" }).press("ArrowRight");
  await expect(page.getByRole("tab", { name: "여행" })).toBeFocused();
  await expect(page.getByRole("tabpanel")).toContainText(["바다까지 세 시간"]);
  await page.keyboard.press("End");
  await expect(page.getByRole("tabpanel")).toContainText(["둘의 토요일"]);
});
