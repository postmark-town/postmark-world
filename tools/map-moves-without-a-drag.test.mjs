// map-moves-without-a-drag.test.mjs — the World map moves without a drag (lovelyloro, 2026-12-16).
//
// THE BUG. The map moved only by dragging (pointerdown, pointermove, pointerup on the painting), and nothing else moved it: no key,
// no button, no single tap. Anyone who cannot drag (a keyboard, a switch, voice control, a hand that cannot hold a press while it
// moves) could see only the ground the page opened on, and, once the zoom pair had brought them in close, only that corner of it.
// WCAG 2.5.7 Dragging Movements (a single-pointer way that is not a drag) and 2.1.1 Keyboard.
//
// THE FIX. Four buttons beside the zoom pair, "Move left / up / down / right" in a group named "Move the map", each one glide of
// MAP_MOVE_STEP of what is on screen; and the arrow keys do the same while the keyboard is ON the map (the painting takes focus,
// by Tab or by a click, and says which keys move it). Every way in goes through mapCtx.panBy and the ground's own fence, so none
// goes anywhere a drag cannot; at the edge a direction says it can go no further (aria-disabled), as the zoom pair does.
//
// The rig is map-zoom-without-wheel.test.mjs's: the repo's own spectator server, a stub atlas sheet, the Spectator path.
// Skips loudly without Playwright.
//
// ⚑ THE FLIPS (each run, each red; receipts in the PR):
//   • delete the four buttons from the control row → (1), (4), (5), (6) and (7) red
//   • drop the arrow-key line from onViewerKeydown → (2) reds
//   • drop the svg's tabindex → (2) reds (the map takes no keyboard, by Tab or by click)
//   • return dir for ANY focused element in mapArrowWanted (drop the map/zoom/move test) → (3) and (8) red
//   • drop the `aim` landing in panBy → (7) reds on the quick pair
//   • drop the `markMoveEnds()` line from frameWork → (4) reds on aria-disabled
//   • drop `.wv-mapctl { pointer-events:none; }` → (9) reds: the wrapped row's gaps are a dead strip over the map (and
//     viewer-display-filter's SHIPPED CONSUMERS reds too: its hover lands in that strip at 1280 with the Telling open)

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
import * as viewer from "../spectator/viewer.mjs";

// read through the module, so this file still loads on a viewer without them and each test reds for its own reason (the fail-first run)
const MAP_MOVE_STEP = viewer.MAP_MOVE_STEP ?? 0.3;
const MAP_MOVE_STEPS = viewer.MAP_MOVE_STEPS ?? {};
const mapArrowWanted = viewer.mapArrowWanted ?? (() => { throw new Error("the viewer exports no mapArrowWanted"); });

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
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
  // the sheet names itself as the town's does (role="img" and a name), so (2) can see that the page keeps the sheet's own words (its role
  // is "group" once mounted: the map holds the regions' buttons, tools/region-doors-by-keyboard.test.mjs)
  const SHEET = '<!doctype html><html><body><svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400" role="img" aria-label="The ground of the rig">'
    + '<rect x="0" y="0" width="1500" height="2400" fill="#101418"/></svg></body></html>';
  const srv = createHttp((req, res) => {
    if (req.url.startsWith("/atlas/")) { res.writeHead(200, { "content-type": "text/html" }); return res.end(SHEET); }
    res.writeHead(404); res.end("");
  });
  await new Promise((resolve) => srv.listen(port, "127.0.0.1", resolve));
  CLEANUP.push(() => srv.close());
  return { port };
}
function picturelessWorld() {
  const dir = mkdtempSync(join(tmpdir(), "map-move-"));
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
/** the camera, as the viewBox says it */
const cam = (page) => page.evaluate(() => {
  const [x, y, w, h] = document.querySelector("#map-svg").getAttribute("viewBox").split(/\s+/).map(Number);
  return { x, y, w, h };
});
const near = (a, b, tol = 0.5) => Math.abs(a - b) < tol;
const MOVE = (n) => `.wv-mapctl button[aria-label="${n}"]`;
/** in close enough that every direction has somewhere to go: three Zoom in presses, about the middle */
async function zoomIn(page, presses = 3) {
  await page.focus('.wv-mapctl button[aria-label="Zoom in"]');
  for (let i = 0; i < presses; i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(300); }
}

const skipReason = "playwright is absent, so the page half of 'the map moves without a drag' goes unguarded.";

test("(1) ON THE PAGE, BY KEYBOARD: four named Move buttons in a named group; Enter on each moves the map one step that way, and the keyboard stays put", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator(DESK);
  const named = await page.evaluate(() => ["Move left", "Move up", "Move down", "Move right"].map((n) => {
    const b = document.querySelector(`.wv-mapctl button[aria-label="${n}"]`);
    if (!b) return null;
    const r = b.getBoundingClientRect(), g = b.closest('[role="group"]');
    return { tag: b.tagName, type: b.type, visible: !!b.offsetParent, w: r.width, h: r.height, group: g?.getAttribute("aria-label") ?? null };
  }));
  assert.ok(named.every(Boolean), "all four buttons, named for a screen reader, in the control row: " + JSON.stringify(named));
  for (const b of named) {
    assert.equal(b.tag, "BUTTON"); assert.equal(b.type, "button"); assert.ok(b.visible, "shown");
    assert.ok(b.w >= 24 && b.h >= 24, "at least 24 px each way (WCAG 2.5.8): " + JSON.stringify(b));
    assert.equal(b.group, "Move the map", "a screen reader hears what the four are for");
  }
  await zoomIn(page);
  const steps = [["Move right", 1, 0], ["Move left", -1, 0], ["Move down", 0, 1], ["Move up", 0, -1]];
  for (const [name, dx, dy] of steps) {
    const c0 = await cam(page);
    await page.focus(MOVE(name));
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);   // the glide is 200 ms
    const c1 = await cam(page);
    assert.ok(near(c1.x - c0.x, dx * MAP_MOVE_STEP * c0.w) && near(c1.y - c0.y, dy * MAP_MOVE_STEP * c0.h),
      `${name}: one step of ${MAP_MOVE_STEP} of the view: ${JSON.stringify(c0)} → ${JSON.stringify(c1)}`);
    assert.ok(near(c1.w, c0.w, 0.01), `${name} moves, never zooms`);
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), name, "the keyboard stays on the button it pressed");
  }
  await page.close();
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

test("(2) THE ARROW KEYS: the map is a Tab stop, keeping its own name for a screen reader; a click on it gives it the keyboard; each arrow moves it one step", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator(DESK);
  await zoomIn(page);
  const map = await page.evaluate(() => {
    const s = document.querySelector(".wv-minimap > svg");
    return { tab: s.getAttribute("tabindex"), role: s.getAttribute("role"), name: s.getAttribute("aria-label"), keys: s.getAttribute("aria-keyshortcuts") };
  });
  assert.deepEqual(map, { tab: "0", role: "group", name: "The ground of the rig", keys: "ArrowUp ArrowDown ArrowLeft ArrowRight" },
    "a Tab stop that says which keys move it, under the sheet's own role and name (never written over)");
  // a click on the painting (where nothing is drawn) gives it the keyboard, so a laptop reader can click and then use the arrows
  const box = await page.locator(".wv-minimap > svg").boundingBox();
  await page.mouse.click(box.x + 12, box.y + box.height - 12);
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => document.activeElement === document.querySelector(".wv-minimap > svg")), true, "a click on the map gives it the keyboard");
  const keys = [["ArrowRight", 1, 0], ["ArrowLeft", -1, 0], ["ArrowDown", 0, 1], ["ArrowUp", 0, -1]];
  for (const [key, dx, dy] of keys) {
    const c0 = await cam(page);
    await page.keyboard.press(key);
    await page.waitForTimeout(500);
    const c1 = await cam(page);
    assert.ok(near(c1.x - c0.x, dx * MAP_MOVE_STEP * c0.w) && near(c1.y - c0.y, dy * MAP_MOVE_STEP * c0.h),
      `${key}: one step: ${JSON.stringify(c0)} → ${JSON.stringify(c1)}`);
  }
  const scrolled = await page.evaluate(() => [document.scrollingElement.scrollTop, document.scrollingElement.scrollLeft]);
  assert.deepEqual(scrolled, [0, 0], "the arrows moved the map, not the page");
  await page.close();
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

test("(3) THE ARROWS ARE NEVER TAKEN FROM ANYWHERE ELSE: in the search field they move the cursor, and with a modifier they are the browser's", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator(DESK);
  await zoomIn(page);
  const c0 = await cam(page);
  await page.focus(".wv-search-input");
  await page.keyboard.type("abc");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(400);
  assert.deepEqual(await cam(page), c0, "an arrow in the search field moved the map");
  assert.equal(await page.evaluate(() => document.querySelector(".wv-search-input").selectionStart), 1, "and the cursor moved, as it always did");
  await page.fill(".wv-search-input", "");
  await page.focus(".wv-minimap > svg");
  for (const k of ["Alt+ArrowLeft", "Shift+ArrowRight", "Control+ArrowUp"]) await page.keyboard.press(k);
  await page.waitForTimeout(400);
  assert.deepEqual(await cam(page), c0, "an arrow with a modifier moved the map");
  await page.close();
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

test("(4) AT THE EDGE OF THE GROUND: a direction that can go no further says so (aria-disabled), keeps the keyboard, and the others still go", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator(DESK);
  const ends = () => page.evaluate(() => ["Move left", "Move up", "Move down", "Move right"]
    .map((n) => document.querySelector(`.wv-mapctl button[aria-label="${n}"]`).getAttribute("aria-disabled")));
  // all the way out, the whole ground is on screen: there is nowhere to move, and every direction says so
  await page.focus('.wv-mapctl button[aria-label="Zoom out"]');
  for (let i = 0; i < 12; i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(260); }
  assert.equal(await page.evaluate(() => document.querySelector('.wv-mapctl button[aria-label="Zoom out"]').getAttribute("aria-disabled")), "true", "premise: at the zoom pair's ceiling");
  // the whole WIDTH is on screen, so left and right can go nowhere; up and down still can wherever the pane is shorter than the ground
  // (a wide desk pane on a tall world frame), and say so
  const out = await ends();
  assert.deepEqual([out[0], out[3]], ["true", "true"], "the ground's whole width on screen: left and right can go nowhere: " + JSON.stringify(out));
  const outCam = await cam(page);
  if (out[1] === "false") {                                         // up can go: then a press on it really goes, and down still can too
    await page.focus(MOVE("Move up"));
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    assert.ok((await cam(page)).y < outCam.y, "Move up, not marked, really moves");
    await page.focus(MOVE("Move down"));
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
  }
  const whole = await cam(page);
  await page.focus(MOVE("Move left"));
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  assert.deepEqual(await cam(page), whole, "a press that can go nowhere goes nowhere");
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Move left", "and keeps the keyboard (aria-disabled, never disabled)");
  // one step in: half the ground on screen, centred, so every direction has ground again
  await page.focus('.wv-mapctl button[aria-label="Zoom in"]');
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  assert.deepEqual(await ends(), ["false", "false", "false", "false"], "in a step, every direction can be pressed");
  // to the left edge: a quarter of the ground is left over on each side, so two steps of 0.3 of a half reach it
  await page.focus(MOVE("Move left"));
  for (let i = 0; i < 3; i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(400); }
  const e = await ends();
  assert.equal(e[0], "true", "at the left edge, Move left says it can go no further: " + JSON.stringify(e));
  assert.equal(e[3], "false", "and Move right can still be pressed");
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Move left", "still focused at the edge");
  await page.focus(MOVE("Move right"));
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  assert.equal((await ends())[0], "false", "one step back in, Move left can be pressed again");
  await page.close();
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

test("(5) ON A PHONE: the four buttons are in reach and a tap moves the map", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator(PHONE);
  for (let i = 0; i < 3; i++) { await page.tap('.wv-mapctl button[aria-label="Zoom in"]'); await page.waitForTimeout(300); }
  for (const n of ["Move left", "Move up", "Move down", "Move right"]) {
    const b = await page.locator(MOVE(n)).boundingBox();
    assert.ok(b && b.x >= 0 && b.x + b.width <= 390 && b.y >= 0 && b.y + b.height <= 844, `${n} on the screen: ` + JSON.stringify(b));
  }
  const c0 = await cam(page);
  await page.tap(MOVE("Move right"));
  await page.waitForTimeout(500);
  const c1 = await cam(page);
  assert.ok(near(c1.x - c0.x, MAP_MOVE_STEP * c0.w), `a tap on Move right, one step: ${c0.x} → ${c1.x}`);
  await page.close();
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

test("(6) AT 320 PX WIDE (WCAG 1.4.10): the move buttons are on the screen with every other control, and nothing scrolls sideways", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator({ ...PHONE, viewport: { width: 320, height: 700 } });
  const boxes = await page.evaluate(() => [...document.querySelectorAll(".wv-mapctl button, .wv-mapctl .ctl")]
    .filter((e) => e.offsetParent).map((e) => { const b = e.getBoundingClientRect(); return { n: e.getAttribute("aria-label") ?? e.textContent.trim(), l: b.left, r: b.right }; }));
  const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
  await page.close();
  for (const n of ["Move left", "Move up", "Move down", "Move right"]) assert.ok(boxes.some((b) => b.n === n), n + " shown: " + JSON.stringify(boxes));
  const off = boxes.filter((b) => b.l < 0 || b.r > 320);
  assert.deepEqual(off, [], "controls cut off at the edge: " + JSON.stringify(off));
  assert.ok(scrollW <= 320, "no sideways scroll: " + scrollW);
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

test("(7) ON THE PAGE: two quick presses are exactly two steps, not a step and a half", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator(DESK);
  await zoomIn(page, 4);
  const c0 = await cam(page);
  await page.focus(MOVE("Move down"));
  await page.keyboard.press("Enter");
  await page.waitForTimeout(60);                                          // well inside the 200 ms glide
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  const c1 = await cam(page);
  await page.close();
  assert.ok(near(c1.y - c0.y, 2 * MAP_MOVE_STEP * c0.h), `two quick presses, two steps: ${c0.y} → ${c1.y} (step ${MAP_MOVE_STEP * c0.h})`);
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

test("(9) THE ROW'S EMPTY SPACE IS THE MAP'S: where the control row wraps (a phone), a point inside the row's box but beside its controls reaches the map", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openSpectator(PHONE);
  const r = await page.evaluate(() => {
    const row = document.querySelector(".wv-mapctl"), box = row.getBoundingClientRect();
    const kids = [...row.querySelectorAll("*")].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect());
    const free = [];
    for (let y = box.top + 2; y < box.bottom - 2; y += 6) for (let x = box.left + 2; x < box.right - 2; x += 6)
      if (!kids.some((k) => x >= k.left - 2 && x <= k.right + 2 && y >= k.top - 2 && y <= k.bottom + 2)) free.push([x, y]);
    // caught = the ROW ITSELF answers the point (its own empty box); a control's own reach past its circle (CORE-54's touch target) is the control's, and fine
    const caught = free.filter(([x, y]) => document.elementFromPoint(x, y) === row);
    return { rowLines: new Set(kids.map((k) => Math.round(k.top))).size, free: free.length, caught: caught.length, sample: caught[0] ?? null };
  });
  await page.close();
  assert.ok(r.free > 0, "premise: at a phone's width the row wraps and has empty space inside its box: " + JSON.stringify(r));
  assert.equal(r.caught, 0, "the row's empty space still takes the pointer, a dead strip over the map: " + JSON.stringify(r));
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
});

// ── (8) WHEN AN ARROW IS THE MAP'S, ASKED DIRECTLY ─────────────────────────
const el = (inside) => ({ closest: (sel) => sel.split(",").map((x) => x.trim()).some((x) => inside.includes(x)) ? {} : null });
const key = (k, mods = {}) => ({ key: k, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...mods });

test("(8) mapArrowWanted: the map, the zoom pair and the move buttons take the arrows; nothing else does, and no modifier does", () => {
  assert.equal(mapArrowWanted(key("ArrowUp"), el([".wv-minimap > svg"])), "up");
  assert.equal(mapArrowWanted(key("ArrowDown"), el([".wv-map-zoom"])), "down");
  assert.equal(mapArrowWanted(key("ArrowLeft"), el([".wv-map-move"])), "left");
  assert.equal(mapArrowWanted(key("ArrowRight"), el([".wv-minimap > svg"])), "right");
  assert.equal(mapArrowWanted(key("ArrowUp"), el([])), null, "a search field, the column, a panel, a list: not the map's");
  assert.equal(mapArrowWanted(key("ArrowUp"), null), null, "nothing focused (the page itself): the page scrolls as it always did");
  for (const m of ["altKey", "ctrlKey", "metaKey", "shiftKey"]) assert.equal(mapArrowWanted(key("ArrowUp", { [m]: true }), el([".wv-minimap > svg"])), null, m);
  assert.equal(mapArrowWanted(key("Enter"), el([".wv-minimap > svg"])), null);
  assert.deepEqual(MAP_MOVE_STEPS.up, [0, -MAP_MOVE_STEP]);
  assert.deepEqual(MAP_MOVE_STEPS.right, [MAP_MOVE_STEP, 0]);
});
