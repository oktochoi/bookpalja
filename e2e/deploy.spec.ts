import { expect, test } from "@playwright/test";

test("an address that does not exist says so and leads back", async ({ page }) => {
  const answer = await page.goto("/help/nothing-here");
  expect(answer!.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "찾는 페이지가 없어요." })).toBeVisible();
  await page.getByRole("link", { name: "내 책장으로" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Flibrary$/);
});

test("other sites cannot frame the pages or learn their addresses", async ({ request }) => {
  for (const path of ["/", "/login", "/invite/abc", "/api/books/x"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'self'");
    expect(headers["referrer-policy"], path).toBe("same-origin");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["x-powered-by"], path).toBeUndefined();
  }
});
