import { type Page, expect, test } from "@playwright/test";
import sharp from "sharp";
import { FAKE, createAlbum, file, jpeg, signUp, someoneElse } from "./accounts";

const picker = (page: Page) => page.locator('input[type="file"][multiple]').filter({ visible: true });
const submit = (page: Page) => page.locator('button:not([type="button"])').filter({ hasText: "기록 남기기" });
const shown = (page: Page) => page.getByRole("article").filter({ visible: true });
const stored = async (page: Page, email: string) => (await (await page.request.get(`${FAKE}/test/files?email=${email}`)).json()) as { files: number; assets: number };
/** Every visible photo has really arrived, not just been asked for. */
const loaded = (page: Page) =>
  expect.poll(() => page.locator("main img:visible").evaluateAll((all) => all.length > 0 && all.every((img) => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);

async function writeMemory(page: Page, album: string, photos: { name: string; mimeType: string; buffer: Buffer }[], caption: string, day?: string) {
  await page.goto(`${album}/memories/new`);
  if (photos.length) await picker(page).setInputFiles(photos);
  await expect(page.getByAltText(/고른 사진/)).toHaveCount(photos.length);
  await page.getByLabel("그때 어떤 일이 있었나요?").fill(caption);
  if (day !== undefined) await page.getByLabel("날짜 (선택)").fill(day);
  await submit(page).click();
  await expect(page).toHaveURL(album);
}

test("photos and words become a memory that can be changed and deleted", async ({ page }) => {
  const email = await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 이야기");
  await page.getByRole("link", { name: "첫 사진 추가하기" }).click();
  await picker(page).setInputFiles([
    file("a.jpg", await jpeg(1200, 800, "#c0392b")),
    file("b.jpg", await jpeg(800, 1200, "#3248be")),
    file("c.jpg", await jpeg(900, 900, "#f4c86b")),
  ]);
  await expect(page.getByAltText(/고른 사진/)).toHaveCount(3);
  // The blue portrait first.
  await page.getByRole("button", { name: "사진 2 크게 보기" }).click();
  const large = page.getByRole("dialog", { name: "고른 사진 크게 보기" });
  await expect(large.getByText("2 / 3")).toBeVisible();
  await large.getByRole("button", { name: "앞으로" }).click();
  await expect(large.getByText("1 / 3 · 대표 사진")).toBeVisible();
  await large.getByRole("button", { name: "닫기" }).click();
  await page.getByRole("button", { name: "사진 3 빼기" }).click();
  await page.getByLabel("그때 어떤 일이 있었나요?").fill("첫눈 오던 날\n다 같이 뛰어나갔다");
  await page.getByLabel("날짜 (선택)").fill("2026-12-18");
  await submit(page).click();
  await expect(page).toHaveURL(album);
  await expect(shown(page)).toHaveCount(1);
  await expect(shown(page)).toContainText("옥토");
  await expect(page.getByRole("region", { name: "2026년 12월 18일 (금)" })).toBeVisible();
  await loaded(page);

  await page.getByRole("link", { name: "2026년 12월 18일 (금) 기록 보기" }).click();
  await expect(page.getByRole("main").filter({ visible: true }).getByText("옥토", { exact: true })).toBeVisible();
  const photos = page.getByAltText(/옥토의 사진/);
  await expect(photos).toHaveCount(2);
  await loaded(page);
  expect(await photos.first().evaluate((img) => [(img as HTMLImageElement).naturalWidth, (img as HTMLImageElement).naturalHeight])).toEqual([800, 1200]);
  const address = page.url();

  await page.getByRole("button", { name: "수정하기" }).click();
  await page.getByLabel("그때 어떤 일이 있었나요?").filter({ visible: true }).fill("첫눈 오던 날, 다시 씀");
  await page.getByLabel("날짜 (선택)").filter({ visible: true }).fill("2026-12-19");
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page.getByRole("heading", { name: "2026년 12월 19일 (토)" })).toBeVisible();
  await page.getByRole("link", { name: "← 앨범으로" }).click();
  await expect(shown(page)).toContainText("첫눈 오던 날, 다시 씀");

  const before = await stored(page, email);
  await page.goto(address);
  await page.getByRole("button", { name: "삭제" }).click();
  await page.getByRole("button", { name: "돌아가기" }).click();
  await page.getByRole("button", { name: "삭제" }).click();
  await page.getByRole("button", { name: "지우기" }).click();
  await expect(page).toHaveURL(album);
  await expect(page.getByText("아직 기록이 없어요.").filter({ visible: true })).toBeVisible();
  const after = await stored(page, email);
  expect([before, after]).toEqual([{ files: 6, assets: 2 }, { files: 0, assets: 0 }]); // no copies left behind
  await page.goto(address);
  await expect(page.getByText("이 기록을 볼 수 없어요.")).toBeVisible();
});

test("the next memory starts from an empty form", async ({ page }) => {
  await signUp(page, "연속");
  await createAlbum(page, "이어서 쓰기");
  await page.getByRole("link", { name: "첫 사진 추가하기" }).click();
  for (const [i, caption] of ["하나", "둘"].entries()) {
    const box = page.getByLabel("그때 어떤 일이 있었나요?").filter({ visible: true });
    await expect(box).toHaveValue("");
    await box.fill(caption);
    await submit(page).filter({ visible: true }).click();
    await expect(shown(page)).toHaveCount(i + 1);
    if (i === 0) await page.getByRole("link", { name: "사진 추가" }).filter({ visible: true }).click();
  }
  await expect(shown(page).filter({ hasText: "하나" })).toHaveCount(1);
  await expect(shown(page).filter({ hasText: "둘" })).toHaveCount(1);
});

test("nobody else can open a memory or its photos", async ({ page, browser }) => {
  await signUp(page, "주인");
  const album = await createAlbum(page, "비밀 사진");
  await writeMemory(page, album, [file("a.jpg", await jpeg(600, 400, "#c0392b"))], "비밀");
  const src = (await shown(page).locator("img").getAttribute("src"))!;
  const own = await page.request.get(src);
  expect([own.status(), own.headers()["content-type"], own.headers()["cache-control"]]).toEqual([200, "image/webp", "private, no-cache"]);
  expect((await sharp(await own.body()).metadata()).exif).toBeUndefined();
  const again = await page.request.get(src, { headers: { "If-None-Match": own.headers().etag } });
  expect(again.status()).toBe(304);
  const memory = `${album}/memories/${(await shown(page).getByRole("link").getAttribute("href"))!.split("/").at(-1)}`;

  const visitor = await someoneElse(browser);
  expect((await visitor.request.get(`http://localhost:3100${src}`)).status()).toBe(401);
  await signUp(visitor, "손님");
  for (const headers of [undefined, { "If-None-Match": own.headers().etag }]) {
    expect((await visitor.request.get(src, { headers })).status()).toBe(404);
  }
  await visitor.goto(memory);
  await expect(visitor.getByText("이 기록을 볼 수 없어요.")).toBeVisible();
  await visitor.goto(`${album}/memories/new`);
  await expect(visitor.getByText("이 앨범을 볼 수 없어요.")).toBeVisible();
  const upload = await visitor.request.post(`/api/albums/${album.split("/").at(-1)}/photos`, { data: await jpeg(10, 10, "#fff") });
  expect(upload.status()).toBe(404);
  await visitor.context().close();
});

test("bad files and failed uploads are explained, and a retry sends only what is missing", async ({ page }) => {
  const email = await signUp(page, "하린");
  const album = await createAlbum(page, "다시 시도");
  await page.goto(`${album}/memories/new`);
  await submit(page).click();
  await expect(page.getByText("사진을 고르거나 글을 적어 주세요.")).toBeVisible();
  await picker(page).setInputFiles([file("메모.jpg", Buffer.from("not a photo")), file("a.jpg", await jpeg(600, 400, "#c0392b")), file("b.jpg", await jpeg(600, 400, "#3248be"))]);
  await expect(page.getByText("메모.jpg: 열 수 없는 파일이에요.", { exact: false })).toBeVisible();
  await expect(page.getByAltText(/고른 사진/)).toHaveCount(2);

  await page.request.get(`${FAKE}/test/uploads?email=${email}`);
  await page.getByLabel("그때 어떤 일이 있었나요?").fill("끊겨도 괜찮아");
  await submit(page).click();
  await expect(page.getByText("사진 1장을 올리지 못했어요.", { exact: false })).toBeVisible();
  await expect(page.getByLabel("그때 어떤 일이 있었나요?")).toHaveValue("끊겨도 괜찮아");
  expect(await stored(page, email)).toEqual({ files: 3, assets: 1 }); // the failed one cleaned up

  let sent = 0;
  page.on("request", (request) => { if (request.url().endsWith("/photos") && request.method() === "POST") sent++; });
  await submit(page).click();
  await expect(shown(page)).toHaveCount(1);
  expect(sent).toBe(1);
  await expect(shown(page).locator("img")).toHaveCount(2);
});

test("an edit made elsewhere is not overwritten", async ({ page, context }) => {
  await signUp(page, "두 창");
  const album = await createAlbum(page, "충돌");
  await writeMemory(page, album, [], "처음");
  await shown(page).getByRole("link").click();
  await expect(page.getByRole("button", { name: "수정하기" })).toBeVisible();
  const other = await context.newPage();
  await other.goto(page.url());
  for (const [tab, text] of [[page, "먼저"], [other, "나중"]] as const) {
    await tab.getByRole("button", { name: "수정하기" }).click();
    await tab.getByLabel("그때 어떤 일이 있었나요?").filter({ visible: true }).fill(text);
    await tab.getByRole("button", { name: "저장" }).click();
    if (tab === page) await expect(tab.getByText("먼저", { exact: true }).filter({ visible: true })).toBeVisible();
  }
  await expect(other.getByText("다른 곳에서 먼저 수정한 기록이에요.", { exact: false })).toBeVisible();
  await expect(other.getByLabel("그때 어떤 일이 있었나요?").filter({ visible: true })).toHaveValue("나중");
  await page.reload();
  await expect(page.getByText("먼저", { exact: true })).toBeVisible();
});

test("large phone photos are shrunk before sending but stay sharp enough for print", async ({ page }) => {
  test.slow();
  await signUp(page, "큰 사진");
  const album = await createAlbum(page, "원본");
  const noise = Buffer.alloc(1008 * 756 * 3).map((_, i) => (i * 7919 + (i >> 7) * 31) % 256);
  const big = await sharp(noise, { raw: { width: 1008, height: 756, channels: 3 } }).resize(4032, 3024).jpeg({ quality: 97 }).toBuffer();
  expect(big.length).toBeGreaterThan(4 * 1024 * 1024);
  let size = 0;
  page.on("request", (request) => { if (request.url().endsWith("/photos") && request.method() === "POST") size = request.postDataBuffer()?.length ?? 0; });
  await writeMemory(page, album, [file("big.jpg", big)], "");
  expect(size).toBeLessThanOrEqual(4 * 1024 * 1024);
  const img = shown(page).locator("img");
  expect([Number(await img.getAttribute("width")), Number(await img.getAttribute("height"))]).toEqual([3403, 2552]);
});

test("sorting, paging and every screen size", async ({ page }) => {
  test.slow();
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));
  await signUp(page, "정렬");
  const album = await createAlbum(page, "여러 장");
  const small = await jpeg(300, 200, "#9cab91");
  await writeMemory(page, album, Array.from({ length: 6 }, (_, i) => file(`${i}.jpg`, small)), "가".repeat(300), "2026-12-01");
  await writeMemory(page, album, [], "띄어쓰기없는긴글".repeat(30), "2026-12-20");
  await writeMemory(page, album, Array.from({ length: 3 }, (_, i) => file(`${i}.jpg`, small)), "", "");
  const days = async () => page.getByRole("region", { name: /일 \(.\)$|날짜 없음/ }).filter({ visible: true }).evaluateAll((all) => all.map((el) => el.getAttribute("aria-label")));
  await expect.poll(days).toEqual(["2026년 12월 20일 (일)", "2026년 12월 1일 (화)", "날짜 없음"]);
  await expect(shown(page).locator("img")).toHaveCount(9);
  await page.getByRole("link", { name: /최신순/ }).click();
  await expect(page.getByRole("link", { name: /오래된순/ })).toBeVisible();
  await expect.poll(days).toEqual(["2026년 12월 1일 (화)", "2026년 12월 20일 (일)", "날짜 없음"]);

  const links = await shown(page).getByRole("link").evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href));
  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of [album, `${album}/memories/new`, ...links]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBeLessThanOrEqual(width);
    }
  }
  expect(problems).toEqual([]);
});

test("a photo taken on the phone goes straight into the album, also after a failure", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const email = await signUp(page, "옥토");
  await createAlbum(page, "겨울 산책");
  const camera = page.getByLabel("사진 찍기").filter({ visible: true });
  await expect(camera).toHaveAttribute("capture", "environment");
  await camera.setInputFiles(file("1.jpg", await jpeg(900, 1200, "#3248be")));
  const dialog = page.getByRole("dialog", { name: "찍은 사진" });
  await expect(dialog.getByText("앨범에 넣었어요.")).toBeVisible();
  // The empty album around it has become one with a photo; the question stays.
  await page.request.get(`${FAKE}/test/uploads?email=${email}`);
  await dialog.getByLabel("한 장 더").setInputFiles(file("2.jpg", await jpeg(900, 1200, "#c0392b")));
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByRole("button", { name: "다시 올리기" }).click();
  await expect(dialog.getByText("앨범에 넣었어요.")).toBeVisible();
  await dialog.getByRole("button", { name: "완료" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(shown(page)).toHaveCount(2);
  await loaded(page);

  await page.getByRole("link", { name: "사진 추가" }).filter({ visible: true }).click();
  await expect(page.getByLabel("그때 어떤 일이 있었나요?")).toBeVisible();
  await page.getByLabel("사진 찍기").filter({ visible: true }).setInputFiles(file("3.jpg", await jpeg(900, 1200, "#f4c86b")));
  await expect(page.getByAltText(/고른 사진/)).toHaveCount(1);
  await context.close();
});

test("cameras are not offered where there are only files", async ({ page }) => {
  await signUp(page, "옥토");
  await createAlbum(page, "책상에서");
  await expect(page.getByRole("link", { name: "첫 사진 추가하기" })).toBeVisible();
  await expect(page.getByLabel("사진 찍기").filter({ visible: true })).toHaveCount(0);
});
