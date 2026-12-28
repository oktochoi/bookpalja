import { expect, test } from "@playwright/test";
import { createAlbum, signUp, someoneElse } from "./accounts";
import { items, makeBook, menu, put, saved, tool, visible, write } from "./book-steps";

test("an album becomes a book that saves itself and keeps its PDF to itself", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 이야기");
  await write(page, album, ["#c0392b"], "첫눈 오던 날", "2026-12-18");
  await write(page, album, ["#3248be", "#f4c86b"], "바다", "2026-12-20");
  await write(page, album, [], "편지", "2026-12-21");

  await page.getByRole("link", { name: "책 만들기" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "자유롭게 만들기" }).click();
  await expect(page.getByLabel("책 제목")).toHaveValue("겨울 이야기");
  await page.getByLabel("책 제목").fill("우리의 겨울");
  await page.getByRole("button", { name: "책 만들기", exact: true }).click();
  await expect(page.getByRole("heading", { name: "우리의 겨울" })).toBeVisible();
  // Nothing but the title is put in for them, and that can go too.
  await expect(page.getByTestId("book-canvas")).toBeVisible();
  await expect(items(page)).toHaveCount(0);
  await expect(page.getByText("사진이나 글을 넣어 보세요.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "뒤표지–앞표지" }).click();
  await expect(items(page)).toHaveText("우리의 겨울");
  await page.getByRole("button", { name: "뒤로 넘기기" }).click();
  await expect(page.getByRole("status")).toHaveText("저장됨");
  const address = page.url();

  // Photos, words and dates come one by one, each a thing of its own.
  await put(page, { photo: 1 });
  await put(page, { words: "바다" });
  await put(page, { words: "바다", date: true });
  await expect(items(page)).toHaveCount(3);
  await page.keyboard.press("Delete"); // the date, still selected
  await expect(items(page)).toHaveCount(2);
  await items(page).filter({ hasText: "바다" }).focus();
  await page.keyboard.press("Enter");
  await page.getByLabel("글 내용").fill("바다, 고쳐 쓴 말");
  await expect(page.getByRole("status")).toHaveText("저장 중");
  await saved(page);
  await page.keyboard.press("Escape");
  const source = () => items(page).locator("image").getAttribute("href");
  const first = await source();
  await page.locator('[data-element-type="image"]').focus();
  await page.getByRole("button", { name: "사진 바꾸기" }).click();
  await page.getByRole("dialog", { name: "사진 바꾸기" }).getByRole("button", { name: /^사진 2 넣기/ }).click();
  expect(await source()).not.toBe(first);
  await put(page, { photo: 3 });
  await expect(items(page)).toHaveCount(3);
  // Leaving at once still keeps the photo.
  await page.getByRole("link", { name: "앨범으로" }).click();
  await expect(page).toHaveURL(`${album}?tab=books`);
  await page.getByRole("link", { name: /우리의 겨울.*쪽/ }).filter({ visible: true }).click();
  await expect(items(page).filter({ visible: true })).toHaveCount(3);
  await page.reload();
  await expect(items(page)).toHaveCount(3);
  await expect(page.getByTestId("book-canvas").getByText("바다, 고쳐 쓴 말")).toBeVisible();

  // The PDF is not for the person who makes the book, whichever way they ask.
  await expect(page.getByRole("button", { name: /PDF/ })).toHaveCount(0);
  expect((await page.request.post(address.replace("/books/", "/api/books/").replace("/edit", "/pdf"), { data: { format: "digital" } })).status()).toBe(404);

  await page.goto("/library");
  await expect(page.getByRole("link", { name: /우리의 겨울.*쪽/ })).toBeVisible();

  // Somebody else gets nothing, whichever way they ask.
  const stranger = await someoneElse(browser);
  const id = address.split("/").at(-2)!;
  expect((await stranger.request.post(`http://localhost:3100/api/books/${id}`, { data: {} })).status()).toBe(401);
  await signUp(stranger, "손님");
  await stranger.goto(address);
  await expect(stranger.getByText("이 책을 볼 수 없어요.")).toBeVisible();
  expect((await stranger.request.get(`/api/books/${id}`)).status()).toBe(404);
  expect((await stranger.request.post(`/api/books/${id}`, { data: { changeId: crypto.randomUUID(), session: crypto.randomUUID(), since: 1, steps: [] } })).status()).toBe(404);
  await stranger.context().close();

  await page.goto(address);
  await page.getByRole("heading", { level: 1 }).getByRole("button").click();
  await page.getByLabel("새 제목").filter({ visible: true }).fill("겨울, 다시");
  await page.getByRole("button", { name: "바꾸기", exact: true }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "겨울, 다시" })).toBeVisible();
  await put(page, { photo: 1 }); // a new title is not a conflict
  await saved(page);
  await menu(page, "책 지우기");
  await page.getByRole("dialog", { name: /책을 지울까요/ }).getByRole("button", { name: "지우기", exact: true }).click();
  await expect(page).toHaveURL(`${album}?tab=books`);
  await expect(visible(page, "아직 만든 책이 없어요.")).toBeVisible();
});

test("books can be renamed and deleted from the shelf", async ({ page }) => {
  await signUp(page, "정리");
  const album = await createAlbum(page, "정리할 앨범");
  await makeBook(page, album, "첫째 책");
  await makeBook(page, album, "둘째 책");
  for (const [place, title] of [["/library", "첫째 책"], [`${album}?tab=books`, "둘째 책"]]) {
    await page.goto(place);
    await page.getByRole("button", { name: `${title} 관리` }).click();
    await page.getByRole("menuitem", { name: "제목 바꾸기" }).click();
    await page.getByLabel("새 제목").filter({ visible: true }).fill("  ");
    await page.getByRole("button", { name: "바꾸기", exact: true }).click();
    await expect(page.getByText("책 제목을 적어 주세요.")).toBeVisible();
    await page.getByLabel("새 제목").filter({ visible: true }).fill(`${title} 고침`);
    await page.getByRole("button", { name: "바꾸기", exact: true }).click();
    await page.getByRole("button", { name: `${title} 고침 관리` }).click();
    await page.getByRole("menuitem", { name: "책 지우기" }).click();
    await expect(page.getByRole("heading", { name: `‘${title} 고침’ 책을 지울까요?` })).toBeVisible();
    await page.getByRole("dialog", { name: /책을 지울까요/ }).getByRole("button", { name: "지우기", exact: true }).click();
    await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${place.replace("?", "\\?")}$`));
  }
});

test("spreads move and leave, and ready-made layouts place chosen photos", async ({ page }) => {
  await signUp(page, "배치");
  const album = await createAlbum(page, "배치 앨범");
  await write(page, album, ["#c0392b", "#3248be", "#f4c86b", "#9cab91"], "네 장", "2026-12-18");
  await makeBook(page, album, "배치 책");
  await tool(page, "템플릿");
  const dialog = page.getByRole("dialog", { name: "쪽 배치 고르기" });
  await expect(dialog.getByRole("button", { name: "사진 놓기" })).toBeDisabled();
  await dialog.getByText("사진 네 장").click();
  for (const n of [1, 2, 3, 4]) await dialog.getByRole("button", { name: `사진 ${n} 고르기` }).click();
  await dialog.getByRole("button", { name: "사진 놓기" }).click();
  await expect(items(page)).toHaveCount(4);
  await tool(page, "템플릿"); // offers the side that is still blank
  await expect(dialog.getByRole("radio", { name: "2쪽" })).toBeChecked();
  await dialog.getByText("편지", { exact: true }).click();
  await dialog.getByRole("button", { name: "편지 쓰기" }).click();
  await page.getByLabel("글 내용").fill("보고 싶은 친구에게");
  await page.keyboard.press("Escape");
  await expect(items(page)).toHaveCount(5);

  const place = page.getByText(/^\d+–\d+쪽$/).and(page.locator("[aria-live]"));
  await page.getByRole("button", { name: "뒤로", exact: true }).click();
  await expect(place).toHaveText("4–5쪽");
  await expect(items(page)).toHaveCount(5);
  await page.getByRole("button", { name: "빼기", exact: true }).click();
  await expect(items(page)).toHaveCount(0);
  await page.getByRole("button", { name: "실행 취소" }).click();
  await expect(items(page)).toHaveCount(5);
  await saved(page);
  await page.reload();
  await page.getByRole("button", { name: "뒤로 넘기기" }).click();
  await expect(items(page)).toHaveCount(5);
});

test("spreads are copied and dragged into another order, and the paper is looked at closely", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, "순서");
  const album = await createAlbum(page, "순서 앨범");
  await write(page, album, ["#c0392b"], "빨간 날", "2026-12-18");
  await makeBook(page, album, "순서 책");
  await put(page, { photo: 1 });
  await put(page, { words: "빨간 날" });
  const strip = page.getByRole("navigation", { name: "쪽 목록" });
  const filled = () => strip.getByRole("listitem").evaluateAll((all) => all.map((li) => li.querySelectorAll("image").length).join(""));
  const place = page.getByText(/^\d+–\d+쪽$/).and(page.locator("[aria-live]"));

  await strip.getByRole("button", { name: "복제" }).click();
  await expect(place).toHaveText("4–5쪽");
  await expect(items(page)).toHaveCount(2);
  expect(await filled()).toBe("0110"); // a blank spread made room, so no paper was added
  await page.locator('[data-element-type="image"]').focus();
  await page.keyboard.press("Delete"); // the copy only
  expect(await filled()).toBe("0100");
  await page.keyboard.press("ControlOrMeta+z");

  await strip.getByRole("listitem").nth(1).dragTo(strip.getByRole("listitem").nth(3));
  await expect(place).toHaveText("6–7쪽");
  expect(await filled()).toBe("0101");
  await strip.getByRole("listitem").nth(1).dragTo(strip.getByRole("listitem").nth(0)); // the cover stays
  expect(await filled()).toBe("0101");
  await saved(page);
  await page.reload();
  await expect.poll(filled).toBe("0101");

  const width = async () => (await page.getByTestId("book-canvas").boundingBox())!.width;
  const fits = await width();
  await page.getByRole("button", { name: "크게 보기" }).click();
  expect(await width()).toBeCloseTo(fits * 1.25, -1);
  await page.getByRole("button", { name: "화면에 맞추기" }).click();
  expect(await width()).toBeCloseTo(fits, -1);
  await page.getByRole("button", { name: "설정", exact: true }).click();
  await expect(page.getByRole("complementary", { name: "설정" })).toHaveCount(0);
});

test("a photo picked for the cover fills it and stays an ordinary photo", async ({ page }) => {
  await signUp(page, "표지");
  const album = await createAlbum(page, "표지 앨범");
  await write(page, album, ["#c0392b", "#3248be"], "둘", "2026-12-18");
  await page.goto(`${album}/books/new`);
  await page.getByRole("button", { name: "자유롭게 만들기" }).click();
  await page.getByText("흰 표지").click();
  await page.getByRole("button", { name: "표지 사진 1" }).click();
  await page.getByRole("button", { name: "표지 사진 2" }).click(); // instead of the first
  await expect(page.getByRole("button", { name: "표지 사진 1" })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "책 만들기", exact: true }).click();
  await page.getByRole("button", { name: "뒤표지–앞표지", exact: true }).click();
  await expect(items(page)).toHaveCount(2);
  await expect(page.getByText("흰 선이 남을 수", { exact: false })).toHaveCount(0);
  await page.locator('[data-element-type="image"]').focus();
  await page.keyboard.press("Delete");
  await expect(items(page)).toHaveCount(1);
});

test("two windows keep what was done in either", async ({ page, context }) => {
  await signUp(page, "두 창");
  const album = await createAlbum(page, "충돌");
  await write(page, album, [], "편지", "2026-12-18");
  const address = await makeBook(page, album, "한 권");
  const other = await context.newPage();
  await other.goto(address);
  await expect(other.getByTestId("book-canvas")).toBeVisible();
  await put(page, { words: "편지" });
  await saved(page);
  await put(other, { words: "편지" });
  await saved(other);
  for (const window of [page, other]) await expect(items(window)).toHaveCount(2);
  await other.reload();
  await expect(items(other)).toHaveCount(2);
});

test("book and friend pages fit phone, tablet and PC", async ({ page }) => {
  test.slow();
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));
  await signUp(page, "가나다라마바사아자차카타파하가나다라마바");
  const album = await createAlbum(page, "띄어쓰기없는아주긴앨범이름".repeat(3));
  await write(page, album, ["#3248be"], "띄어쓰기없는긴글".repeat(20), "2026-08-01");
  const book = await makeBook(page, album, "띄어쓰기없는아주긴책이름이에요".repeat(2));
  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();
  const link = await page.getByLabel("초대 링크", { exact: true }).inputValue();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of [album, album, `${album}/friends`, `${album}/books/new`, "/library", book, link]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBeLessThanOrEqual(width);
    }
  }
  expect(problems).toEqual([]);
});
