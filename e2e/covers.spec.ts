import { type Locator, type Page, expect, test } from "@playwright/test";
import { FAKE, befriend, createAlbum, file, jpeg, openMenu, signUp, someoneElse } from "./accounts";

const input = (page: Page) => page.locator('input[type="file"]').filter({ visible: true });
const pick = (page: Page, name: string) => page.getByRole("radio", { name, exact: true }).locator("..").click();
const submit = (page: Page) => page.getByRole("button", { name: "앨범 만들기" }).click();
const preview = (page: Page) => page.locator("form > div [style], form > div > div > div").first();
const loaded = (images: Locator) => images.evaluateAll((all) => all.map((image) => (image as HTMLImageElement).naturalWidth > 0));
/** What a cover shows: its colour, its words and where its parts are, in parts of its width. */
const look = (cover: Locator) => cover.evaluate((node) => {
  const box = node.getBoundingClientRect();
  return {
    color: getComputedStyle(node).backgroundColor,
    text: node.textContent,
    parts: [...node.querySelectorAll("img, span")].map((part) => {
      const { x, y, width, height } = part.getBoundingClientRect();
      return `${part.tagName} ${[x - box.x, y - box.y, width, height].map((n) => Math.round((n / box.width) * 25)).join(" ")}`;
    }),
  };
});

test("a cover is saved the way it was shown, and friends see it too", async ({ page, browser }) => {
  const photos = await Promise.all(["#c33", "#3c3", "#33c"].map(async (color, i) => file(`p${i}.jpg`, await jpeg(900, 600, color))));
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, "옥토", "/login?next=%2Falbums%2Fnew");
  const title = "아주아주 길어서 여러 줄로 나뉘어야 하는 우리들의 앨범 이름입니다 정말";
  await page.getByLabel("앨범 이름").fill(title);
  await expect(preview(page)).toContainText(title);

  await pick(page, "기타");
  await page.getByLabel("직접 입력").fill("캠핑");
  await pick(page, "콜라주");
  await submit(page); // a collage without photos
  await expect(page.getByRole("alert").filter({ hasText: "사진이 2장 이상" })).toBeInViewport();
  await input(page).setInputFiles(photos);
  await expect(preview(page).locator("img")).toHaveCount(3);
  await pick(page, "와인");
  await expect(preview(page)).toHaveCSS("background-color", "rgb(122, 47, 61)");
  await expect(page.getByRole("radio", { name: "콜라주" })).toBeChecked();
  const made = await look(preview(page));
  expect(await look(page.getByRole("radio", { name: "콜라주" }).locator("..").locator("span > div"))).toEqual(made); // small or large, the same

  await submit(page);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const album = page.url();
  await expect(page.getByText("아직 나만 있어요 · 캠핑")).toBeVisible();
  await page.getByRole("link", { name: "← 내 책장" }).click();
  const saved = page.getByRole("main").getByRole("listitem").locator("a > span > div");
  await expect.poll(() => loaded(saved.locator("img"))).toEqual([true, true, true]);
  expect(await look(saved)).toEqual(made);

  const friend = await befriend(page, browser, album, "민서");
  await friend.goto("/library");
  const theirs = friend.getByRole("main").getByRole("listitem").locator("a > span > div");
  await expect.poll(() => loaded(theirs.locator("img"))).toEqual([true, true, true]);
  const address = await theirs.locator("img").first().getAttribute("src");
  await friend.context().close();

  const stranger = await someoneElse(browser);
  await signUp(stranger, "손님");
  expect((await stranger.request.get(address!)).status()).toBe(404);
  await stranger.context().close();
});

test("every design can be saved, and a photo picks one that shows it", async ({ page }) => {
  test.setTimeout(90_000);
  const photo = file("p.jpg", await jpeg(600, 900, "#c33"));
  await signUp(page, "하린");
  for (const [design, set, images] of [["클래식", [], 0], ["사진형", [], 1], ["폴라로이드", [], 1], ["풀커버", [], 1], ["커스텀", ["동그라미", "아래"], 1], ["커스텀", ["없음"], 0]] as const) {
    await page.goto("/albums/new");
    await page.getByLabel("앨범 이름").fill(design);
    await input(page).setInputFiles(photo);
    await expect(page.getByRole("radio", { name: "사진형" })).toBeChecked();
    await pick(page, design);
    for (const name of set) await pick(page, name);
    await expect(preview(page).locator("img")).toHaveCount(images);
    await submit(page);
    await expect(page.getByRole("heading", { level: 1, name: design })).toBeVisible();
    // Next keeps the form it came from in the page, hidden.
    await expect.poll(() => loaded(page.locator("main [aria-hidden] img").filter({ visible: true }))).toEqual(Array(images).fill(true));
  }
});

test("a photo that does not arrive keeps everything, and one album comes of it", async ({ page }) => {
  const email = await signUp(page, "도윤");
  await page.goto("/albums/new");
  await page.getByLabel("앨범 이름").fill("첫 이름");
  await input(page).setInputFiles(file("p.jpg", await jpeg(600, 900, "#c33")));
  await page.request.get(`${FAKE}/test/uploads?email=${email}`);
  await submit(page);
  await expect(page.getByRole("alert").filter({ hasText: "p.jpg: 올리지 못했어요. 다시 시도하거나" })).toBeVisible();
  await page.getByLabel("앨범 이름").fill("고친 이름");
  await submit(page);
  await expect(page.getByRole("heading", { level: 1, name: "고친 이름" })).toBeVisible();
  await page.goto("/library");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("main").getByRole("listitem")).toContainText("고친 이름");
});

test("photos that were sent and then left out are deleted", async ({ page }) => {
  const photos = await Promise.all(["#c33", "#3c3", "#33c"].map(async (color, i) => file(`p${i}.jpg`, await jpeg(900, 600, color))));
  const email = await signUp(page, "유나");
  await page.goto("/albums/new");
  await page.getByLabel("앨범 이름").fill("바꾼 사진");
  await pick(page, "콜라주");
  await input(page).setInputFiles(photos.slice(0, 2));
  // The first photo arrives, the second does not.
  let sent = 0;
  await page.route("**/api/albums/*/photos", (route) => (++sent === 2 ? route.abort() : route.continue()));
  await submit(page);
  await expect(page.getByRole("alert").filter({ hasText: "p1.jpg: 연결이 끊겼어요" })).toBeVisible();
  await page.getByRole("button", { name: "대표 사진 1 빼기" }).click();
  await input(page).setInputFiles([photos[2]]);
  await submit(page);
  await expect(page.getByRole("heading", { level: 1, name: "바꾼 사진" })).toBeVisible();
  expect(await (await page.request.get(`${FAKE}/test/files?email=${email}`)).json()).toEqual({ files: 6, assets: 2 });
});

test("before the SQL was run, only what can be saved is offered", async ({ page }) => {
  await signUp(page, "지우");
  await page.request.get(`${FAKE}/test/missing?rpc=album_cover_styles`);
  try {
    await page.goto("/albums/new");
    await expect(page.getByLabel("앨범 이름")).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(8); // four colours, four categories
    await expect(input(page)).toHaveCount(0);
    await page.getByLabel("앨범 이름").fill("예전 방식");
    await submit(page);
    await expect(page.getByRole("heading", { level: 1, name: "예전 방식" })).toBeVisible();
  } finally {
    await page.request.get(`${FAKE}/test/missing`);
  }
});

test("the cover's help and your own menu work by keyboard", async ({ page }) => {
  await signUp(page, "서연");
  await page.goto("/albums/new");
  await page.getByRole("button", { name: "표지 도움말" }).click();
  await expect(page.getByRole("dialog")).toContainText("초대 링크에는 앨범 이름과 표지 색, 초대한 사람의 이름만 보여요.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await openMenu(page);
  await expect(page.getByRole("menuitem")).toHaveText(["내 주문", "내 계정", "로그아웃"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/orders$/);
});

test("an album is changed later by its owner only, and photos left out are deleted", async ({ page, browser }) => {
  const [red, blue] = await Promise.all(["#c33", "#33c"].map(async (color, i) => file(`p${i}.jpg`, await jpeg(900, 600, color))));
  const email = await signUp(page, "옥토");
  const stored = async () => (await page.request.get(`${FAKE}/test/files?email=${email}`)).json();
  const save = () => page.getByRole("button", { name: "저장하기" }).click();
  const album = await createAlbum(page, "처음 이름");
  await page.getByRole("link", { name: "앨범 꾸미기" }).click();
  await expect(page).toHaveURL(`${album}/edit`);
  await input(page).setInputFiles([red]);
  await pick(page, "와인");
  await pick(page, "게임");
  await save();
  await expect(page).toHaveURL(album);
  await expect(page.getByText("아직 나만 있어요 · 게임")).toBeVisible();
  expect(await stored()).toEqual({ files: 3, assets: 1 });

  // What was saved is what the form starts from, and the photo stays where it is.
  await page.goto(`${album}/edit`);
  await expect(page.getByLabel("앨범 이름")).toHaveValue("처음 이름");
  for (const name of ["사진형", "와인", "게임"]) await expect(page.getByRole("radio", { name, exact: true })).toBeChecked();
  await expect.poll(() => loaded(preview(page).locator("img"))).toEqual([true]);
  await page.getByLabel("앨범 이름").fill("고친 이름");
  await pick(page, "풀커버");
  await save();
  await expect(page.getByRole("heading", { level: 1, name: "고친 이름" })).toBeVisible();
  expect(await stored()).toEqual({ files: 3, assets: 1 });

  await page.goto(`${album}/edit`);
  await pick(page, "콜라주");
  await input(page).setInputFiles([blue]);
  await save();
  await expect(page).toHaveURL(album);
  expect(await stored()).toEqual({ files: 6, assets: 2 });
  const friend = await befriend(page, browser, album, "민서");
  await page.goto(`${album}/edit`);
  await pick(page, "클래식");
  await save();
  await expect(page).toHaveURL(album);
  expect(await stored()).toEqual({ files: 0, assets: 0 });

  await friend.goto(album);
  await expect(friend.getByRole("heading", { level: 1, name: "고친 이름" })).toBeVisible();
  await expect(friend.getByRole("link", { name: "앨범 꾸미기" })).toHaveCount(0);
  await friend.goto(`${album}/edit`);
  await expect(friend.getByText("앨범을 만든 사람만 바꿀 수 있어요.")).toBeVisible();
  await expect(friend.getByRole("button", { name: "저장하기" })).toHaveCount(0);
  await friend.context().close();
});

test("the settings of a custom cover come onto the screen when it is chosen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await signUp(page, "옥토");
  await page.goto("/albums/new");
  await page.getByText("클래식", { exact: true }).scrollIntoViewIfNeeded();
  await page.getByText("커스텀", { exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "이름 정렬" })).toBeInViewport({ ratio: 1 });
});
