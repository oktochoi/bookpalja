import { expect, test } from "@playwright/test";
import { createAlbum, signUp } from "./accounts";
import { makeBook, saved } from "./book-steps";

test("what happened is said over the page, which keeps its place", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 앨범");
  const toast = page.getByTestId("toast");
  await page.goto(`${album}/friends`);
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();
  await page.getByRole("button", { name: "링크 복사" }).click();
  await expect(toast).toHaveText("링크를 복사했어요. 친구에게 보내 주세요.");
  await expect(toast).toHaveCount(0, { timeout: 8000 });

  await makeBook(page, album, "우리의 겨울");
  await saved(page);
  const paper = page.getByTestId("book-canvas");
  const before = await paper.boundingBox();
  await page.getByRole("button", { name: "빼기", exact: true }).click();
  await expect(toast).toHaveText("이 면을 뺐어요. 실행 취소로 되돌릴 수 있어요.");
  expect(await paper.boundingBox()).toEqual(before);
});

test("on phones the pages and settings come from below and can be pulled away", async ({ page }) => {
  await signUp(page, "옥토");
  const album = await createAlbum(page, "겨울 앨범");
  await makeBook(page, album, "우리의 겨울");
  await page.setViewportSize({ width: 390, height: 844 });
  const sheet = page.getByRole("region", { name: "쪽 목록" });
  const open = page.getByRole("button", { name: "쪽", exact: true });
  const pull = async (by: number) => {
    const head = (await sheet.getByRole("heading", { name: "쪽 목록" }).boundingBox())!;
    await page.mouse.move(head.x + 100, head.y + 5);
    await page.mouse.down();
    await page.mouse.move(head.x + 100, head.y + 5 + by, { steps: 4 });
    await page.mouse.up();
  };
  await open.click();
  await pull(30);
  await expect(sheet).toBeVisible();
  await pull(120);
  await expect(sheet).toHaveCount(0);
  await open.click();
  await sheet.getByRole("button", { name: "닫기" }).click();
  await expect(sheet).toHaveCount(0);

  await page.getByRole("toolbar").getByRole("button", { name: "사진" }).click();
  const picker = page.getByRole("dialog", { name: "앨범에서 가져오기" });
  await expect.poll(async () => { const box = (await picker.boundingBox())!; return [box.x, box.width, Math.round(box.y + box.height)]; }).toEqual([0, 390, 844]);
});
