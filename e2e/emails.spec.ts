import { type Page, expect, test } from "@playwright/test";
import { FAKE, PASSWORD, befriend, createAlbum, newEmail, signUp, someoneElse } from "./accounts";

/** Opens the email as a page and gives the address behind its button. */
async function read(page: Page, email: string, button: string) {
  const { html } = await (await page.request.get(`${FAKE}/test/mail?email=${encodeURIComponent(email)}`)).json();
  expect(html).not.toContain("{{");
  const mail = await page.context().newPage();
  await mail.setContent(html);
  for (const width of [320, 390, 768]) {
    await mail.setViewportSize({ width, height: 900 });
    expect(await mail.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBe(width);
  }
  expect(await mail.locator("img").evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
  const link = await mail.getByRole("link", { name: button }).getAttribute("href");
  await mail.close();
  return link!;
}

test("signing up is finished from the email, in any browser, and once", async ({ page, browser }) => {
  const email = newEmail();
  await page.goto("/signup?next=/albums/new");
  await page.getByLabel("이름").fill("지우");
  await page.getByLabel("이메일").fill(email);
  await page.getByLabel("비밀번호").fill(PASSWORD);
  await page.getByRole("button", { name: "가입하고 시작하기" }).click();
  await expect(page.getByText("메일함을 확인해 주세요.")).toBeVisible();
  const link = await read(page, email, "이메일 인증하기");

  const other = await someoneElse(browser); // signed up inside KakaoTalk, opened in Safari
  await other.goto(link);
  await expect(other).toHaveURL(/\/albums\/new$/);
  await other.context().clearCookies();
  await other.goto(link);
  await expect(other.getByText("링크를 확인하지 못했어요.", { exact: false })).toBeVisible();
  await other.context().close();
});

test("a new password is set from the email in another browser", async ({ page, browser }) => {
  const email = await signUp(page, "민서");
  const other = await someoneElse(browser);
  await other.goto("/auth/forgot-password");
  await other.getByLabel("이메일").fill(email);
  await other.getByRole("button", { name: "재설정 메일 받기" }).click();
  await expect(other.getByText("메일함을 확인해 주세요.")).toBeVisible();
  const link = await read(other, email, "비밀번호 재설정");
  await other.context().clearCookies();
  await other.goto(link);
  await other.getByLabel("새 비밀번호").fill("another-horse-2");
  await other.getByRole("button", { name: "비밀번호 바꾸기" }).click();
  await expect(other).toHaveURL(/\/library$/);
  await other.context().close();
});

test("someone who joined with a name keeps everything through the email", async ({ page, browser }) => {
  await signUp(page, "방장");
  const friend = await befriend(page, browser, await createAlbum(page, "가을 소풍"), "하린");
  const email = newEmail();
  await friend.goto("/account");
  await friend.getByLabel("이메일").fill(email);
  await friend.getByRole("button", { name: /메일/ }).click();
  await expect(friend.getByText("메일함을 확인해 주세요.")).toBeVisible();
  const link = await read(friend, email, "이메일 인증하기");
  await friend.context().clearCookies();
  await friend.goto(link);
  await friend.getByLabel("비밀번호", { exact: true }).fill(PASSWORD);
  await friend.getByRole("button", { name: "계정 만들기" }).click();
  await expect(friend.getByRole("link", { name: /가을 소풍/ })).toBeVisible();
  await friend.context().close();
});
