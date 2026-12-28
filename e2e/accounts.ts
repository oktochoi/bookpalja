import { randomUUID } from "node:crypto";
import { type Browser, type Page, expect } from "@playwright/test";
import sharp from "sharp";

export const FAKE = "http://127.0.0.1:54399";
export const PASSWORD = "correct-horse-1";
// Random, because test files run side by side and may start in the same millisecond.
export const newEmail = () => `user-${randomUUID()}@example.com`;

export async function mailLink(page: Page, email: string): Promise<string | null> {
  return (await (await page.request.get(`${FAKE}/test/mail?email=${encodeURIComponent(email)}`)).json()).link;
}
export async function signUp(page: Page, name: string, start = "/signup") {
  const email = newEmail();
  await page.goto(start);
  if (page.url().includes("/login")) await page.getByRole("link", { name: "처음이에요, 가입할게요" }).click();
  await expect(page.getByRole("heading", { name: "우리의 추억을 시작해요." })).toBeVisible();
  await page.getByLabel("이름").filter({ visible: true }).fill(name);
  await page.getByLabel("이메일").filter({ visible: true }).fill(email);
  await page.getByLabel("비밀번호").filter({ visible: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "가입하고 시작하기" }).click();
  await expect(page.getByText("메일함을 확인해 주세요.")).toBeVisible();
  await expect(page.getByText("스팸함도 확인해 주세요.", { exact: false })).toBeVisible();
  await page.goto((await mailLink(page, email))!);
  return email;
}
export async function createAlbum(page: Page, title: string) {
  await page.goto("/albums/new");
  await page.getByLabel("앨범 이름").fill(title);
  await page.getByRole("button", { name: "앨범 만들기" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  return page.url();
}
/** Orders, administration and signing out are behind your name. */
export const openMenu = (page: Page) => page.getByRole("banner").getByRole("button", { name: /메뉴$/ }).click();
export const someoneElse = async (browser: Browser) => (await browser.newContext()).newPage();

export const jpeg = (width: number, height: number, background: string) =>
  sharp({ create: { width, height, channels: 3, background } }).withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "36/1 6/1 0/1" } }).jpeg().toBuffer();
export const file = (name: string, buffer: Buffer, mimeType = "image/jpeg") => ({ name, mimeType, buffer });

/** Signals to everyone in this album or book are lost, or arrive again. `drop`: their connections break as well. */
export const signals = (page: Page, state: "lost" | "heard", address: string, drop = false) =>
  page.request.get(`${FAKE}/test/signals?${new URLSearchParams({ of: /(?:albums|books)\/([0-9a-f-]{36})/.exec(address)![1], lost: state === "lost" ? "1" : "0", ...(drop && { drop: "1" }) })}`);

/** A friend who joins with just a name, already let in. */
export async function befriend(page: Page, browser: Browser, album: string, name: string) {
  await page.goto(`${album}/friends`);
  await expect(page.getByRole("heading", { name: "멤버 초대" })).toBeVisible();
  const first = page.getByRole("button", { name: "초대 링크 만들기" });
  if (await first.count()) await first.click();
  const link = await page.getByLabel("초대 링크", { exact: true }).inputValue();
  const friend = await someoneElse(browser);
  await friend.goto(link);
  await friend.getByLabel("이름").fill(name);
  await friend.getByRole("button", { name: "참여 요청하기" }).click();
  await expect(friend.getByRole("heading", { name: "참여를 요청했어요." })).toBeVisible();
  await page.getByRole("button", { name: `${name} 승인` }).click();
  await expect(page.getByRole("button", { name: `${name} 내보내기` })).toBeVisible();
  return friend;
}
