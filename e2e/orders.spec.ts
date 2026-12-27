import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAKE, createAlbum, openMenu, signUp, someoneElse } from "./accounts";
import { fillOrder, makeBook, menu, put, submit, visible, write } from "./book-steps";

test("a book is ordered, handled by an admin, and survives its book", async ({ page, browser }) => {
  test.slow();
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await signUp(page, "옥토");
  const album = await createAlbum(page, "주문 앨범");
  await write(page, album, ["#3248be"], "바다", "2026-12-18");
  const book = await makeBook(page, album, "우리 바다");
  await put(page, { photo: 1 });
  // Ordering at once still takes the latest pages along.
  await expect(page.getByRole("link", { name: "인쇄 주문하기" })).toHaveCount(0);
  await page.getByRole("button", { name: "미리보기" }).click();
  const preview = page.getByRole("dialog", { name: "책 미리보기" });
  // What may print badly is told only now, and each leads to its part.
  await expect(preview.getByText("인쇄하면 흐릴 수 있어요")).toHaveCount(0);
  await preview.getByRole("link", { name: "인쇄 주문하기" }).click();
  await preview.getByRole("region", { name: "인쇄 확인" }).getByRole("button", { name: /사진.*인쇄하면 흐릴 수 있어요/ }).click();
  await expect(preview).toHaveCount(0);
  await expect(page.getByRole("region", { name: "선택한 항목" }).getByText("바꾸기")).toBeVisible();
  await page.getByRole("button", { name: "미리보기" }).click();
  await preview.getByRole("link", { name: "인쇄 주문하기" }).click();
  await preview.getByRole("link", { name: "이대로 주문하기" }).click();
  await expect(page.getByRole("heading", { name: "종이책으로 받아 볼까요?" })).toBeVisible();

  await submit(page);
  await expect(page.getByText("받는 사람을 적어 주세요.")).toBeVisible();
  await expect(page.getByText("동의해야 주문을 신청할 수 있어요.")).toBeVisible();
  await fillOrder(page);
  await submit(page);
  await expect(page.getByText("주문을 신청했어요.", { exact: false })).toBeVisible();
  await expect(page.getByText("신청을 받았어요. 확인하고 안내할게요.")).toBeVisible();

  const admin = await someoneElse(browser);
  const email = await signUp(admin, "관리자");
  await openMenu(admin);
  await expect(admin.getByRole("menuitem", { name: "내 주문" })).toBeVisible();
  await expect(admin.getByRole("menuitem", { name: "주문 관리" })).toHaveCount(0);
  await admin.goto("/admin");
  await expect(admin.getByText("볼 수 없는 페이지예요.")).toBeVisible();
  await admin.request.get(`${FAKE}/test/admin?email=${email}`);
  await admin.goto("/library");
  await openMenu(admin);
  await admin.getByRole("menuitem", { name: "주문 관리" }).click();
  await admin.getByRole("link", { name: /새 신청/ }).filter({ hasText: "우리 바다" }).click();
  await expect(visible(admin, "010-1234-5678")).toBeVisible();
  await expect(visible(admin, "(37554) 포항시 북구 어딘가로 1")).toBeVisible();

  // The order has its own file, so the book may go.
  await page.goto(book);
  await menu(page, "책 지우기");
  await page.getByRole("dialog", { name: /책을 지울까요/ }).getByRole("button", { name: "지우기", exact: true }).click();
  await expect(page).toHaveURL(`${album}?tab=books`);
  const link = admin.getByRole("link", { name: "인쇄용 PDF 받기" });
  const [download] = await Promise.all([admin.waitForEvent("download"), link.click()]);
  const pdf = readFileSync((await download.path())!).toString("latin1");
  expect(pdf).toContain("TrimBox");
  expect(pdf).toContain("/Subtype /Image");
  expect(download.suggestedFilename()).toContain("우리 바다_2권");

  await admin.reload();
  await expect(admin.getByRole("region", { name: "파일을 받은 기록" }).getByRole("listitem")).toHaveText(/^관리자 · /);

  await admin.getByLabel("진행 상태").selectOption("printing");
  await admin.getByLabel("금액 (원)").fill("39,800");
  await admin.getByLabel("주문한 사람에게 보일 안내").fill("다음 주에 보낼게요.");
  await admin.getByRole("button", { name: "저장" }).click();
  await expect(admin.getByText("저장했어요.", { exact: false })).toBeVisible();
  await page.goto("/orders");
  await expect(page.getByText("책을 만들고 있어요.")).toBeVisible();
  await expect(page.getByText("39,800원")).toBeVisible();
  await expect(page.getByText("다음 주에 보낼게요.")).toBeVisible();
  await expect(page.getByRole("button", { name: /신청 취소/ })).toHaveCount(0);

  // Nobody else reaches the file: not even the one who ordered it.
  const file = (await link.getAttribute("href"))!;
  expect((await page.request.get(file)).status()).toBe(404);
  const stranger = await someoneElse(browser);
  expect((await stranger.request.get(file)).status()).toBe(401);
  await signUp(stranger, "손님");
  expect((await stranger.request.get(file)).status()).toBe(404);
  await stranger.goto("/orders");
  await expect(stranger.getByText("아직 주문한 책이 없어요.")).toBeVisible();

  for (const width of [360, 768, 1440]) {
    for (const [who, path] of [[page, "/orders"], [admin, "/admin"], [admin, admin.url()]] as const) {
      await who.setViewportSize({ width, height: 844 });
      await who.goto(path);
      await expect(who.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(who.getByRole("status").filter({ hasText: "불러오는 중" })).toHaveCount(0);
      expect(await who.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBeLessThanOrEqual(width);
    }
  }
  expect(problems).toEqual([]);
  await admin.context().close();
  await stranger.context().close();
});

test("an order can be canceled until it is confirmed", async ({ page, browser }) => {
  await signUp(page, "취소");
  const album = await createAlbum(page, "취소 앨범");
  const book = await makeBook(page, album, "취소할 책");
  await page.goto("/library");
  await page.getByRole("button", { name: "취소할 책 관리" }).click();
  await page.getByRole("menuitem", { name: "인쇄 주문하기" }).click();
  await expect(page).toHaveURL(book.replace("/edit", "/order"));
  await fillOrder(page, "1");
  await submit(page);
  await expect(page).toHaveURL(/\/orders\?new=/);

  const admin = await someoneElse(browser);
  await admin.request.get(`${FAKE}/test/admin?email=${await signUp(admin, "관리자 둘")}`);
  await admin.goto("/admin?status=requested");
  await admin.getByRole("link", { name: /취소할 책/ }).click();
  await expect(admin.getByLabel("진행 상태")).toBeVisible();
  const file = (await admin.getByRole("link", { name: "인쇄용 PDF 받기" }).getAttribute("href"))!;

  await page.getByRole("button", { name: "취소할 책 신청 취소" }).click();
  await page.getByRole("button", { name: "주문 취소하기" }).click();
  await expect(page.getByText("취소된 주문이에요.")).toBeVisible();
  // The admin still has the old page open.
  await admin.getByLabel("진행 상태").selectOption("confirmed");
  await admin.getByRole("button", { name: "저장" }).click();
  await expect(admin.getByText("그사이 주문 상태가 바뀌었어요.", { exact: false })).toBeVisible();
  expect((await admin.request.get(file)).status()).toBe(404);
  await admin.reload();
  await expect(admin.getByText("취소된 주문이라 책 파일을 받을 수 없어요.")).toBeVisible();
  await admin.context().close();
});
