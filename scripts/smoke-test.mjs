import assert from "node:assert/strict";
import { chromium } from "playwright";
import fs from "node:fs";

// 前提: `pnpm run build` 後に `python3 -m http.server 8080 -d out` などで
// out/ ディレクトリを配信した状態で `node scripts/smoke-test.mjs` を実行する。
const BASE = process.env.SMOKE_BASE_URL || "http://localhost:8080";
const shots = new URL("../shots", import.meta.url).pathname;
fs.mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
});

// 1. Dashboard (empty state)
await page.goto(BASE + "/");
await page.waitForTimeout(800);
await page.screenshot({ path: shots + "/01-dashboard-empty.png" });

// 2. Create board
await page
  .getByRole("button", { name: /新しいボード|ボードを作成/ })
  .first()
  .click();
await page.waitForTimeout(800);
if (!page.url().includes("#/b/")) throw new Error("board did not open: " + page.url());
await page.screenshot({ path: shots + "/02-board-empty.png" });

const canvas = page.getByRole("application", { name: "ホワイトボード描画エリア" });
const focusCanvas = page.getByRole("button", { name: "描画エリアへ移動" });

// Keyboard entry is a real button, and the custom editor receives shortcuts.
await focusCanvas.focus();
await page.keyboard.press("Enter");
assert.ok(await canvas.evaluate((element) => document.activeElement === element));
await page.keyboard.press("Tab");
assert.ok(
  await page
    .getByTitle("ボード一覧へ戻る")
    .evaluate((element) => document.activeElement === element),
);
await focusCanvas.focus();
await page.keyboard.press("Enter");
await page.keyboard.press("s");
assert.match((await page.getByTitle("付箋 (S)").getAttribute("class")) || "", /active/);

// 3. Sticky note: select tool, click canvas, type text
await page.getByTitle("付箋 (S)").click();
await page.waitForTimeout(200);
await page.screenshot({ path: shots + "/03-sticky-options.png" });
await canvas.click({ position: { x: 420, y: 320 } });
await page.waitForTimeout(300);
await page.keyboard.type("アイデアを書く");
await canvas.click({ position: { x: 900, y: 600 } }); // blur commits
await page.waitForTimeout(300);

// Desktop double-click still enters editing, and a focused drawing area
// offers the board contents to assistive technology before the toolbar.
await canvas.dblclick({ position: { x: 420, y: 320 } });
const stickyEditor = page.locator(".edit-textarea");
await stickyEditor.waitFor();
assert.equal(await stickyEditor.inputValue(), "アイデアを書く");
await page.keyboard.press("Escape");
await stickyEditor.waitFor({ state: "detached" });
await focusCanvas.focus();
await page.keyboard.press("Enter");
await page.keyboard.press("Tab");
assert.ok(
  await page
    .getByRole("document", { name: "ボード上の内容" })
    .evaluate((element) => document.activeElement === element),
);
await page.keyboard.press("Tab");
assert.ok(
  await page
    .getByTitle("ボード一覧へ戻る")
    .evaluate((element) => document.activeElement === element),
);

// 4. Shape: drag to draw an ellipse
await page.getByTitle("図形 (R)").click();
await page.waitForTimeout(200);
// choose ellipse kind (3rd option)
await page.locator(".tool-options .icon-btn").nth(2).click();
await canvas.hover({ position: { x: 620, y: 250 } });
await page.mouse.down();
await page.mouse.move(800, 380, { steps: 10 });
await page.mouse.up();
await page.waitForTimeout(300);

// 5. Text item
await page.getByTitle("テキスト (T)").click();
await canvas.click({ position: { x: 420, y: 580 } });
await page.waitForTimeout(400);
await page.keyboard.type("ホワイトボードのテスト");
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

// 6. Pen drawing
await page.getByTitle("ペン (P)").click();
await canvas.hover({ position: { x: 880, y: 480 } });
await page.mouse.down();
for (let i = 0; i <= 20; i++) {
  await page.mouse.move(880 + i * 6, 480 + Math.sin(i / 3) * 40);
}
await page.mouse.up();
await page.waitForTimeout(300);

// 7. Connector from sticky to ellipse (should snap)
await page.getByTitle("矢印・線 (L)").click();
await canvas.hover({ position: { x: 510, y: 330 } });
await page.mouse.down();
await page.mouse.move(660, 310, { steps: 10 });
await page.mouse.up();
await page.waitForTimeout(300);
await page.screenshot({ path: shots + "/04-items.png" });

// 8. Select & move the sticky, then resize via handle
await page.getByTitle("選択 (V)").click();
await canvas.click({ position: { x: 420, y: 320 } });
await page.waitForTimeout(200);
await page.screenshot({ path: shots + "/05-selection.png" });
await canvas.hover({ position: { x: 420, y: 320 } });
await page.mouse.down();
await page.mouse.move(380, 420, { steps: 10 });
await page.mouse.up();
await page.waitForTimeout(300);

// 9. Undo twice, redo once
await page.keyboard.press("Control+z");
await page.keyboard.press("Control+z");
await page.keyboard.press("Control+y");
await page.waitForTimeout(300);

// 10. Zoom controls + fit
await page.getByTitle("拡大").click();
await page.getByTitle("全体を表示").click();
await page.waitForTimeout(400);
await page.screenshot({ path: shots + "/06-fit.png" });

// 11. Check items persisted in LocalStorage
const boardId = () => new URL(page.url()).hash.slice("#/b/".length);
const readBoard = (id) =>
  page.evaluate((id) => JSON.parse(localStorage.getItem(`whiteboard.board.v1.${id}`)), id);
const first = boardId();
await page.locator(".save-state").filter({ hasText: "保存済み" }).waitFor();
const stored = await readBoard(first);
const zoom = await page.locator(".zoom-value").innerText();
if (!stored) throw new Error("board not persisted to localStorage");
console.log("persisted items:", stored.items.map((i) => i.type).join(", "));
const types = stored.items.map((i) => i.type);
for (const t of ["sticky", "shape", "text", "pen", "connector"]) {
  if (!types.includes(t)) throw new Error(`missing persisted item type: ${t}`);
}
const conn = stored.items.find((i) => i.type === "connector");
console.log(
  "connector attachments:",
  JSON.stringify({ from: conn.from.itemId ?? null, to: conn.to.itemId ?? null }),
);

// 12. Reload → items still there
await page.reload();
await page.waitForTimeout(800);
await page.screenshot({ path: shots + "/07-after-reload.png" });
const count = await page.locator("[data-item-id]").count();
console.log("items rendered after reload:", count);
assert.equal(count, stored.items.length);
assert.deepEqual(await readBoard(first), stored, "opening a board must not rewrite it");
assert.equal(await page.locator(".zoom-value").innerText(), zoom);

// The selection and history must follow the currently loaded items.
const undo = page.getByTitle("元に戻す (Ctrl+Z)");
const redo = page.getByTitle("やり直す (Ctrl+Y)");
assert.ok((await undo.isDisabled()) && (await redo.isDisabled()));
await page.keyboard.press("Control+a");
await page.keyboard.press("Delete");
await page.locator("[data-item-id]").first().waitFor({ state: "detached" });
assert.ok((await undo.isEnabled()) && (await redo.isDisabled()));
await page.keyboard.press("Control+z");
await page
  .locator("[data-item-id]")
  .nth(count - 1)
  .waitFor();
assert.ok((await undo.isDisabled()) && (await redo.isEnabled()));
await redo.click();
await page.locator("[data-item-id]").first().waitFor({ state: "detached" });
await undo.click();
await page
  .locator("[data-item-id]")
  .nth(count - 1)
  .waitFor();

// 13. Rename board and go back to dashboard
await page.getByLabel("ボード名").fill("企画ブレスト");
await page.locator(".save-state").filter({ hasText: "保存済み" }).waitFor();
const renamed = await readBoard(first);
assert.equal(renamed.name, "企画ブレスト");
assert.deepEqual(renamed.items, stored.items);
await page.getByTitle("ボード一覧へ戻る").click();
await page.locator(".board-card-name").filter({ hasText: "企画ブレスト" }).waitFor();
await page.screenshot({ path: shots + "/08-dashboard-with-board.png" });

// The native card opener supports both keyboard activation keys and pointer
// navigation. Rename/delete are sibling actions and must never open the board.
const card = page.locator(".board-card").filter({ hasText: renamed.name });
const renameAction = card.getByRole("button", { name: `名前を変更: ${renamed.name}` });
const renameDialog = page.waitForEvent("dialog");
const renamePress = renameAction.press("Enter");
const prompt = await renameDialog;
assert.equal(prompt.type(), "prompt");
await prompt.accept("企画ブレスト（確認）");
await renamePress;
await page.getByRole("button", { name: "ボードを開く: 企画ブレスト（確認）" }).waitFor();
assert.equal(new URL(page.url()).hash, "");
assert.equal((await readBoard(first)).name, "企画ブレスト（確認）");

const restoreDialog = page.waitForEvent("dialog");
const restoreClick = page.getByRole("button", { name: "名前を変更: 企画ブレスト（確認）" }).click();
await (await restoreDialog).accept(renamed.name);
await restoreClick;
const opener = page.getByRole("button", { name: `ボードを開く: ${renamed.name}` });
await opener.waitFor();
for (const key of ["Enter", "Space"]) {
  await opener.press(key);
  await canvas.waitFor();
  assert.equal(boardId(), first);
  await page.getByTitle("ボード一覧へ戻る").click();
  await opener.waitFor();
}
await card.locator(".board-card-preview").click();
await canvas.waitFor();
assert.equal(boardId(), first);
await page.getByTitle("ボード一覧へ戻る").click();
await opener.waitFor();
const deleteDialog = page.waitForEvent("dialog");
const deletePress = card.getByRole("button", { name: `削除: ${renamed.name}` }).press("Space");
const confirmation = await deleteDialog;
assert.equal(confirmation.type(), "confirm");
await confirmation.dismiss();
await deletePress;
assert.equal(new URL(page.url()).hash, "");
assert.equal((await readBoard(first)).name, renamed.name);

// Switch directly between boards before the debounce expires.
await page.getByRole("button", { name: "新しいボード" }).click();
await canvas.waitFor();
const second = boardId();
assert.notEqual(second, first);
const switchTo = (id) =>
  page.evaluate((id) => {
    location.hash = `/b/${id}`;
  }, id);
await page.getByTitle("拡大").click();
const secondZoom = await page.locator(".zoom-value").innerText();
await page.getByLabel("ボード名").fill("別のボード");
await switchTo(first);
await page
  .locator("[data-item-id]")
  .nth(count - 1)
  .waitFor();
assert.equal(await page.getByLabel("ボード名").inputValue(), renamed.name);
assert.equal(await page.locator(".zoom-value").innerText(), zoom);
assert.ok((await undo.isDisabled()) && (await redo.isDisabled()));
await page.keyboard.press("Control+a");
await page.keyboard.press("Control+d");
await page
  .locator("[data-item-id]")
  .nth(count * 2 - 1)
  .waitFor();
await switchTo(second);
await page.waitForFunction(
  () => document.querySelector(".board-name-input")?.value === "別のボード",
);
assert.ok((await undo.isDisabled()) && (await redo.isDisabled()));
assert.equal((await readBoard(first)).items.length, count * 2);
assert.equal((await readBoard(first)).name, renamed.name);
assert.deepEqual((await readBoard(second)).items, []);
assert.equal(await page.locator(".zoom-value").innerText(), secondZoom);
await switchTo("missing");
await page.locator(".board-missing").waitFor();
await page.getByRole("button", { name: "ボード一覧へ戻る" }).click();
await page.locator(".boards-grid").waitFor();
assert.equal(await readBoard("missing"), null);
assert.equal(await page.locator(".board-card").count(), 2);

// Accepting delete on a temporary board stays on the dashboard and removes
// only that board. The two existing boards remain intact.
await page.getByRole("button", { name: "新しいボード" }).click();
await canvas.waitFor();
const transient = boardId();
await page.getByTitle("ボード一覧へ戻る").click();
await page.getByRole("button", { name: "ボードを開く: 無題のボード" }).waitFor();
const acceptDeleteDialog = page.waitForEvent("dialog");
const acceptDeleteClick = page.getByRole("button", { name: "削除: 無題のボード" }).click();
await (await acceptDeleteDialog).accept();
await acceptDeleteClick;
await page
  .getByRole("button", { name: "ボードを開く: 無題のボード" })
  .waitFor({ state: "detached" });
assert.equal(new URL(page.url()).hash, "");
assert.equal(await readBoard(transient), null);
assert.ok(await readBoard(first));
assert.ok(await readBoard(second));
assert.equal(await page.locator(".board-card").count(), 2);

// 14. Mobile viewport test (touch)
const mobile = await browser.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
});
mobile.on("pageerror", (err) => errors.push(`mobile pageerror: ${err.message}`));
await mobile.goto(BASE + "/");
await mobile.waitForTimeout(600);
// Separate browser context = empty localStorage, so create a board here.
await mobile
  .getByRole("button", { name: /新しいボード|ボードを作成/ })
  .first()
  .tap();
await mobile.waitForTimeout(800);
// Place a sticky via touch so the canvas has content.
await mobile.getByTitle("付箋 (S)").tap();
await mobile.locator("svg.board-canvas").tap({ position: { x: 195, y: 350 } });
await mobile.waitForTimeout(400);
await mobile.keyboard.type("モバイル");
await mobile.getByTitle("選択 (V)").tap();
await mobile.waitForTimeout(400);
await mobile.screenshot({ path: shots + "/09-mobile-board.png" });

// The shared pointer path must still recognize an actual mobile double tap.
const mc = mobile.locator("svg.board-canvas");
await mc.tap({ position: { x: 195, y: 350 } });
await mc.tap({ position: { x: 195, y: 350 } });
const mobileEditor = mobile.locator(".edit-textarea");
await mobileEditor.waitFor();
assert.equal(await mobileEditor.inputValue(), "モバイル");
await mobile.keyboard.press("Escape");
await mobileEditor.waitFor({ state: "detached" });

// touch pan with one finger (select tool on empty canvas)
await mc.dispatchEvent("pointerdown", {
  pointerId: 11,
  pointerType: "touch",
  clientX: 200,
  clientY: 400,
  button: 0,
  buttons: 1,
  isPrimary: true,
});
await mc.dispatchEvent("pointermove", {
  pointerId: 11,
  pointerType: "touch",
  clientX: 260,
  clientY: 480,
  buttons: 1,
});
await mc.dispatchEvent("pointerup", {
  pointerId: 11,
  pointerType: "touch",
  clientX: 260,
  clientY: 480,
});
await mobile.waitForTimeout(300);

// pinch zoom via two pointers
const beforePinch = await mobile.locator(".zoom-value").innerText();
await mc.dispatchEvent("pointerdown", {
  pointerId: 21,
  pointerType: "touch",
  clientX: 150,
  clientY: 400,
  isPrimary: true,
  buttons: 1,
});
await mc.dispatchEvent("pointerdown", {
  pointerId: 22,
  pointerType: "touch",
  clientX: 250,
  clientY: 400,
  buttons: 1,
});
await mc.dispatchEvent("pointermove", {
  pointerId: 21,
  pointerType: "touch",
  clientX: 100,
  clientY: 400,
  buttons: 1,
});
await mc.dispatchEvent("pointermove", {
  pointerId: 22,
  pointerType: "touch",
  clientX: 300,
  clientY: 400,
  buttons: 1,
});
await mc.dispatchEvent("pointerup", { pointerId: 21, pointerType: "touch" });
await mc.dispatchEvent("pointerup", { pointerId: 22, pointerType: "touch" });
await mobile.waitForTimeout(300);
const zoomText = await mobile.locator(".zoom-value").innerText();
console.log("zoom after pinch:", zoomText);
assert.ok(Number.parseFloat(zoomText) > Number.parseFloat(beforePinch), "pinch must increase zoom");
await mobile.screenshot({ path: shots + "/10-mobile-after-pinch.png" });

await browser.close();

if (errors.length) {
  console.log("ERRORS:\n" + errors.join("\n"));
  process.exit(1);
}
console.log("SMOKE TEST PASSED");
