import { type Page, expect, test } from "@playwright/test";
import { createAlbum, signUp } from "./accounts";
import { makeBook } from "./book-steps";

const footer = (page: Page) => page.getByRole("contentinfo").filter({ visible: true });
/** Below everything else, at the bottom of a short page, over nothing, and inside the width. */
async function fits(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "중이에요", visible: true })).toHaveCount(0);
  await expect(footer(page)).toHaveCount(1);
  const at = await page.evaluate(() => {
    const [foot, main] = ["footer", "main"].map((name) => [...document.querySelectorAll(name)].find((node) => node.getClientRects().length)!.getBoundingClientRect());
    const page = document.documentElement;
    return { end: Math.abs(foot.bottom + scrollY - Math.max(page.scrollHeight, innerHeight)), gap: Math.abs(foot.top - main.bottom), wide: page.scrollWidth - innerWidth };
  });
  const where = `${path} at ${page.viewportSize()!.width}`;
  expect(at.end, where).toBeLessThanOrEqual(1); // heights are whole pixels to the browser, not to the layout
  expect(at.gap, where).toBeLessThanOrEqual(1);
  expect(at.wide, where).toBeLessThanOrEqual(0);
}

test("every link in the footer opens, without an account where it can", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("준비하고 있어요", { exact: false })).toHaveCount(0);
  const links = await footer(page).getByRole("link").evaluateAll((all) => all.map((link) => [link.textContent, link.getAttribute("href")]));
  expect(links.slice(1)).toEqual([["모아 소개", "/about"], ["내 책장", "/library"], ["이용 안내", "/help"], ["자주 묻는 질문", "/help#faq"], ["라이선스", "/licenses"]]);
  for (const [, href] of links) {
    await page.goto("about:blank"); // an address that differs in its # only would not be asked for
    expect((await page.goto(href!))!.status(), href!).toBe(200);
    await expect(page).toHaveURL(href === "/library" ? /\/login\?next=%2Flibrary$/ : new RegExp(`${href!.replace("/", "\\/")}$`));
  }
  await page.goto("/help#faq");
  await expect(page.getByRole("heading", { name: "자주 묻는 질문" })).toBeInViewport();
  await page.getByText("초대받은 사람도 꼭 가입해야 하나요?").click();
  await expect(page.getByText("이름만 적으면 참여를 요청할 수 있어요.", { exact: false })).toBeVisible();
});

test("undecided pages open only as drafts and are not linked", async ({ page }) => {
  for (const path of ["/contact", "/terms", "/privacy"]) {
    await page.goto(path);
    await expect(page.getByRole("note")).toContainText("개발용 초안");
    await expect(footer(page).locator(`a[href="${path}"]`)).toHaveCount(0);
  }
});

test("the footer ends the pages to read, and stays away from those to work in", async ({ page }) => {
  test.setTimeout(90_000);
  const open = ["/", "/login", "/signup", "/auth/forgot-password", "/about", "/help", "/licenses", "/terms", "/privacy"];
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of open) await fits(page, path);
  }
  await signUp(page, "옥토");
  const album = new URL(await createAlbum(page, "우리의 겨울")).pathname;
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/library", "/albums/new", album, `${album}/friends`, `${album}/edit`, "/orders"]) await fits(page, path);
  }
  await page.goto(`${album}/memories/new`);
  await expect(page.getByRole("button", { name: "기록 남기기" })).toBeVisible();
  await expect(footer(page)).toHaveCount(0);

  // With a book, on a phone the buttons for books and photos follow along, and do not cover the footer.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("그때 어떤 일이 있었나요?").fill("첫눈 온 날\n".repeat(60));
  await page.getByRole("button", { name: "기록 남기기" }).click();
  await expect(page).toHaveURL(album);
  await makeBook(page, album, "첫 책");
  await page.goto(album);
  await expect(page.getByRole("link", { name: "책 만들기" })).toBeInViewport();
  const add = page.getByRole("link", { name: "사진 추가" }).filter({ visible: true });
  await expect(add).toBeInViewport();
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const [button, foot] = [await add.boundingBox(), await footer(page).boundingBox()];
  expect(button!.y + button!.height).toBeLessThanOrEqual(foot!.y);
});
