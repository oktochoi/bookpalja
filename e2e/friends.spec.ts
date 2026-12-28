import { expect, test } from "@playwright/test";
import { PASSWORD, createAlbum, mailLink, newEmail, openMenu, signUp, someoneElse } from "./accounts";
import { fillOrder, makeBook, old, put, saved, unprinted, visible, write } from "./book-steps";

test("friends join by link, share memories, and leave the book when they say so", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "여름 동아리");
  await write(page, album, ["#3248be"], "나만 보던 기록", "2026-08-01");
  await old(page, "나만 보던 기록", "private");
  await write(page, album, [], "처음부터 함께", "2026-07-31");

  await page.getByRole("link", { name: "멤버 초대" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();
  const link = await page.getByLabel("초대 링크", { exact: true }).inputValue();
  expect(link).toMatch(/^http:\/\/localhost:3100\/invite\/[a-km-np-z2-9]{8}$/);

  // The link leads through signing up and back.
  const friend = await someoneElse(browser);
  await friend.goto(link);
  await expect(friend.getByText(/옥토님이 ‘.+’ 앨범에 초대했어요\./)).toBeVisible();
  await expect(friend.getByText("나만 보던 기록")).toHaveCount(0);
  await signUp(friend, "하린", (await friend.getByRole("link", { name: "가입하고 요청하기" }).getAttribute("href"))!);
  await expect(friend).toHaveURL(link);
  // Signing up through the link has asked already.
  await expect(friend.getByRole("heading", { name: "참여를 요청했어요." })).toBeVisible();
  await friend.goto(album);
  await expect(friend.getByText("이 앨범을 볼 수 없어요.")).toBeVisible();
  await friend.goto("/library");
  await expect(friend.getByRole("listitem").filter({ hasText: "여름 동아리" })).toContainText("승인을 기다리고 있어요 · 옥토님의 앨범");

  await page.goto("/library");
  await page.getByRole("link", { name: "참여 요청 1개" }).click();
  await page.getByRole("button", { name: "하린 승인" }).click();
  await expect(visible(page, "앨범을 보는 사람 2")).toBeVisible();

  // Everything is there for the new friend, except what was kept private on purpose.
  await friend.goto(album);
  await expect(friend.getByRole("heading", { level: 1, name: "여름 동아리" })).toBeVisible();
  await expect(friend.getByRole("article")).toHaveCount(1);
  await expect(friend.getByRole("article")).toContainText("처음부터 함께");
  await page.goto(album);
  await expect(visible(page, "내 기록 1개는 아직 함께 쓰지 않아요.")).toBeVisible();
  await page.getByRole("button", { name: "모두 공유하기" }).click();
  await expect(visible(page, "아직 함께 쓰지 않아요.")).toHaveCount(0);
  await friend.reload();
  await expect(friend.getByRole("article")).toHaveCount(2);
  await expect(friend.getByRole("article").first()).toContainText("나만 보던 기록");
  await expect.poll(() => friend.getByRole("article").locator("img").evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(friend.getByRole("link", { name: "책 만들기" })).toBeVisible();

  // Only the album's maker invites and removes people.
  await friend.getByRole("link", { name: "함께하는 사람" }).filter({ visible: true }).click();
  await expect(visible(friend, "앨범을 보는 사람 2")).toBeVisible();
  await expect(friend.getByRole("button", { name: /내보내기|초대 링크/ })).toHaveCount(0);

  await write(friend, album, ["#c0392b"], "하린의 사진", "2026-08-02");
  await unprinted(friend, "하린의 사진");
  await write(friend, album, [], "하린의 비밀", "2026-08-03");
  await old(friend, "하린의 비밀", "private");

  await page.goto(album);
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByText("하린의 비밀")).toHaveCount(0);
  await page.getByRole("link", { name: "2026년 8월 2일 (일) 기록 보기" }).click();
  await expect(visible(page, "하린의 사진")).toBeVisible();
  await expect(page.getByRole("button", { name: "수정하기" }).filter({ visible: true })).toHaveCount(0);

  const address = await makeBook(page, album, "우리 여름");
  await put(page, { photo: 2 });
  await put(page, { words: "하린의 사진" });
  await put(page, { words: "하린의 사진", date: true });
  await expect(page.getByTestId("book-canvas").getByText("하린의 사진")).toBeVisible();
  await saved(page);
  await page.goto(address.replace("/edit", "/order"));
  const check = page.getByRole("region", { name: "인쇄 확인" });
  await expect(check.getByText(/님의 허락이 필요한 기록/)).toBeVisible();
  await expect(page.getByLabel("받는 사람")).toHaveCount(0);
  await friend.goto(`${album}/friends`);
  await friend.getByRole("button", { name: "내 기록 모두 인쇄 허락하기" }).click();
  await expect(friend.getByRole("heading", { name: /인쇄 허락이 없는 내 기록/ })).toHaveCount(0);
  await page.reload();
  await fillOrder(page);

  await friend.goto(album);
  await friend.getByRole("link", { name: "2026년 8월 2일 (일) 기록 보기" }).click();
  await friend.getByRole("button", { name: "삭제" }).click();
  await friend.getByRole("button", { name: "지우기" }).click();
  await expect(friend).toHaveURL(album);
  // Also for an order that was being filled in, without asking for it.
  await expect(check.getByText("더 이상 쓸 수 없는 사진이나 글 3개")).toBeVisible();
  await page.goto(address);
  await expect(page.getByText("사진과 글이 빠졌어요.", { exact: false })).toBeVisible();
  await expect(page.getByTestId("book-canvas").getByText("하린의 사진")).toHaveCount(0);

  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "하린 내보내기" }).click();
  await page.getByRole("button", { name: "내보내기", exact: true }).filter({ visible: true }).last().click();
  await expect(visible(page, "앨범을 보는 사람 1")).toBeVisible();
  await friend.goto(album);
  await expect(friend.getByText("이 앨범을 볼 수 없어요.")).toBeVisible();
  await friend.goto(link);
  await expect(friend.getByText("이 링크로는 참여할 수 없어요.")).toBeVisible();
  await page.getByRole("button", { name: "링크 끄기" }).click();
  const closing = page.getByRole("dialog", { name: "초대 링크를 끌까요?" });
  await expect(closing).toContainText("이미 들어온 멤버는 그대로예요.");
  await closing.getByRole("button", { name: "링크 끄기" }).click();
  await expect(page.getByRole("button", { name: "초대 링크 만들기" })).toBeVisible();
  await friend.reload();
  await expect(friend.getByText("쓸 수 없는 초대 링크예요.")).toBeVisible();
  await friend.context().close();
});

test("a friend joins with just a name and can turn that into an account", async ({ page, browser }) => {
  test.slow();
  await signUp(page, "옥토");
  const album = await createAlbum(page, "가입 없는 앨범");
  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();
  const link = await page.getByLabel("초대 링크", { exact: true }).inputValue();

  const friend = await someoneElse(browser);
  await friend.goto(link);
  await friend.getByRole("button", { name: "참여 요청하기" }).click();
  await expect(friend.getByText("멤버들이 알아볼 이름을 적어 주세요.")).toBeVisible();
  await friend.getByLabel("이름").fill("하린");
  await friend.getByRole("button", { name: "참여 요청하기" }).click();
  await expect(friend.getByRole("heading", { name: "참여를 요청했어요." })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "하린 승인" }).click();
  await expect(visible(page, "앨범을 보는 사람 2")).toBeVisible();

  await write(friend, album, ["#c0392b"], "손님의 사진", "2026-08-02");
  await expect(friend.getByRole("article")).toContainText("손님의 사진");
  await friend.goto("/albums/new");
  await expect(friend.getByText("앨범을 만들려면 계정이 필요해요.", { exact: false })).toBeVisible();

  // An address that is taken changes nothing; a new one keeps the same person.
  const taken = await someoneElse(browser);
  const other = await signUp(taken, "다른 사람");
  await taken.context().close();
  await friend.goto("/library");
  await friend.getByRole("link", { name: "계정 만들기", exact: true }).click();
  await friend.getByLabel("이메일").fill(other);
  await friend.getByRole("button", { name: "확인 메일 받기" }).click();
  await expect(friend.getByText("이 이메일은 쓸 수 없어요.", { exact: false })).toBeVisible();
  const email = newEmail();
  await friend.getByLabel("이메일").fill(email);
  await friend.getByRole("button", { name: "확인 메일 받기" }).click();
  await expect(friend.getByText("메일함을 확인해 주세요.")).toBeVisible();
  await friend.goto((await mailLink(friend, email))!);
  await expect(friend.getByRole("heading", { name: "비밀번호를 정해 주세요." })).toBeVisible();
  await friend.getByLabel("비밀번호", { exact: true }).fill(PASSWORD);
  await friend.getByRole("button", { name: "계정 만들기" }).click();
  await expect(friend.getByText("계정을 만들었어요.")).toBeVisible();
  await expect(friend).toHaveURL(/\/library$/);
  await expect(friend.getByRole("link", { name: /가입 없는 앨범/ })).toBeVisible(); // nothing was lost on the way
  await openMenu(friend);
  await expect(friend.getByRole("menuitem", { name: "로그아웃" })).toBeVisible();
  await friend.context().close();

  const elsewhere = await someoneElse(browser);
  await elsewhere.goto("/login");
  await elsewhere.getByLabel("이메일").fill(email);
  await elsewhere.getByLabel("비밀번호").fill(PASSWORD);
  await elsewhere.getByRole("button", { name: "로그인" }).click();
  await elsewhere.getByRole("link", { name: /가입 없는 앨범/ }).click();
  await elsewhere.getByRole("link", { name: "2026년 8월 2일 (일) 기록 보기" }).click();
  await expect(elsewhere.getByRole("button", { name: "수정하기" }).filter({ visible: true })).toBeVisible();
  await elsewhere.context().close();
});
