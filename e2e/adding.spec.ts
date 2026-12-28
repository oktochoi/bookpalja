import { type Page, expect, test } from "@playwright/test";
import sharp from "sharp";
import { FAKE, createAlbum, file, jpeg, signUp } from "./accounts";

const taken = (day: string, color: string) =>
  sharp({ create: { width: 900, height: 600, channels: 3, background: color } }).withExif({ IFD2: { DateTimeOriginal: `${day.replaceAll("-", ":")} 14:03:00` } }).jpeg().toBuffer();
const picker = (page: Page) => page.locator('input[type="file"][multiple]').filter({ visible: true });
const caption = (page: Page) => page.getByLabel("그때 어떤 일이 있었나요?").filter({ visible: true });
const region = (page: Page, name: string) => page.getByRole("region", { name }).filter({ visible: true });
const stored = async (page: Page, email: string) => (await (await page.request.get(`${FAKE}/test/files?email=${email}`)).json()) as { files: number; assets: number };

test("photos of several days become a memory for each day", async ({ page }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "사흘 여행");
  await page.goto(`${album}/memories/new`);
  await picker(page).setInputFiles([
    file("b.jpg", await taken("2026-08-15", "#3248be")), file("a.jpg", await taken("2026-08-14", "#c0392b")),
    file("a2.jpg", await taken("2026-08-14", "#f4c86b")), file("none.jpg", await jpeg(60, 40, "#999")),
  ]);
  await expect(page.getByLabel("날짜별로 나눠 남기기")).toBeChecked();
  await expect(page.getByLabel("날짜 (선택)")).toHaveCount(0);
  await caption(page).fill("출발하던 날");
  await expect(page.getByText(/^글은 .*8월 14일 \(금\) 기록에 들어가요\.$/)).toBeVisible();
  await page.getByLabel("날짜가 없는 사진 1장의 날짜").fill("2026-08-15");
  await page.getByRole("button", { name: "기록 2개 남기기" }).click();
  await expect(page).toHaveURL(album);
  await expect(region(page, "2026년 8월 14일 (금)").locator("img")).toHaveCount(2);
  await expect(region(page, "2026년 8월 14일 (금)")).toContainText("출발하던 날");
  await expect(region(page, "2026년 8월 15일 (토)").locator("img")).toHaveCount(2);
  await expect(region(page, "2026년 8월 15일 (토)")).not.toContainText("출발하던 날");
  // Photos that say no day are offered the album's last one.
  await page.goto(`${album}/memories/new`);
  await picker(page).setInputFiles(file("late.jpg", await jpeg(60, 40, "#999")));
  await page.getByRole("button", { name: /앨범의 최근 기록/ }).click();
  await expect(page.getByLabel("날짜 (선택)")).toHaveValue(/^2026-08-1[45]$/);
});

test("each photo can be given its own day", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signUp(page, "옥토");
  const album = await createAlbum(page, "사진마다");
  await page.goto(`${album}/memories/new`);
  await picker(page).setInputFiles([file("a.jpg", await taken("2026-08-14", "#c0392b")), file("b.jpg", await taken("2026-08-14", "#3248be")), file("c.jpg", await jpeg(60, 40, "#999"))]);
  const day = (n: number) => page.getByRole("list").getByLabel(`사진 ${n} 날짜`);
  await expect(day(3)).toHaveValue("2026-08-14"); // goes with the others until told otherwise
  await day(2).fill("2026-08-16");
  await expect(day(1)).toHaveValue("2026-08-14");
  await expect(day(3)).toHaveValue("2026-08-14");
  await expect(page.getByLabel("날짜별로 나눠 남기기")).toBeChecked();
  // Together under one day, and apart again by moving one of them.
  await page.getByLabel("하루의 기록으로 묶기").check();
  await expect(day(2)).toHaveValue("2026-08-14");
  // Also where the photo is seen large.
  await page.getByRole("button", { name: "사진 3 크게 보기" }).click();
  const large = page.getByRole("dialog", { name: "고른 사진 크게 보기" });
  await large.getByLabel("사진 3 날짜").fill("2026-08-15");
  await large.getByRole("button", { name: "닫기" }).click();
  await expect(day(1)).toHaveValue("2026-08-14");
  await expect(day(2)).toHaveValue("2026-08-14");
  await expect(day(3)).toHaveValue("2026-08-15");
  await page.getByRole("button", { name: "기록 2개 남기기" }).click();
  await expect(page).toHaveURL(album);
  await expect(region(page, "2026년 8월 14일 (금)").locator("img")).toHaveCount(2);
  await expect(region(page, "2026년 8월 15일 (토)").locator("img")).toHaveCount(1);
});

test("photos can be added to a memory and taken out of it", async ({ page }) => {
  test.slow();
  const email = await signUp(page, "옥토");
  const album = await createAlbum(page, "고치기");
  await page.goto(`${album}/memories/new`);
  await picker(page).setInputFiles([file("a.jpg", await jpeg(300, 200, "#c0392b")), file("b.jpg", await jpeg(200, 300, "#3248be"))]);
  await expect(page.getByAltText(/고른 사진/)).toHaveCount(2);
  await page.getByRole("button", { name: "기록 남기기" }).click();
  await expect(page).toHaveURL(album);
  await page.getByRole("link", { name: /기록 보기/ }).click();
  await page.getByRole("button", { name: "수정하기" }).click();
  const photos = page.getByAltText(/^기록의 사진/).filter({ visible: true });
  await expect(photos).toHaveCount(2);
  await page.getByRole("button", { name: "사진 1 빼기" }).click();
  await picker(page).setInputFiles(file("c.jpg", await jpeg(400, 400, "#f4c86b")));
  await expect(photos).toHaveCount(2);
  expect(await stored(page, email)).toEqual({ files: 6, assets: 2 }); // nothing happens before saving
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page.getByRole("button", { name: "수정하기" })).toBeVisible();
  const kept = page.getByAltText(/옥토의 사진/);
  await expect(kept).toHaveCount(2);
  await expect.poll(() => kept.evaluateAll((all) => all.map((img) => [(img as HTMLImageElement).naturalWidth, (img as HTMLImageElement).naturalHeight]))).toEqual([[200, 300], [400, 400]]);
  expect(await stored(page, email)).toEqual({ files: 6, assets: 2 }); // the one taken out is gone
  // Neither photos nor words is no memory.
  await page.getByRole("button", { name: "수정하기" }).click();
  await page.getByRole("button", { name: "사진 2 빼기" }).click();
  await page.getByRole("button", { name: "사진 1 빼기" }).click();
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page.getByText("사진이 없는 기록에는 글이 필요해요.")).toBeVisible();
});

test("what was written is not left behind without a question, and the phone shows what will be saved", async ({ page }) => {
  await signUp(page, "옥토");
  const album = await createAlbum(page, "나가기");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${album}/memories/new`);
  await expect(page.getByRole("heading", { level: 1, name: "기록 남기기" })).toBeVisible();
  const change = page.getByRole("button", { name: /바꾸기$/ });
  await change.click();
  await expect(page.getByText("앨범 멤버 모두가 보고 책과 종이책에 담을 수 있어요.", { exact: false })).toBeInViewport();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await caption(page).fill("쓰던 글");
  const back = page.getByRole("main").getByRole("link").first();
  const dialog = page.getByRole("dialog", { name: "쓰던 기록을 두고 나갈까요?" });
  await back.click();
  await dialog.getByRole("button", { name: "계속 쓰기" }).click();
  await expect(caption(page)).toHaveValue("쓰던 글");
  await back.click();
  await dialog.getByRole("button", { name: "나가기" }).click();
  await expect(page).toHaveURL(album);
});
