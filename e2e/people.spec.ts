import { type Page, expect, test } from "@playwright/test";
import { FAKE, PASSWORD, befriend, createAlbum, file, jpeg, mailLink, newEmail, openMenu, signUp, someoneElse } from "./accounts";
import { makeBook, visible, write } from "./book-steps";

const heard = (page: Page) => expect.poll(async () => (await (await page.request.get(`${FAKE}/test/signals`)).json()).listening).toBeGreaterThan(0);

test("requests and answers show up by themselves, and the link stays the same", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "방장");
  const album = await createAlbum(page, "겨울 바다");
  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();
  const link = await page.getByLabel("초대 링크", { exact: true }).inputValue();
  await page.reload();
  await expect(page.getByLabel("초대 링크", { exact: true })).toHaveValue(link);

  // What KakaoTalk reads to show the link in a chat.
  const seen = await (await page.request.get(link, { headers: { cookie: "", "user-agent": "facebookexternalhit/1.1; kakaotalk-scrap/1.0; +https://devtalk.kakao.com/t/scrap/33984" } })).text();
  const head = seen.slice(0, seen.indexOf("</head>"));
  expect(head).toContain('<meta property="og:title" content="방장님이 ‘겨울 바다’ 앨범에 초대했어요."/>');
  expect(head).toContain("가입하지 않고 이름만 적어도 참여할 수 있어요.");
  expect(head).toMatch(/<meta property="og:image" content="[^"]+opengraph-image/);

  const friend = await someoneElse(browser);
  await friend.goto(link);
  await friend.getByLabel("이름").fill("하린");
  await friend.getByRole("button", { name: "참여 요청하기" }).click();
  await expect(friend.getByRole("heading", { name: "참여를 요청했어요." })).toBeVisible();
  // Nobody reloads anything from here on.
  await expect(page.getByRole("button", { name: "하린 승인" })).toBeVisible();
  await page.getByRole("button", { name: "하린 승인" }).click();
  await expect(friend).toHaveURL(album);
  await expect(friend.getByRole("heading", { level: 1, name: "겨울 바다" })).toBeVisible();

  await page.goto("/library");
  await heard(page);
  const second = await (await browser.newContext({ userAgent: "Mozilla/5.0 (iPhone) KAKAOTALK 25.1" })).newPage();
  await second.goto(link);
  await expect(second.getByText("나중에도 이 앨범을 보려면 다른 브라우저에서 참여해 주세요.")).toBeVisible();
  await expect(second.getByRole("link", { name: "다른 브라우저로 열기" })).toHaveAttribute("href", `kakaotalk://web/openExternal?url=${encodeURIComponent(link)}`);
  // The name comes first, then the advice.
  const [name, advice] = [await second.getByLabel("이름").boundingBox(), await second.getByText("나중에도 이 앨범을 보려면", { exact: false }).boundingBox()];
  expect(name!.y).toBeLessThan(advice!.y);
  await second.getByLabel("이름").fill("지우");
  await second.getByRole("button", { name: "참여 요청하기" }).click();
  await page.getByRole("link", { name: "참여 요청 1개" }).click();
  await page.getByRole("button", { name: "지우 거절" }).click();
  await expect(page.getByText("지우님의 요청을 거절했어요.")).toBeVisible();
  await expect(second.getByText("이 링크로는 참여할 수 없어요.")).toBeVisible();
  // The shelf says why there is no album, until that is put away.
  await second.goto("/library");
  const refused = second.getByText("‘겨울 바다’ 앨범 참여 요청이 승인되지 않았어요.", { exact: false });
  await expect(refused).toBeVisible();
  const putAway = second.waitForResponse((response) => response.request().method() === "POST");
  await second.getByRole("button", { name: "겨울 바다 알림 닫기" }).click();
  await expect(refused).toHaveCount(0);
  await putAway;
  await second.reload();
  await expect(second.getByText("볼 수 있는 앨범이 없어요.")).toBeVisible();
  await expect(refused).toHaveCount(0);

  // Out of the album while looking at it.
  await friend.goto(`${album}/friends`);
  await expect(visible(friend, "앨범을 보는 사람 2")).toBeVisible();
  await page.getByRole("button", { name: "하린 내보내기" }).click();
  await page.getByRole("button", { name: "내보내기", exact: true }).filter({ visible: true }).last().click();
  await expect(friend.getByText("이 앨범을 볼 수 없어요.")).toBeVisible();
  await friend.goto("/library");
  await expect(friend.getByText("‘겨울 바다’ 앨범의 멤버에서 빠져서 더 이상 볼 수 없어요.", { exact: false })).toBeVisible();
  await friend.context().close();
  await second.context().close();
});

test("a lost confirmation email can be had again, and a forgotten password leads back to the invitation", async ({ page, browser }) => {
  test.slow();
  const host = await someoneElse(browser);
  await signUp(host, "방장");
  await host.goto(`${await createAlbum(host, "잊은 앨범")}/friends`);
  await host.getByRole("button", { name: "초대 링크 만들기" }).click();
  const link = await host.getByLabel("초대 링크", { exact: true }).inputValue();

  const email = newEmail();
  await page.goto(link);
  await page.getByRole("link", { name: "가입하고 요청하기" }).click();
  await expect(page.getByRole("heading", { name: "우리의 추억을 시작해요." })).toBeVisible();
  await page.getByLabel("이름").filter({ visible: true }).fill("민서");
  await page.getByLabel("이메일").filter({ visible: true }).fill(email);
  const password = page.getByLabel("비밀번호").filter({ visible: true });
  await password.fill(PASSWORD);
  await page.getByRole("button", { name: "입력한 글자 보기" }).filter({ visible: true }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "가입하고 시작하기" }).click();
  await expect(page.getByRole("button", { name: /메일 다시 받기 \(\d+초\)/ })).toBeDisabled();
  const first = await mailLink(page, email);

  await page.goto(`/login?next=${encodeURIComponent(new URL(link).pathname)}`);
  await page.getByLabel("이메일").filter({ visible: true }).fill(email);
  await page.getByLabel("비밀번호").filter({ visible: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "로그인" }).click();
  await page.getByRole("button", { name: "인증 메일 다시 받기" }).click();
  await expect(page.getByText("인증 메일을 보냈어요.")).toBeVisible();
  const again = await mailLink(page, email);
  expect(again).not.toBe(first);
  await page.goto(again!);
  await expect(page).toHaveURL(link);
  await expect(page.getByRole("heading", { name: "참여를 요청했어요." })).toBeVisible();
  // Signed in already: no need to do it again.
  await page.goto("/login");
  await expect(page).toHaveURL(/\/library$/);

  await page.context().clearCookies();
  await page.goto(`/login?next=${encodeURIComponent(new URL(link).pathname)}`);
  await page.getByRole("link", { name: "비밀번호 찾기" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: "비밀번호를 잊으셨나요?" })).toBeVisible();
  await page.getByLabel("이메일").filter({ visible: true }).fill(email);
  await page.getByRole("button", { name: "재설정 메일 받기" }).click();
  await expect(page.getByText("비밀번호 재설정 메일을 보냈어요.")).toBeVisible();
  await page.goto((await mailLink(page, email))!);
  await page.getByLabel("새 비밀번호").fill("another-horse-2");
  await page.getByRole("button", { name: "비밀번호 바꾸기" }).click();
  await expect(page).toHaveURL(link);
  await page.goto("/auth/confirm?type=recovery&token_hash=old");
  await expect(page.getByText("메일을 다시 받아 주세요.", { exact: false })).toBeVisible();
  await host.context().close();
});

test("a name is changed, and an account closed without taking the friends' album along", async ({ page, browser }) => {
  test.slow();
  const email = await signUp(page, "옥토");
  const alone = await createAlbum(page, "혼자 앨범");
  await write(page, alone, ["#3248be"], "혼자 본 바다", "2026-08-01");
  const album = await createAlbum(page, "같이 앨범");
  await write(page, album, ["#3248be"], "방장의 사진", "2026-08-01");
  await makeBook(page, album, "같이 만든 책");
  const friend = await befriend(page, browser, album, "하린");
  await write(friend, album, ["#c0392b"], "하린의 사진", "2026-08-02");

  await page.goto("/library");
  await openMenu(page);
  await page.getByRole("menuitem", { name: "내 계정" }).click();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByLabel("이름").fill("문어");
  await page.getByRole("button", { name: "이름 바꾸기" }).click();
  await expect(page.getByRole("banner").getByText("문어", { exact: true })).toBeVisible();

  await page.getByText("회원 탈퇴").click();
  await page.getByLabel("비밀번호", { exact: true }).fill("wrong-password");
  await page.getByLabel("위 내용을 확인했어요.").check();
  await page.getByRole("button", { name: "탈퇴하기" }).click();
  await expect(page.getByText("비밀번호가 맞지 않아요.")).toBeVisible();
  await page.getByLabel("비밀번호", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "탈퇴하기" }).click();
  await expect(page.getByText("탈퇴했어요. 내 사진과 글을 지웠어요.")).toBeVisible();
  expect(await (await page.request.get(`${FAKE}/test/left?name=${encodeURIComponent("문어")}`)).json()).toEqual({ people: 0, files: 0 });

  await page.getByLabel("이메일").filter({ visible: true }).fill(email);
  await page.getByLabel("비밀번호").filter({ visible: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page.getByText("이메일이나 비밀번호가 맞지 않아요.")).toBeVisible();

  await friend.goto(album);
  await expect(friend.getByRole("article")).toHaveCount(1);
  await expect(friend.getByRole("article")).toContainText("하린의 사진");
  await expect(friend.getByRole("link", { name: "앨범 꾸미기" })).toBeVisible();
  await friend.getByRole("link", { name: /^우리의 책/ }).click();
  await expect(friend.getByRole("link", { name: /같이 만든 책/ }).first()).toBeVisible();
  await friend.goto("/account");
  await friend.getByText("내 기록 모두 지우기").click();
  await friend.getByLabel("위 내용을 확인했어요.").check();
  await friend.getByRole("button", { name: "모두 지우고 나가기" }).click();
  await expect(friend.getByText("탈퇴했어요.", { exact: false })).toBeVisible();
  await friend.context().close();
});

test("files that would not go are taken by the next try", async ({ page }) => {
  await signUp(page, "재시도");
  const album = await createAlbum(page, "지울 사진첩");
  await page.goto(`${album}/memories/new`);
  await page.locator('input[type="file"][multiple]').setInputFiles(file("a.jpg", await jpeg(900, 600, "#333")));
  await page.getByLabel("그때 어떤 일이 있었나요?").fill("글");
  await page.getByRole("button", { name: "기록 남기기" }).click();
  await expect(page).toHaveURL(album);
  await page.goto("/account");
  await page.getByText("회원 탈퇴").click();
  await page.getByLabel("비밀번호", { exact: true }).fill(PASSWORD);
  await page.getByLabel("위 내용을 확인했어요.").check();
  await page.request.get(`${FAKE}/test/stuck?on=1`);
  await page.getByRole("button", { name: "탈퇴하기" }).click();
  await expect(page.getByText("사진 파일을 모두 지우지 못했어요.", { exact: false })).toBeVisible();
  await page.request.get(`${FAKE}/test/stuck?on=`);
  await page.getByLabel("위 내용을 확인했어요.").check();
  await page.getByRole("button", { name: "탈퇴하기" }).click();
  await expect(page.getByText("탈퇴했어요.", { exact: false })).toBeVisible();
});
