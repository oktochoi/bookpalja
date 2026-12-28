import { readFileSync, rmSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { bookToPages } from "../lib/print/book";
import type { PageElement } from "../lib/print/page-schema";
import { measureShift, photographPaper, rasterizePdf } from "./compare";
import { DATA, addPhoto, addText, allDrawn, canvas, drag, items, open, openBoth, photo, save, saved, setting, tool } from "./lab";

test.beforeEach(() => rmSync(DATA, { recursive: true, force: true }));

test("photos and ink crossing the fold match the PDF pages", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 3 });
  const page = await context.newPage();
  await open(page);
  await addPhoto(page, await photo(2400, 1800));
  await setting(page, /^회전/).fill("6");
  await drag(page, [[222, 60], [200, 60], [150, 62]]); // centre the photo on the fold
  await addText(page, "우리가 함께 걸었던 그 여름밤, 바다 냄새와 웃음소리가 아직도 선명해. AVATAR To 1997 office");
  await tool(page, "펜");
  await drag(page, Array.from({ length: 60 }, (_, i): [number, number] => [90 + i * 2, 125 + 6 * Math.sin(i / 4)]));
  await save(page);

  await page.reload();
  await expect(items(page)).toHaveCount(3);
  await expect(page.getByRole("status")).toHaveText("저장됨");
  await allDrawn(page);
  await page.addStyleTag({ content: "[data-book-shade]{display:none}" }); // the drawn fold shadow is not printed
  const screen = await photographPaper(canvas(page));

  for (const [button, bleed] of [["디지털 PDF", 0], ["인쇄용 PDF", 3]] as const) {
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: button }).click();
    const pdf = readFileSync(await (await download).path());
    const pages = bookToPages(saved().document, 0);
    expect(pages.map((p) => p.elements.map((e) => e.type))).toEqual([[], ["image", "stroke"], ["image", "text", "stroke"], [], [], [], [], []]);
    for (const number of [2, 3]) {
      const paper = await rasterizePdf(pdf, number);
      for (const element of pages[number - 1].elements) {
        const { shiftMm, difference } = await measureShift(screen, paper, element, number, bleed);
        console.log(`bleed ${bleed} page ${number} ${element.type}: shift ${shiftMm.toFixed(2)}mm, difference ${difference.toFixed(1)}/255`);
        expect(shiftMm).toBeLessThanOrEqual(0.3);
        expect(difference).toBeLessThan(6);
      }
    }
  }
  await context.close();
});

test("the same edits give the same coordinates on a phone, tablet and PC", async ({ page }) => {
  const results: PageElement[] = [];
  for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]]) {
    rmSync(DATA, { recursive: true, force: true });
    await page.setViewportSize({ width, height });
    await openBoth(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await addText(page); // page 3: x 162, y 145, 120 x 10
    await drag(page, [[200, 150], [198, 120], [195, 100]]); // move by -5, -50
    await drag(page, [[286, 100], [279, 104], [266, 110]]); // the right side by -20: one line has no height to pull
    await save(page);
    results.push(saved().document.spreads[1].elements[0]);
  }
  for (const element of results) {
    const expected = { x: 157, y: 95, w: 100, h: 10 };
    for (const key of ["x", "y", "w", "h"] as const) {
      expect(Math.abs(element[key] - expected[key]), `${key}: ${element[key]}`).toBeLessThanOrEqual(0.3);
    }
  }
});

test("turns pages from cover to back cover and keeps content on its page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await expect(page.getByRole("main").getByText("2–3쪽")).toBeVisible();
  await addText(page);
  await page.getByRole("button", { name: "뒤로 넘기기" }).click();
  await expect(page.getByRole("main").getByText("4–5쪽")).toBeVisible();
  await expect(items(page)).toHaveCount(0);
  await page.getByRole("button", { name: "4쪽 추가" }).click();
  await page.getByRole("button", { name: "10–11쪽" }).click();
  await expect(page.getByRole("button", { name: "뒤로 넘기기" })).toBeDisabled();
  await page.getByRole("button", { name: "뒤표지–앞표지" }).click();
  await expect(page.getByRole("button", { name: "앞으로 넘기기" })).toBeDisabled();
  await tool(page, "펜");
  await drag(page, [[100, 60], [150, 70], [200, 60]]); // from the back cover onto the front
  await save(page);
  const book = saved().document;
  expect(book.pageCount).toBe(12);
  expect(book.spreads.map((s) => s.elements.map((e) => e.type))).toEqual([["stroke"], ["text"], [], [], [], []]);
  expect(bookToPages(book, 0).flatMap((p, i) => (p.elements.some((e) => e.type === "stroke") ? [i + 1] : []))).toEqual([1, 12]);
});

test("previews the bound book and the printed sheets", async ({ page }) => {
  for (const width of [390, 1440]) {
    rmSync(DATA, { recursive: true, force: true });
    await page.setViewportSize({ width, height: 844 });
    await openBoth(page);
    const box = (await canvas(page).boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(296 / 210, 1); // the whole A4
    await expect(page.locator('[data-guide="fold"]')).toHaveCount(1);
    await addPhoto(page, await photo(2400, 1800));
    if (width < 768) await page.getByRole("button", { name: "설정", exact: true }).click();
    await page.getByRole("button", { name: "양쪽 가득" }).filter({ visible: true }).click();

    await page.getByRole("button", { name: "미리보기", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "책 미리보기" });
    if (width < 768) await dialog.getByRole("button", { name: "펼쳐 보기" }).click();
    const shown = () => dialog.locator("[data-preview-page]").evaluateAll((all) => all.map((el) => [Number(el.getAttribute("data-preview-page")), el.querySelectorAll("image").length]));
    expect(await shown()).toEqual([[1, 0]]);
    await dialog.getByRole("button", { name: "다음 장" }).click();
    await expect(dialog.getByText("2–3쪽")).toBeVisible();
    await expect.poll(shown).toEqual([[2, 1], [3, 1]]);
    await page.keyboard.press("ArrowRight");
    await expect.poll(shown).toEqual([[4, 0], [5, 0]]);
    await page.keyboard.press("ArrowLeft");
    await expect.poll(shown).toEqual([[2, 1], [3, 1]]);

    await dialog.getByRole("button", { name: "인쇄된 종이" }).click();
    expect(await shown()).toEqual([[8, 0], [1, 0], [2, 1], [7, 0], [6, 0], [3, 1], [4, 0], [5, 0]]);
    expect(await dialog.evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(width);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  }
});

test("words are typed on the paper, changed again and thrown away", async ({ page }) => {
  for (const width of [1440, 390]) {
    rmSync(DATA, { recursive: true, force: true });
    await page.setViewportSize({ width, height: 900 });
    await openBoth(page);
    const typing = page.getByLabel("글 내용");
    await tool(page, "텍스트");
    await expect(typing).toBeFocused();
    await page.keyboard.type("Hello");
    await page.keyboard.press("Backspace"); // takes a letter, not the whole text
    await drag(page, [[200, 40], [200, 40]]); // press empty paper
    await expect(typing).toHaveCount(0);
    await expect(items(page)).toHaveText("Hell");

    await drag(page, [[170, 147], [170, 147]]); // first press selects
    await expect(typing).toHaveCount(0);
    await drag(page, [[170, 147], [170, 147]]); // second press types
    await expect(typing).toHaveValue("Hell");
    await typing.fill("한 줄\n두 줄\n세 줄\n네 줄");
    const bar = page.getByRole("group", { name: "선택한 것 고치기" });
    await bar.getByRole("button", { name: "글자 크게" }).click();
    await bar.getByRole("button", { name: "굵은 글자" }).click();
    await expect(typing).toBeFocused();
    await page.keyboard.press("Escape");
    await save(page);
    const [text] = saved().document.spreads[1].elements;
    if (text.type !== "text") throw new Error("expected a text");
    expect([text.text, text.sizePt, text.fontId]).toEqual(["한 줄\n두 줄\n세 줄\n네 줄", 13, "pretendard-bold"]);
    expect(text.h).toBeGreaterThan(29); // grew with the words
    await expect(page.getByText("글이 상자를 넘쳐요")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await bar.getByRole("button", { name: "지우기" }).click();
    await expect(items(page)).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(items(page)).toHaveCount(1);
    await drag(page, [[170, 147], [170, 147]]);
    await page.keyboard.press("Delete");
    await expect(items(page)).toHaveCount(0);

    await tool(page, "텍스트"); // nothing typed: no invisible box stays
    await page.keyboard.press("Escape");
    await expect(items(page)).toHaveCount(0);
  }
});

test("typed words sit where they are printed", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await tool(page, "텍스트");
  await page.getByLabel("글 내용").fill("띄어쓰기가 있는 긴 문장은 종이 위에서 고칠 때와 다 쓴 뒤에 줄이 같은 자리에서 바뀌어야 해요. 그래야 믿고 쓸 수 있으니까요. The same goes for English words.");
  await allDrawn(page);
  const typed = await page.getByLabel("글 내용").evaluate((field) => ({ box: field.getBoundingClientRect().toJSON(), text: field.scrollHeight }));
  await page.keyboard.press("Escape");
  const drawn = await items(page).locator("text").evaluateAll((lines) => lines.map((line) => line.getBoundingClientRect().toJSON()));
  const height = typed.box.height / drawn.length;
  expect(Math.round(typed.text / height)).toBe(drawn.length); // same number of lines
  expect(Math.abs(drawn[0].left - typed.box.left)).toBeLessThan(1.5);
});

test("a second text does not hide the first", async ({ page }) => {
  await open(page);
  await addText(page);
  await addText(page);
  await save(page);
  const [first, second] = saved().document.spreads[1].elements;
  expect(second.x).toBe(first.x);
  expect(second.y).toBeGreaterThanOrEqual(first.y + first.h);
});

test("a phone begins with one page and can show both", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await expect(page.getByRole("main").getByText("2쪽", { exact: true })).toBeVisible();
  const one = (await canvas(page).boundingBox())!;
  await page.getByRole("button", { name: "펼침", exact: true }).click();
  await expect(page.getByRole("main").getByText("2–3쪽")).toBeVisible();
  const both = (await canvas(page).boundingBox())!;
  expect(one.height).toBeGreaterThan(both.height * 1.5);
  await page.getByRole("button", { name: "한 쪽", exact: true }).click();
  // What is selected is handled below the book, never over it or beyond the screen.
  await addText(page);
  const bar = page.getByRole("group", { name: "선택한 것 고치기" });
  for (const open of [false, true]) {
    if (open) await bar.getByRole("button", { name: "설정" }).click();
    const [box, paper] = [(await bar.boundingBox())!, (await canvas(page).boundingBox())!];
    expect(box.y).toBeGreaterThanOrEqual(paper.y + paper.height);
    expect([box.x >= 0, box.x + box.width <= 390]).toEqual([true, true]);
  }
  await expect(page.getByRole("region", { name: "설정" })).toBeVisible();
  await tool(page, "펜");
  await expect(page.getByRole("region", { name: "설정" })).toHaveCount(0);

  await page.getByRole("button", { name: "미리보기" }).click();
  const dialog = page.getByRole("dialog", { name: "책 미리보기" });
  await expect(dialog.getByRole("button", { name: "한 쪽씩" })).toHaveAttribute("aria-pressed", "true");
  const sheet = dialog.locator("[data-preview-page='1']");
  const small = (await sheet.boundingBox())!.width;
  expect(small).toBeGreaterThan(300);
  await sheet.click();
  await expect.poll(async () => Math.round((await sheet.boundingBox())!.width / small)).toBe(2);
  await dialog.getByRole("button", { name: "작게 보기" }).click();
  await dialog.getByRole("button", { name: "다음 쪽" }).click();
  await expect(dialog.getByText("2쪽", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "펼쳐 보기" }).click();
  await expect(dialog.getByText("앞표지", { exact: true })).toBeVisible();
  await dialog.getByTestId("bound-book").evaluate((el) => {
    const at = (x: number) => [new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 })];
    el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: at(300), changedTouches: at(300) }));
    el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: at(200) }));
  });
  await expect(dialog.getByText("2–3쪽", { exact: true })).toBeVisible();
});

test("undo, redo and the eraser work a stroke at a time", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await tool(page, "펜");
  await drag(page, [[30, 40], [60, 45], [90, 40]]);
  await drag(page, [[30, 90], [60, 95], [90, 90]]);
  await expect(items(page)).toHaveCount(2);
  await page.getByRole("button", { name: "실행 취소" }).click();
  await expect(items(page)).toHaveCount(1);
  await page.getByRole("button", { name: "다시 실행" }).click();
  await expect(items(page)).toHaveCount(2);
  await tool(page, "지우개");
  await drag(page, [[60, 60], [60, 80], [60, 94], [60, 110]]);
  await expect(items(page)).toHaveCount(1);
  await addText(page); // lands on page 2, the side touched last
  await drag(page, [[50, 150], [50, 130], [50, 110], [50, 90]]);
  const moved = await items(page).last().getAttribute("transform");
  await page.getByRole("button", { name: "실행 취소" }).click(); // the whole drag, in one step
  expect(await items(page).last().getAttribute("transform")).not.toBe(moved);
  expect(await items(page).last().getAttribute("transform")).toContain("translate(14 145)");
});

test("keyboard still moves an element after resizing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await addText(page, "하나\n둘\n셋\n넷");
  await items(page).focus();
  await drag(page, [[287, 177], [295, 202], [305, 217]]); // corner now outside the page
  await drag(page, [[305, 217], [300, 220], [297, 217]]); // and can be brought back
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Shift+ArrowUp");
  await save(page);
  const { x, y, w, h } = saved().document.spreads[1].elements[0];
  expect([x, y]).toEqual([161, 140]);
  expect(Math.abs(w - 130)).toBeLessThanOrEqual(0.3);
  expect(Math.abs(h - 67.1)).toBeLessThanOrEqual(0.3); // four lines and 40
});

test("explains refused photos, and leaves print problems for later", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.getByLabel("사진", { exact: true }).setInputFiles({ name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a photo") });
  await expect(page.getByRole("alert").filter({ hasText: "JPEG, PNG, WebP" })).toBeVisible();
  await addPhoto(page, await photo(400, 300));
  await expect(items(page)).toHaveCount(1);
  await expect(page.getByText(/인쇄 확인|흐릴 수 있어요/)).toHaveCount(0);
});

test("does not overwrite a book saved in another window", async ({ page, context }) => {
  const other = await context.newPage();
  await open(page);
  await open(other);
  await addText(page);
  await save(page);
  await tool(other, "펜");
  await drag(other, [[170, 20], [190, 40], [210, 20]]);
  await other.getByRole("button", { name: "저장", exact: true }).click();
  await expect(other.getByRole("alert").filter({ hasText: "다른 창에서 먼저 저장" })).toBeVisible();
  expect(saved().document.spreads[1].elements.map((e) => e.type)).toEqual(["text"]);
});

test("records stylus pressure and ignores the resting palm", async ({ page }) => {
  await open(page);
  await tool(page, "펜");
  // Chrome cannot fake a real stylus here, so dispatch the events it would send.
  await canvas(page).evaluate((svg) => {
    svg.setPointerCapture = () => {};
    const box = svg.getBoundingClientRect();
    const send = (type: string, pointerType: string, pointerId: number, i: number, pressure: number) =>
      svg.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, pointerId, pressure, button: 0, clientX: box.x + 60 + i * 5, clientY: box.y + 80 }));
    send("pointerdown", "pen", 7, 0, 0.1);
    send("pointerdown", "touch", 8, 30, 0.5);
    for (let i = 1; i < 20; i++) send("pointermove", "pen", 7, i, i / 20);
    send("pointerup", "pen", 7, 20, 0);
    send("pointerdown", "touch", 9, 30, 0.5);
    send("pointerup", "touch", 9, 30, 0);
  });
  await save(page);
  const elements = saved().document.spreads[1].elements;
  expect(elements).toHaveLength(1);
  const stroke = elements[0];
  if (stroke.type !== "stroke") throw new Error("expected a stroke");
  expect(stroke.pressureSource).toBe("pen");
  expect(stroke.points[0][2]).toBeCloseTo(0.1, 2);
  expect(stroke.points.at(-1)![2]).toBeCloseTo(0.95, 2);
});

test("explains itself only when asked, and draws only the lines that are wanted", async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    if (width === 1440) {
      await expect(page.locator('[data-guide="fold"]')).toHaveCount(1);
      await page.getByRole("button", { name: "도움말" }).filter({ visible: true }).hover();
      await expect(page.getByTestId("tooltip")).toHaveText("도움말");
      await expect(page.getByTestId("tooltip")).toBeVisible();
    }

    await page.getByRole("button", { name: "도움말" }).filter({ visible: true }).click();
    const help = page.getByRole("dialog", { name: "편집 도움말" });
    await help.getByText("인쇄 가이드", { exact: true }).click();
    await expect(help.getByText("서로 다른 종이라")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.keyboard.press("Escape");
    await expect(help).toHaveCount(0);

    if (width < 768) await page.getByRole("button", { name: "설정", exact: true }).click();
    const before = width === 1440 ? ["fold"] : ["binding", "safe", "safe", "trim"]; // kept from the wide window
    const lines = () => page.locator("[data-guide]").evaluateAll((all) => all.map((el) => el.getAttribute("data-guide")).sort());
    await expect.poll(lines).toEqual(before);
    if (width === 1440) for (const name of ["접는 선", "안전 여백", "제본 영역", "재단선"]) await setting(page, name).click();
    // Not part of the book, so there is nothing to save and nothing for a PDF to print.
    await expect(page.getByRole("status")).toHaveText("새 책");
    await page.reload();
    await expect(canvas(page)).toBeVisible();
    await expect.poll(lines).toEqual(["binding", "safe", "safe", "trim"]);
  }
});
