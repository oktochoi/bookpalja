import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { befriend, createAlbum, file, jpeg, signUp } from "./accounts";
import { makeBook, write } from "./book-steps";

const taken = (day: string, color: string) =>
  sharp({ create: { width: 900, height: 600, channels: 3, background: color } }).withExif({ IFD2: { DateTimeOriginal: `${day.replaceAll("-", ":")} 14:03:00` }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "36/1 6/1 0/1" } }).jpeg().toBuffer();

test("an album tells its days, and its photos open large and turn", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "여름 바다");
  await write(page, album, ["#c0392b", "#3248be"], "창문을 열고 달렸다", "2026-08-14");
  await write(page, album, ["#f4c86b"], "", "2026-08-16");
  await expect(page.getByText("2026년 8월 14일 – 16일 · 사진 3장 · 기록 2개")).toBeVisible();

  const viewer = page.getByRole("dialog", { name: "사진 크게 보기" });
  await page.getByRole("region", { name: "2026년 8월 14일 (금)" }).getByRole("button", { name: /사진 1 크게 보기/ }).click();
  await expect(viewer.getByText("2 / 3")).toBeVisible();
  await expect(viewer.getByText("2026년 8월 14일 (금) · 옥토")).toBeVisible();
  await expect(viewer.getByText("창문을 열고 달렸다")).toBeVisible();
  await expect.poll(() => viewer.getByRole("img").evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByText("3 / 3")).toBeVisible();
  await expect(viewer.getByRole("button", { name: "다음 사진" })).toHaveCount(0);
  await viewer.getByRole("button", { name: "이전 사진" }).click();
  await expect(viewer.getByText("2 / 3")).toBeVisible();
  // Going back closes it and stays in the album.
  await page.goBack();
  await expect(viewer).toHaveCount(0);
  await expect(page).toHaveURL(album);
  await page.getByRole("button", { name: /16일.*크게 보기/ }).click();
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(page).toHaveURL(album);

  // By finger.
  await page.getByRole("button", { name: /16일.*크게 보기/ }).click();
  await viewer.getByRole("img").evaluate((img) => {
    Element.prototype.setPointerCapture = () => {}; // there is no real finger
    const send = (type: string, x: number) => img.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: "touch", clientX: x, clientY: 300 }));
    send("pointerdown", 300);
    send("pointermove", 200);
    send("pointerup", 120);
  });
  await expect(viewer.getByText("2 / 3")).toBeVisible();
  await viewer.getByRole("link", { name: "수정·삭제" }).click();
  await expect(page.getByRole("button", { name: "수정하기" })).toBeVisible();

  // Others look closer as well, but what is not theirs is neither changed nor taken along.
  const friend = await befriend(page, browser, album, "하린");
  await friend.goto(album);
  const photo = friend.getByRole("button", { name: /16일.*크게 보기/ });
  await photo.click();
  const theirs = friend.getByRole("dialog", { name: "사진 크게 보기" });
  await expect(theirs.getByRole("link", { name: "기록 보기" })).toBeVisible();
  await expect(theirs.getByText(/내려받기|저장|수정/)).toHaveCount(0);
  await friend.context().close();

  // An address with a photo opens it, and closing leaves the album.
  await page.goto(album);
  await page.getByRole("button", { name: /16일.*크게 보기/ }).click();
  const address = page.url();
  await page.goto("/library");
  await page.goto(address);
  await viewer.getByRole("button", { name: "닫기" }).click();
  await expect(viewer).toHaveCount(0);
  await expect(page).toHaveURL(album);
});

test("memories and books have a tab each, which going back respects", async ({ page }) => {
  await signUp(page, "옥토");
  const album = await createAlbum(page, "탭 앨범");
  const tabs = page.getByRole("navigation", { name: "앨범" });
  await tabs.getByRole("link", { name: /우리의 책/ }).click();
  await expect(page.getByText("아직 만든 책이 없어요.").filter({ visible: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(album);
  await expect(page.getByText("아직 기록이 없어요.").filter({ visible: true })).toBeVisible();
  await write(page, album, ["#c0392b"], "하나", "2026-08-14");
  await makeBook(page, album, "첫 책");
  await page.goto(`${album}?tab=books`);
  await expect(page.getByRole("link", { name: /첫 책.*쪽/ })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const address of [album, `${album}?tab=books`]) {
      await page.goto(address);
      await expect(tabs.locator('[aria-current="page"]')).toHaveText(address === album ? "추억 모음1" : "우리의 책1");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
});

test("photos bring their day, and those that do not fit are named", async ({ page }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "찍은 날");
  await page.goto(`${album}/memories/new`);
  const day = page.getByLabel("날짜 (선택)");
  await expect(day).not.toHaveValue(""); // words alone are from today
  const picker = page.locator('input[type="file"][multiple]');
  await picker.setInputFiles(file("plain.jpg", await jpeg(60, 40, "#999")));
  await expect(page.getByAltText(/고른 사진/)).toHaveCount(1);
  // Nothing written in it, nothing guessed: it is asked.
  await expect(day).toHaveValue("");
  await expect(page.getByText("언제 찍었나요?", { exact: false })).toBeVisible();
  await picker.setInputFiles(file("one.jpg", await taken("2026-08-14", "#c0392b")));
  await expect(day).toHaveValue("2026-08-14");
  await expect(page.getByText("사진을 찍은 날이에요.")).toBeVisible();
  await picker.setInputFiles([file("two.jpg", await taken("2026-08-16", "#3248be")), file("three.jpg", await taken("2026-08-16", "#9cab91"))]);
  await page.getByLabel("하루의 기록으로 묶기").check();
  await page.getByRole("button", { name: "8월 16일 (일) · 2장" }).click();
  await expect(day).toHaveValue("2026-08-16");
  // A day somebody wrote is not changed by more photos.
  await day.fill("2026-08-15");

  await page.setViewportSize({ width: 390, height: 844 });
  await picker.setInputFiles(await Promise.all(Array.from({ length: 9 }, async (_, i) => file(`more-${i}.jpg`, await taken("2026-08-13", "#f4c86b")))));
  await expect(page.getByAltText(/고른 사진/)).toHaveCount(10);
  await expect(page.getByRole("alert").filter({ hasText: "10장까지" })).toHaveText("사진은 한 기록에 10장까지예요. 3장은 담지 않았어요: more-6.jpg, more-7.jpg, more-8.jpg");
  await expect(day).toHaveValue("2026-08-15");
  // All ten are in sight, and the words still begin on the same screen.
  const [photos, words] = [await page.getByAltText("고른 사진 1", { exact: true }).boundingBox(), await page.getByLabel("그때 어떤 일이 있었나요?").boundingBox()];
  expect(words!.y - photos!.y).toBeLessThan(560);
  await page.route("**/photos", async (route) => { await new Promise((resolve) => setTimeout(resolve, 150)); await route.continue(); });
  await page.getByRole("button", { name: "기록 남기기" }).click();
  await expect(page.getByRole("progressbar", { name: "사진 올리기" })).toBeVisible();
  await expect(page).toHaveURL(album, { timeout: 20_000 });
  await expect(page.getByRole("region", { name: "2026년 8월 15일 (토)" }).locator("img")).toHaveCount(10);
  // Neither the place nor the day travels on inside the photo.
  const src = (await page.getByRole("article").locator("img").first().getAttribute("src"))!;
  expect((await sharp(await (await page.request.get(src)).body()).metadata()).exif).toBeUndefined();
});

test("what others add appears by itself, and the shelf tells of it until it was seen", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "함께 여름");
  const friend = await befriend(page, browser, album, "하린");
  await page.goto(album);
  await expect(page.getByText("아직 기록이 없어요.").filter({ visible: true })).toBeVisible();
  await write(friend, album, ["#c0392b"], "하린이 방금", "2026-08-14");
  await expect(page.getByText("하린이 방금")).toBeVisible({ timeout: 8000 });

  await page.goto("/library");
  await expect(page.getByRole("link", { name: /함께 여름/ })).toBeVisible();
  await expect(page.getByText(/새 기록/)).toHaveCount(0);
  await write(friend, album, [], "둘째 글", "2026-08-15");
  await expect(page.getByText("새 기록 1개")).toBeVisible({ timeout: 8000 });
  await page.getByRole("link", { name: /함께 여름/ }).click();
  await expect(page.getByText("둘째 글")).toBeVisible();
  await page.getByRole("link", { name: "← 내 책장" }).click();
  await expect(page.getByRole("link", { name: /함께 여름/ }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/새 기록/).filter({ visible: true })).toHaveCount(0);
  await friend.context().close();
});

test("an album has one thing to do in each state, the same on every width", async ({ page }) => {
  await signUp(page, "옥토");
  const album = await createAlbum(page, "단추 앨범");
  const main = page.getByRole("main");
  const blue = () => main.getByRole("link").filter({ visible: true }).evaluateAll((all) => all.filter((link) => link.classList.contains("bg-primary")).map((link) => link.textContent));
  const everywhere = async (address: string, name: string) => {
    for (const width of [390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(address);
      await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
      await expect.poll(blue, `${address} at ${width}`).toEqual([name]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  };
  await everywhere(album, "첫 사진 추가하기");
  await expect(main.getByRole("link", { name: "책 만들기" })).toHaveCount(0);
  await page.goto(`${album}/books/new`);
  await expect(page.getByText("사진을 먼저 추가해 주세요.")).toBeVisible();
  await write(page, album, ["#3248be"], "바다", "2026-08-01");
  await everywhere(album, "사진 추가");
  await everywhere(`${album}?tab=books`, "책 만들기");
});
