import { readFileSync } from "node:fs";
import { type Page, expect, test } from "@playwright/test";
import { FAKE, createAlbum, openMenu, signUp, someoneElse } from "./accounts";
import { fillOrder, makeBook, menu, orderFromShelf, put, saved, submit, visible, write } from "./book-steps";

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
  await page.getByRole("button", { name: "미리보기" }).click();
  await page.getByRole("dialog", { name: "책 미리보기" }).getByRole("link", { name: "종이책 주문" }).click();
  // What may print badly is told only now, before the address, and each leads to its part.
  const check = page.getByRole("region", { name: "인쇄 확인" });
  await expect(check.getByText("인쇄하면 흐릴 수 있어요")).toBeVisible();
  await expect(check.getByText("빈 쪽이 5쪽 있어요")).toBeVisible();
  await expect(page.getByLabel("받는 사람")).toHaveCount(0);
  await check.getByRole("link", { name: "3쪽 사진 고치기" }).click();
  await expect(page.getByRole("region", { name: "선택한 항목" }).filter({ visible: true }).getByText("바꾸기")).toBeVisible();
  // From the album it is the same.
  await page.goto(`${album}?tab=books`);
  await orderFromShelf(page, "우리 바다");
  await expect(page.getByRole("heading", { name: "종이책으로 받아 볼까요?" })).toBeVisible();
  // The inside can be looked at before anything is typed.
  await page.getByRole("button", { name: "책 넘겨 보기" }).click();
  const inside = page.getByRole("dialog", { name: "책 미리보기" });
  await inside.getByRole("button", { name: "다음 장" }).click();
  await expect(inside.locator("image").first()).toBeVisible();
  await inside.getByRole("button", { name: "닫기" }).click();
  await page.getByRole("button", { name: "주소 적기" }).click();
  await expect(page.getByText("신청한 뒤에 고친 내용은 들어가지 않아요.")).toBeVisible();

  await submit(page);
  await expect(page.getByText("받는 사람을 적어 주세요.")).toBeVisible();
  await expect(page.getByText("동의해야 주문할 수 있어요.")).toBeVisible();
  await fillOrder(page);
  await submit(page);
  await expect(page.getByText("신청을 받았어요. 금액과 입금 방법은 여기에서 알려 드릴게요.")).toHaveCount(1);
  // The shelf says so as well, and leads back here.
  const order = page.url().replace(/\?.*/, "");
  await page.getByRole("link", { name: "내 책장으로" }).click();
  await page.getByRole("link", { name: /^우리 바다 주문 보기: 주문 신청함 · \d+월 \d+일$/ }).click();
  await expect(page).toHaveURL(order);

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
  await admin.getByRole("link", { name: /새 주문/ }).filter({ hasText: "우리 바다" }).click();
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
  await page.getByRole("link", { name: /우리 바다/ }).click();
  await expect(page.getByText("책을 만들고 있어요.")).toBeVisible();
  await expect(page.getByText("39,800원").first()).toBeVisible();
  await expect(page.getByText("다음 주에 보낼게요.")).toBeVisible();
  await expect(page.getByRole("button", { name: "주문 취소" })).toHaveCount(0);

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
    for (const [who, path] of [[page, "/orders"], [page, page.url()], [admin, "/admin"], [admin, "/admin/settings"], [admin, admin.url()]] as const) {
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
  await orderFromShelf(page, "취소할 책");
  await expect(page).toHaveURL(book.replace("/edit", "/order"));
  await fillOrder(page, "1");
  await submit(page);
  await expect(page).toHaveURL(/\/orders\/.+\?new=1/);

  const admin = await someoneElse(browser);
  await admin.request.get(`${FAKE}/test/admin?email=${await signUp(admin, "관리자 둘")}`);
  await admin.goto("/admin?status=requested");
  await admin.getByRole("link", { name: /취소할 책/ }).click();
  await expect(admin.getByLabel("진행 상태")).toBeVisible();
  const file = (await admin.getByRole("link", { name: "인쇄용 PDF 받기" }).getAttribute("href"))!;

  await page.getByRole("button", { name: "주문 취소", exact: true }).click();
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

test.describe("selling", () => {
  test.describe.configure({ mode: "serial" });
  /** Instead of the window of Toss: it comes back at once, as after choosing a card. */
  async function tossWindow(page: Page) {
    await page.route("https://js.tosspayments.com/**", (route) => route.fulfill({ contentType: "text/javascript", body: `
      window.TossPayments = (key) => ({ payment: ({ customerKey }) => ({ requestPayment: async (r) => {
        if (key !== "test_ck_e2e" || customerKey !== "ANONYMOUS" || !/^모아 포토북/.test(r.orderName)) throw new Error("bad request");
        if (window.closes) throw Object.assign(new Error("closed"), { code: "USER_CANCEL" });
        const { paymentKey } = await (await fetch("${FAKE}/test/toss/pay?order=" + r.orderId + "&amount=" + r.amount.value)).json();
        location.href = r.successUrl + "?paymentType=NORMAL&orderId=" + r.orderId + "&paymentKey=" + paymentKey + "&amount=" + r.amount.value;
      } }) });
      window.TossPayments.ANONYMOUS = "ANONYMOUS";` }));
  }
  const does = (page: Page, what: string) => page.request.get(`${FAKE}/test/toss?does=${what}`);
  async function shopkeeper(admin: Page, name: string) {
    await admin.request.get(`${FAKE}/test/admin?email=${await signUp(admin, name)}`);
    await admin.goto("/admin/settings");
  }
  async function sell(admin: Page, on: boolean, book = "19,900") {
    await admin.goto("/admin/settings");
    await admin.getByLabel("책 한 권 (원)").fill(book);
    await admin.getByLabel("배송비 (원)").fill("3,000");
    await admin.getByLabel("이 가격으로 판매하기").setChecked(on);
    await admin.getByRole("button", { name: "저장" }).click();
    await expect(admin.getByText(on ? "카드로 결제받고 있어요." : "금액 없이 신청만 받고 있어요.")).toBeVisible();
  }

  test("a book is bought by card, refused once, confirmed after a lost answer, and refunded", async ({ page, browser }) => {
    test.setTimeout(150_000);
    const admin = await someoneElse(browser);
    try {
      await shopkeeper(admin, "주인");
      await expect(admin.getByText("카드 결제 (테스트 키)")).toBeVisible();
      await expect(admin.getByText("테스트 결제라 실제로 돈을 받지 않아요.", { exact: false })).toBeVisible();
      await admin.getByLabel("이 가격으로 판매하기").check();
      await admin.getByRole("button", { name: "저장" }).click();
      await expect(admin.getByText("판매하려면 책값을 적어 주세요.")).toBeVisible();
      await sell(admin, true);

      await tossWindow(page);
      await signUp(page, "손님");
      const album = await createAlbum(page, "사는 앨범");
      await write(page, album, ["#3248be"], "바다", "2026-12-18");
      const book = await makeBook(page, album, "살 책");
      await put(page, { photo: 1 });
      await saved(page);
      await page.goto(book.replace("/edit", "/order"));
      await fillOrder(page, "2");
      await expect(page.getByLabel("금액").getByText("42,800원")).toBeVisible();
      // The price moves while the form is open: nothing is ordered at a price nobody saw.
      await sell(admin, true, "20,900");
      await page.getByRole("button", { name: "42,800원 주문하기" }).click();
      await expect(page.getByText("그사이 금액이나 결제 방법이 바뀌었어요.", { exact: false })).toBeVisible();
      await page.getByRole("button", { name: "44,800원 주문하기" }).click();
      await expect(page.getByText("아직 결제하지 않은 주문이에요.")).toBeVisible();
      const order = page.url().split("?")[0];
      const pay = page.getByRole("button", { name: "44,800원 결제하기" });

      await page.evaluate("window.closes = true");
      await pay.click();
      await expect(pay).toBeEnabled();
      await page.evaluate("window.closes = false");
      await does(page, "reject");
      await pay.click();
      await expect(page.getByText("결제하지 못했어요.", { exact: false })).toBeVisible();

      // A smaller amount in the address buys nothing.
      const id = order.split("/").at(-1)!;
      await does(page, "");
      const { paymentKey } = await (await page.request.get(`${FAKE}/test/toss/pay?order=${id}&amount=100`)).json();
      await page.goto(`${order}/paid?paymentKey=${paymentKey}&orderId=${id}&amount=100`);
      await expect(page.getByText("아직 결제하지 않은 주문이에요.")).toBeVisible();

      // Taken, but the answer is lost: it is not asked for twice.
      await does(page, "lost");
      await pay.click();
      await expect(page.getByText("결제 결과를 아직 받지 못했어요.")).toBeVisible();
      await expect(pay).toHaveCount(0);
      await expect(page.getByRole("button", { name: "주문 취소" })).toHaveCount(0);
      await does(page, "");
      await page.getByRole("button", { name: "다시 확인" }).click();
      await expect(page.getByText("결제했어요. 확인한 다음 제작을 시작할게요.")).toBeVisible();
      await expect(page.getByRole("link", { name: "영수증 보기" })).toBeVisible();

      await admin.goto("/admin");
      await admin.getByRole("link", { name: /새 주문.*살 책/ }).click();
      await expect(admin.getByText("카드 결제 (카드)", { exact: false })).toBeVisible();
      await expect(admin.getByLabel("진행 상태").getByRole("option", { name: "취소" })).toHaveCount(0);
      await expect(admin.getByLabel("금액 (원)")).toHaveCount(0);
      await admin.getByLabel("진행 상태").selectOption("confirmed");
      await admin.getByRole("button", { name: "저장" }).click();
      await expect(admin.getByRole("region", { name: "처리 기록" }).getByRole("listitem").first()).toHaveText(/^확인함 · 주인/);

      await page.reload();
      await page.getByText("취소 요청하기").click();
      await page.getByLabel("취소하는 이유").fill("날짜를 잘못 적었어요.");
      await page.getByRole("button", { name: "요청 보내기" }).click();
      await expect(page.getByText("취소 요청을 받았어요.", { exact: false })).toBeVisible();
      await admin.goto("/admin");
      await admin.getByRole("navigation", { name: "상태별로 보기" }).getByRole("link", { name: /취소 요청/ }).click();
      await admin.getByRole("link", { name: /살 책/ }).click();
      await expect(admin.getByText("날짜를 잘못 적었어요.")).toBeVisible();
      await admin.getByRole("button", { name: "환불하고 취소" }).click();
      await admin.getByRole("dialog").getByRole("button", { name: "환불하고 취소" }).click();
      await expect(admin.getByText("-44,800원")).toBeVisible();
      await page.goto(order);
      await expect(page.getByText("취소하고 환불한 주문이에요.")).toBeVisible();
    } finally {
      await does(page, "");
      await sell(admin, false);
      await admin.context().close();
    }
  });

  test("messages from Toss are looked up, not believed", async ({ request }) => {
    const send = (data: unknown) => request.post("/api/payments/toss", { data }).then((answer) => answer.status());
    expect(await send({ eventType: "PAYMENT_STATUS_CHANGED", data: { paymentKey: "made-up", status: "DONE" } })).toBe(200);
    expect(await send("nonsense")).toBe(200);
    await request.get(`${FAKE}/test/toss?does=down`);
    expect(await send({ eventType: "PAYMENT_STATUS_CHANGED", data: { paymentKey: "made-up" } })).toBe(502);
    await request.get(`${FAKE}/test/toss?does=`);
  });
});
