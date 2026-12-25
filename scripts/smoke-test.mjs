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
await page.getByRole("button", { name: /新しいボード|ボードを作成/ }).first().click();
await page.waitForTimeout(800);
if (!page.url().includes("#/b/")) throw new Error("board did not open: " + page.url());
await page.screenshot({ path: shots + "/02-board-empty.png" });

const canvas = page.locator("svg.board-canvas");

// 3. Sticky note: select tool, click canvas, type text
await page.getByTitle("付箋 (S)").click();
await page.waitForTimeout(200);
await page.screenshot({ path: shots + "/03-sticky-options.png" });
await canvas.click({ position: { x: 420, y: 320 } });
await page.waitForTimeout(300);
await page.keyboard.type("アイデアを書く");
await canvas.click({ position: { x: 900, y: 600 } }); // blur commits
await page.waitForTimeout(300);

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
const stored = await page.evaluate(() => {
  const keys = Object.keys(localStorage);
  const boardKey = keys.find((k) => k.startsWith("whiteboard.board.v1."));
  return boardKey ? JSON.parse(localStorage.getItem(boardKey)) : null;
});
if (!stored) throw new Error("board not persisted to localStorage");
console.log("persisted items:", stored.items.map((i) => i.type).join(", "));
const types = stored.items.map((i) => i.type);
for (const t of ["sticky", "shape", "text", "pen", "connector"]) {
  if (!types.includes(t)) throw new Error(`missing persisted item type: ${t}`);
}
const conn = stored.items.find((i) => i.type === "connector");
console.log("connector attachments:", JSON.stringify({ from: conn.from.itemId ?? null, to: conn.to.itemId ?? null }));

// 12. Reload → items still there
await page.reload();
await page.waitForTimeout(800);
await page.screenshot({ path: shots + "/07-after-reload.png" });
const count = await page.locator("[data-item-id]").count();
console.log("items rendered after reload:", count);
if (count < 5) throw new Error("items lost after reload");

// 13. Rename board and go back to dashboard
await page.getByLabel("ボード名").fill("企画ブレスト");
await page.waitForTimeout(700);
await page.getByTitle("ボード一覧へ戻る").click();
await page.waitForTimeout(800);
await page.screenshot({ path: shots + "/08-dashboard-with-board.png" });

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
await mobile.getByRole("button", { name: /新しいボード|ボードを作成/ }).first().tap();
await mobile.waitForTimeout(800);
// Place a sticky via touch so the canvas has content.
await mobile.getByTitle("付箋 (S)").tap();
await mobile.locator("svg.board-canvas").tap({ position: { x: 195, y: 350 } });
await mobile.waitForTimeout(400);
await mobile.keyboard.type("モバイル");
await mobile.getByTitle("選択 (V)").tap();
await mobile.waitForTimeout(400);
await mobile.screenshot({ path: shots + "/09-mobile-board.png" });

// touch pan with one finger (select tool on empty canvas)
const mc = mobile.locator("svg.board-canvas");
await mc.dispatchEvent("pointerdown", { pointerId: 11, pointerType: "touch", clientX: 200, clientY: 400, button: 0, buttons: 1, isPrimary: true });
await mc.dispatchEvent("pointermove", { pointerId: 11, pointerType: "touch", clientX: 260, clientY: 480, buttons: 1 });
await mc.dispatchEvent("pointerup", { pointerId: 11, pointerType: "touch", clientX: 260, clientY: 480 });
await mobile.waitForTimeout(300);

// pinch zoom via two pointers
await mc.dispatchEvent("pointerdown", { pointerId: 21, pointerType: "touch", clientX: 150, clientY: 400, isPrimary: true, buttons: 1 });
await mc.dispatchEvent("pointerdown", { pointerId: 22, pointerType: "touch", clientX: 250, clientY: 400, buttons: 1 });
await mc.dispatchEvent("pointermove", { pointerId: 21, pointerType: "touch", clientX: 100, clientY: 400, buttons: 1 });
await mc.dispatchEvent("pointermove", { pointerId: 22, pointerType: "touch", clientX: 300, clientY: 400, buttons: 1 });
await mc.dispatchEvent("pointerup", { pointerId: 21, pointerType: "touch" });
await mc.dispatchEvent("pointerup", { pointerId: 22, pointerType: "touch" });
await mobile.waitForTimeout(300);
const zoomText = await mobile.locator(".zoom-value").innerText();
console.log("zoom after pinch:", zoomText);
await mobile.screenshot({ path: shots + "/10-mobile-after-pinch.png" });

await browser.close();

if (errors.length) {
  console.log("ERRORS:\n" + errors.join("\n"));
  process.exit(1);
}
console.log("SMOKE TEST PASSED");
