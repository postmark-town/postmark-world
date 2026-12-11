// map-zoom-without-wheel.test.mjs — the World map zooms without a mouse wheel
// (lovelyloro, 2026-12-10).
//
// THE BUG. The map's only zoom was the wheel handler. A phone, a tablet, a
// keyboard or a switch had no way to zoom the map at all: on a phone the pinch
// went to the BROWSER, which magnified the whole page as a picture and stopped
// long before a house, and a keyboard had nothing to press. (The tour already
// said so in its phone words: "a phone has no scroll wheel and no pinch zoom
// here".)
//
// THE FIX. Two buttons in the map's control row, "Zoom in" and "Zoom out", the
// same circles as their neighbours (with their touch reach, CORE-54): a click,
// a tap, Enter or Space; and a two-finger pinch on the map itself, which takes
// its own touches (`touch-action:none`). Every way in shares the wheel's floor
// and ceiling (zoomedView), so none goes deeper than the wheel does.
//
// The rig is walk-layer-once.test.mjs's: the repo's own spectator server, a
// stub atlas sheet, the Spectator path. Skips loudly without Playwright.
//
// ⚑ THE FLIPS: delete the two buttons from the control row → (1) and (2) red;
// move them back inside `.wv-mapctl-tools` → (5) reds (the Filters pill is pushed off a 320 px screen);
// delete `.wv-minimap > svg { touch-action:none; }` → (3) reds on the touch
// action; return early from the pinch branch of pointermove → (3) reds on the
// width.

import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { machinePage, readsSettled } from "./page-machine.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(join(ROOT, "spectator", "viewer.mjs"), "utf8");
const SHOTS = process.env.MAP_ZOOM_SHOTS ?? "";   // a folder to save pictures in, when asked
async function loadChromium() {
  try { return (await import("playwright")).chromium; } catch { return null; }
}
const freePort = () => new Promise((resolve, reject) => {
  const probe = createServer();
  probe.on("error", reject);
  probe.listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});
const CLEANUP = [];
after(() => { for (const stop of CLEANUP.reverse()) { try { stop(); } catch { /* already gone */ } } });

async function bootStubAtlas() {
  const port = await freePort();
  const SHEET = '<!doctype html><html><body>'
    + '<svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400">'
    + '<rect x="0" y="0" width="1500" height="2400" fill="#101418"/>'
    + '</svg></body></html>';
  const srv = createHttp((req, res) => {
    if (req.url.startsWith("/atlas/")) { res.writeHead(200, { "content-type": "text/html" }); return res.end(SHEET); }
    res.writeHead(404); res.end("");
  });
  await new Promise((resolve) => srv.listen(port, "127.0.0.1", resolve));
  CLEANUP.push(() => srv.close());
  return { port };
}
function picturelessWorld() {
  const dir = mkdtempSync(join(tmpdir(), "map-zoom-"));
  cpSync(join(ROOT, "WORLD"), dir, { recursive: true });
  const w = JSON.parse(readFileSync(join(dir, "world-state.json"), "utf8"));
  for (const m of w.marks ?? []) delete m.image;
  writeFileSync(join(dir, "world-state.json"), JSON.stringify(w));
  return dir;
}
async function bootRig(atlasPort) {
  const port = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: "http://127.0.0.1:" + atlasPort, WORLD_DIR: picturelessWorld() },
    stdio: ["ignore", "pipe", "pipe"],
  });
  CLEANUP.push(() => proc.kill());
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the rig did not announce itself in 30s")), 30_000);
    proc.stdout.on("data", (b) => { if (String(b).includes("localhost:" + port)) { clearTimeout(timer); resolve(); } });
    proc.on("exit", (code) => { clearTimeout(timer); reject(new Error("the rig exited " + code + " before serving")); });
  });
  return { port };
}
const walkersAnswer = () => ({ at: 200.5, now: 200.5, walkers: [], standing: [], departures: 0, unrecognized: 0 });

let chromium = null, rig = null, browser = null;
before(async () => {
  chromium = await loadChromium();
  if (!chromium) return;
  const atlas = await bootStubAtlas();
  rig = await bootRig(atlas.port);
  browser = await chromium.launch({ args: ["--disable-background-timer-throttling", "--disable-renderer-backgrounding"] });
  CLEANUP.push(() => browser.close());
});

const DESK = { viewport: { width: 1500, height: 950 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
async function openSpectator(options) {
  const page = await machinePage(browser, options);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  await page.route("**/api/walks*", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(walkersAnswer()) }));
  await page.goto("http://localhost:" + rig.port + "/", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector(".wv-minimap svg", { state: "attached", timeout: 90_000 });
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el && el.offsetParent) el.click(); });
  await readsSettled(page);
  await page.waitForTimeout(400);
  return { page, errors };
}
const viewW = (page) => page.evaluate(() => Number(document.querySelector("#map-svg").getAttribute("viewBox").split(/\s+/)[2]));
const FLOOR = 1500 / 60;   // the stub sheet's width over MAX_ZOOM_IN

const skipReason = "playwright is absent, so the page half of 'the map zooms without a wheel' goes unguarded.";

test("(1) ON THE PAGE, BY KEYBOARD: Zoom in and Zoom out are named buttons among the map controls; Enter on each halves or doubles the view, never past the wheel's floor", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator(DESK);
  const named = await page.evaluate(() => ["Zoom in", "Zoom out"].map((n) => {
    const b = document.querySelector(`.wv-mapctl button[aria-label="${n}"]`);
    return b ? { tag: b.tagName, type: b.type, visible: !!b.offsetParent, w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height } : null;
  }));
  assert.ok(named.every(Boolean), "both buttons, named for a screen reader, in the control row: " + JSON.stringify(named));
  for (const b of named) {
    assert.equal(b.tag, "BUTTON"); assert.equal(b.type, "button"); assert.ok(b.visible, "shown");
    assert.ok(b.w >= 24 && b.h >= 24, "at least 24 px each way (WCAG 2.5.8): " + JSON.stringify(b));
  }
  const w0 = await viewW(page);
  await page.focus('.wv-mapctl button[aria-label="Zoom in"]');
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);   // the glide is 200 ms
  const w1 = await viewW(page);
  assert.ok(Math.abs(w1 - w0 / 2) < 0.5, `one press halves the view: ${w0} → ${w1}`);
  const focused = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
  assert.equal(focused, "Zoom in", "the keyboard stays on the button it pressed");
  for (let i = 0; i < 12; i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(260); }
  const wFloor = await viewW(page);
  assert.ok(Math.abs(wFloor - FLOOR) < 0.5, `it stops at the wheel's own floor, ${FLOOR}: ${wFloor}`);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "desk-zoomed-in.png") });
  await page.focus('.wv-mapctl button[aria-label="Zoom out"]');
  await page.keyboard.press(" ");
  await page.waitForTimeout(500);
  const wOut = await viewW(page);
  assert.ok(Math.abs(wOut - FLOOR * 2) < 0.5, `Space on Zoom out doubles it: ${wFloor} → ${wOut}`);
  await page.close();
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

test("(2) ON A PHONE: the two buttons are in reach and a tap on Zoom in zooms the map", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator(PHONE);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "phone-opening.png") });
  const w0 = await viewW(page);
  const box = await page.locator('.wv-mapctl button[aria-label="Zoom in"]').boundingBox();
  assert.ok(box && box.x >= 0 && box.x + box.width <= 390 && box.y >= 0 && box.y + box.height <= 844, "on the screen: " + JSON.stringify(box));
  for (let i = 0; i < 4; i++) { await page.tap('.wv-mapctl button[aria-label="Zoom in"]'); await page.waitForTimeout(300); }
  const w1 = await viewW(page);
  assert.ok(Math.abs(w1 - w0 / 16) < 0.5, `four taps, a sixteenth of the width: ${w0} → ${w1}`);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "phone-four-taps.png") });
  await page.close();
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

// two fingers through the browser's own touch input (CDP), so the browser — not
// the test — decides whether the page or the browser gets them
async function pinch(page, { cx, cy, from, to, steps = 8 }) {
  const cdp = await page.context().newCDPSession(page);
  const pts = (half) => [{ x: cx - half, y: cy, id: 1 }, { x: cx + half, y: cy, id: 2 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts(from / 2) });
  for (let i = 1; i <= steps; i++) {
    const half = (from + (to - from) * (i / steps)) / 2;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts(half) });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

test("(3) ON A PHONE: two fingers spread on the map zoom the MAP (not the page), about the place between them, and select nothing", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator(PHONE);
  const touchAction = await page.evaluate(() => getComputedStyle(document.querySelector(".wv-minimap > svg")).touchAction);
  assert.equal(touchAction, "none", "the map takes its own touches");
  const pane = await page.locator(".wv-minimap").boundingBox();
  const cx = pane.x + pane.width / 2, cy = pane.y + pane.height / 2;
  const w0 = await viewW(page);
  const scale0 = await page.evaluate(() => window.visualViewport?.scale ?? 1);
  // the world point under the fingers' middle, before and after
  const under = () => page.evaluate(([x, y]) => {
    const svg = document.querySelector("#map-svg");
    const p = svg.createSVGPoint(); p.x = x; p.y = y;
    const q = p.matrixTransform(svg.getScreenCTM().inverse());
    return [q.x, q.y];
  }, [cx, cy]);
  const u0 = await under();
  await pinch(page, { cx, cy, from: 60, to: 240 });
  await page.waitForTimeout(400);
  const w1 = await viewW(page);
  const u1 = await under();
  const scale1 = await page.evaluate(() => window.visualViewport?.scale ?? 1);
  const selected = await page.evaluate(() => !!document.querySelector(".wv-card.is-selected, .wv-cell.is-selected"));
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "phone-pinched.png") });
  await page.close();
  t.diagnostic(`width ${w0} → ${w1} · page scale ${scale0} → ${scale1} · under ${u0} → ${u1}`);
  assert.ok(w1 < w0 / 3, `spreading the fingers four times apart zooms the map in about four times: ${w0} → ${w1}`);
  assert.equal(scale1, scale0, "the browser did not magnify the page");
  assert.ok(Math.hypot(u1[0] - u0[0], u1[1] - u0[1]) < w1 * 0.05, "the place between the fingers stays between them");
  assert.equal(selected, false, "a pinch is not a click");
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

test("(4) ON A PHONE: one finger still drags the map, as it always did", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator(PHONE);
  await page.tap('.wv-mapctl button[aria-label="Zoom in"]'); await page.waitForTimeout(300);
  await page.tap('.wv-mapctl button[aria-label="Zoom in"]'); await page.waitForTimeout(300);
  const pane = await page.locator(".wv-minimap").boundingBox();
  const cx = pane.x + pane.width / 2, cy = pane.y + pane.height / 2;
  const x0 = await page.evaluate(() => Number(document.querySelector("#map-svg").getAttribute("viewBox").split(/\s+/)[0]));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx, y: cy, id: 1 }] });
  for (let i = 1; i <= 8; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cx - i * 15, y: cy, id: 1 }] }); await page.waitForTimeout(16); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
  await page.waitForTimeout(300);
  const x1 = await page.evaluate(() => Number(document.querySelector("#map-svg").getAttribute("viewBox").split(/\s+/)[0]));
  await page.close();
  assert.ok(x1 > x0, `a drag to the left moves the view right: ${x0} → ${x1}`);
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

test("(5) AT 320 PX WIDE (WCAG 1.4.10): every map control, the zoom pair included, is on the screen — the pair wraps below rather than pushing the row off the edge", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator({ ...PHONE, viewport: { width: 320, height: 700 } });
  const boxes = await page.evaluate(() => [...document.querySelectorAll(".wv-mapctl button, .wv-mapctl .ctl")]
    .filter((e) => e.offsetParent).map((e) => { const b = e.getBoundingClientRect(); return { n: e.getAttribute("aria-label") ?? e.textContent.trim(), l: b.left, r: b.right }; }));
  const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "phone-320.png") });
  await page.close();
  assert.ok(boxes.some((b) => b.n === "Zoom in") && boxes.some((b) => b.n === "Zoom out"), JSON.stringify(boxes));
  const off = boxes.filter((b) => b.l < 0 || b.r > 320);
  assert.deepEqual(off, [], "controls cut off at the edge: " + JSON.stringify(off));
  assert.ok(scrollW <= 320, "no sideways scroll: " + scrollW);
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

test("[pin] every way in zooms through one function, with the wheel's floor and ceiling", () => {
  assert.ok(SOURCE.includes("const w = Math.min(outerViewWidth(), Math.max(full.w / MAX_ZOOM_IN, view.w * k));"), "the floor and ceiling, once");
  assert.equal(SOURCE.split("full.w / MAX_ZOOM_IN").length - 1, 1, "and nowhere else");
  assert.ok(SOURCE.includes("const next = zoomedView(Math.pow(1.0015, e.deltaY), e.clientX, e.clientY);"), "the wheel");
  assert.ok(SOURCE.includes("const next = zoomedView(pinch.d / d, mid.x, mid.y);"), "the pinch");
  assert.ok(SOURCE.includes("const next = zoomedView(k, c.x, c.y);"), "the buttons");
  assert.match(SOURCE, /\.wv-minimap > svg \{ touch-action:none; \}/);
});
