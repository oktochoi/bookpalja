import { expect, test } from "@playwright/test";
import { FAKE, PASSWORD, createAlbum, mailLink, newEmail, openMenu, signUp, someoneElse } from "./accounts";

test("from the front page to a first album on the shelf", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("banner").getByRole("link", { name: "로그인" })).toHaveAttribute("href", "/login?next=/library");
  await page.getByRole("link", { name: "시작하기" }).first().click();
  await expect(page).toHaveURL(/\/signup\?next=\/library$/);
  await signUp(page, "옥토", page.url());
  await expect(page).toHaveURL(/\/library$/);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "시작하기" }).first()).toHaveAttribute("href", "/library");
  await page.getByRole("banner").getByRole("link", { name: "내 책장" }).click();
  await expect(page).toHaveURL(/\/library$/);
  await expect(page.getByText("옥토")).toBeVisible();
  await page.getByRole("link", { name: "새 앨범 만들기" }).click();

  await page.getByRole("button", { name: "앨범 만들기" }).click();
  await expect(page.getByText("앨범 이름을 적어 주세요.")).toBeVisible();
  await page.getByLabel("앨범 이름").fill("우리의 슬기로운 순간들");
  await page.getByRole("radio", { name: "버터" }).locator("..").click();
  await page.getByText("동아리·모임").click();
  await page.getByRole("button", { name: "추가 설정" }).click();
  await page.getByLabel("기록 마감일 (선택)").fill("2020-01-01");
  await page.getByRole("button", { name: "앨범 만들기" }).click();
  await expect(page.getByText("오늘이나 그 뒤의 날짜로 정해 주세요.")).toBeVisible();
  await expect(page.getByLabel("앨범 이름")).toHaveValue("우리의 슬기로운 순간들"); // nothing typed is lost
  await expect(page.getByRole("radio", { name: "버터" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "동아리·모임" })).toBeChecked();
  await page.getByLabel("기록 마감일 (선택)").fill("2099-01-31");
  await page.getByRole("button", { name: "앨범 만들기" }).click();

  await expect(page).toHaveURL(/\/albums\/[0-9a-f-]{36}$/);
  await expect(page.getByText("아직 나만 있어요 · 동아리·모임 · 2099년 1월 31일 (토)까지 기록")).toBeVisible();
  await page.getByRole("link", { name: "← 내 책장" }).click();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("main").getByRole("listitem")).toContainText("아직 나만 있어요 · 동아리·모임");
  await expect(page.getByRole("main").getByRole("listitem").locator("a > span > div").first()).toHaveCSS("background-color", "rgb(244, 200, 107)"); // butter, as chosen
});

test("a confirmation mail that cannot be sent is told as such", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("이름").fill("옥토");
  await page.getByLabel("이메일").fill("no-mail-1@example.com");
  await page.getByLabel("비밀번호").fill(PASSWORD);
  await page.getByRole("button", { name: "가입하고 시작하기" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "확인 메일을 보내지 못했어요." })).toBeVisible();
  await expect(page.getByLabel("이메일")).toHaveValue("no-mail-1@example.com");
});

test("other people cannot see an album or tell that it exists", async ({ page, browser }) => {
  await signUp(page, "방장");
  await expect(page.getByText("아직 책장이 비어 있어요.")).toBeVisible();
  const address = await createAlbum(page, "비밀 앨범");

  const visitor = await someoneElse(browser);
  await visitor.goto(address);
  await expect(visitor).toHaveURL(/\/login\?next=/);

  await signUp(visitor, "손님");
  await expect(visitor.getByText("아직 책장이 비어 있어요.")).toBeVisible();
  for (const url of [address, address.replace(/[0-9a-f-]{36}$/, "6f1f0c52-6d0e-4b6a-9a51-0d6b8f3f2a01"), address.replace(/[0-9a-f-]{36}$/, "x")]) {
    await visitor.goto(url);
    await expect(visitor.getByText("이 앨범을 볼 수 없어요.")).toBeVisible();
    await expect(visitor.getByText("비밀 앨범")).toHaveCount(0);
  }
  await visitor.context().close();
});

test("logging out, in, and resetting a password", async ({ page }) => {
  const email = await signUp(page, "민서");
  await createAlbum(page, "여름, 바다");
  await openMenu(page);
  await page.getByRole("menuitem", { name: "로그아웃" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/library");
  await expect(page).toHaveURL(/\/login\?next=%2Flibrary$/);

  await page.getByLabel("이메일").fill(email);
  await page.getByLabel("비밀번호").fill("wrong-password");
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "맞지 않아요" })).toBeVisible();
  await expect(page.getByLabel("이메일")).toHaveValue(email);

  await page.getByRole("link", { name: "비밀번호 찾기" }).click();
  await expect(page.getByRole("heading", { name: "비밀번호를 잊으셨나요?" })).toBeVisible();
  await page.getByLabel("이메일").filter({ visible: true }).fill(email);
  await page.getByRole("button", { name: "재설정 메일 받기" }).click();
  await expect(page.getByText("메일함을 확인해 주세요.")).toBeVisible();
  await page.goto((await mailLink(page, email))!);
  await page.getByLabel("새 비밀번호").fill("another-horse-2");
  await page.getByRole("button", { name: "비밀번호 바꾸기" }).click();
  await expect(page.getByRole("link", { name: /여름, 바다/ })).toBeVisible();

  await openMenu(page);
  await page.getByRole("menuitem", { name: "로그아웃" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/login?next=https://evil.test");
  await page.getByLabel("이메일").fill(email);
  await page.getByLabel("비밀번호").fill("another-horse-2");
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/localhost:3100\/library$/); // never to another site
});

test("email links work from the front page and explain themselves when they fail", async ({ page, browser }) => {
  const email = newEmail();
  await page.goto("/signup");
  await page.getByLabel("이름").fill("지우");
  await page.getByLabel("이메일").fill(email);
  await page.getByLabel("비밀번호").fill(PASSWORD);
  await page.getByRole("button", { name: "가입하고 시작하기" }).click();
  await expect(page.getByText("메일함을 확인해 주세요.")).toBeVisible();
  const code = new URL((await mailLink(page, email))!).searchParams.get("code");

  const other = await someoneElse(browser); // opened in another browser
  await other.goto(`/?code=${code}`);
  await expect(other.getByText("링크를 확인하지 못했어요.", { exact: false })).toBeVisible();
  await other.context().close();

  await page.goto(`/?code=${code}`); // what Supabase does when the address is not on its list
  await expect(page).toHaveURL(/\/library$/);

  // A known address gets the same answer as a new one.
  await page.context().clearCookies();
  await page.goto("/signup");
  await page.getByLabel("이름").fill("다른 사람");
  await page.getByLabel("이메일").fill(email);
  await page.getByLabel("비밀번호").fill(PASSWORD);
  await page.getByRole("button", { name: "가입하고 시작하기" }).click();
  await expect(page.getByText("메일함을 확인해 주세요.")).toBeVisible();
});

test("a failing database is explained and loses no input", async ({ page }) => {
  const email = await signUp(page, "하린");
  await page.goto("/albums/new");
  await page.getByLabel("앨범 이름").fill("겨울 산책");
  await page.request.get(`${FAKE}/test/rest?down=${email}`);
  try {
    await page.getByRole("button", { name: "앨범 만들기" }).click();
    await expect(page.getByText("앨범을 만들지 못했어요.", { exact: false })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByLabel("앨범 이름")).toHaveValue("겨울 산책");
    await page.goto("/library");
    await expect(page.getByText("책장을 불러오지 못했어요.").filter({ visible: true })).toBeVisible({ timeout: 15_000 });
  } finally {
    await page.request.get(`${FAKE}/test/rest?down=`);
  }
});

test("every page fits phone, tablet and PC without errors", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));
  const check = async (paths: string[]) => {
    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      for (const path of paths) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.getByRole("status").filter({ hasText: "중이에요", visible: true })).toHaveCount(0); // measure the page, not its placeholder
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBeLessThanOrEqual(width);
      }
    }
  };
  await check(["/", "/login", "/signup", "/auth/forgot-password"]);
  await signUp(page, "가나다라마바사아자차카타파하가나다라마바");
  const album = await createAlbum(page, "아주아주긴이름도띄어쓰기없이잘들어가는지확인하는앨범이름입니다정말로요진짜");
  await check(["/library", "/albums/new", album]);
  expect(problems).toEqual([]);
});

test("a second album made without reloading is a new album", async ({ page }) => {
  await signUp(page, "연속");
  for (const title of ["첫째", "둘째"]) {
    await page.getByRole("link", { name: /새 앨범/ }).filter({ visible: true }).first().click();
    await expect(page.getByRole("heading", { name: "새로운 앨범" })).toBeVisible();
    await expect(page.getByLabel("앨범 이름").filter({ visible: true })).toHaveValue("");
    await page.getByLabel("앨범 이름").filter({ visible: true }).fill(title);
    await page.getByRole("button", { name: "앨범 만들기" }).filter({ visible: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await page.getByRole("link", { name: "← 내 책장" }).filter({ visible: true }).click();
    await expect(page.getByRole("heading", { name: "내 책장" })).toBeVisible();
  }
  await expect(page.getByRole("main").getByRole("listitem").filter({ visible: true })).toHaveCount(2);
});
