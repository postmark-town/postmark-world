// look-in-pieces.test.mjs — a visitor's page doesn't stand still for a look, folded away or open (POS-2116, POS-2107, POS-2099).
//
// A spectator's look, what can be seen from a spot, follows some 2,500 sight lines over the ground and took seconds on an ordinary laptop. The page
// took it whole before it drew the map, and again before it opened the column of a search result, though the Telling it writes is folded away for a
// visitor. Now the map and the column come first, the sight lines are traced in pieces, and then the same look is taken.
//
// THE ENGINE'S HALF, over the World's own record: after sightLinesAhead the ordinary look has no line left to trace (the work counted, not the
// seconds), and its answer is the untouched synchronous one, whole: from several spots, in the clear and in the Mists, with a mark entered.
// THE PAGE'S HALF, in a browser whose pieces are held back by the test: what stands while the look is under way, and what ends it.
//
// FLIPS (each reds the test named):
//   · world-engine.mjs § sightLinesAhead: any other ray than the look's (a top left off)     → NOTHING IS LEFT
//   · viewer.mjs § composeTelling: the whole look at once                                    → THE MAP FIRST, A RESULT'S COLUMN FIRST
//   · viewer.mjs § LOOKING: the last look's radial instead                                   → A RESULT'S COLUMN FIRST
//   · viewer.mjs § lookOn: don't compare the question                                        → THE WORLD CHANGES
//   · viewer.mjs § lookInPieces: only while the Telling is folded                            → AN OPEN TELLING
// (With the last one the answer would still be right, since the last step always asks the question of that moment. What comes back is the
// standstill, a look taken at one go, so the page counts those.)
//
//   node --test tools/look-in-pieces.test.mjs

import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { machinePage } from "./page-machine.mjs";
import { assembleWorld } from "./world-build.mjs";
import { sightLinesAhead, sightReuseOf } from "./world-engine.mjs";
import { openYourEyes, standpointSight } from "./world-verbs.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => JSON.parse(readFileSync(join(ROOT, "WORLD", f), "utf8"));
const RECORD = read("world-state.json"), SKELETON = read("skeleton.json");
const worldNow = () => standpointSight(assembleWorld({ worldState: RECORD, skeleton: SKELETON, whenHeightsUnread: "flat" }), {});   // a field of its own, with no ray traced yet
const told = (radial) => Object.values(radial.byBearing).flatMap((bands) => Object.values(bands)).flat().map((m) => m.id);

test("NOTHING IS LEFT for the look after its lines are traced ahead, and its answer is the synchronous one, whole", () => {
  const room = RECORD.marks.find((m) => m.id === "the-town/the-post-office") ?? RECORD.marks.find((m) => m.at && m.extent && m.kind === "sited");
  const spots = [[{ x: 0, y: 0 }, 404, []], [{ x: 870, y: 1380 }, 404, []], [{ x: -1900, y: 2150 }, 404, []], [{ x: 1500, y: 5300 }, 9, []], [{ x: 0, y: 0 }, 273, []], [{ ...room.at }, 404, [room.id]]];
  for (const [at, crossing, entered] of spots) {
    const say = `at ${at.x},${at.y}, crossing ${crossing}, entered ${entered.join() || "nothing"}`;
    const w = worldNow();
    let pieces = 0;
    for (const _ of sightLinesAhead(at, w)) pieces += 1;
    assert.ok(pieces > 1000, `${say}: ${pieces} lines, each a place to stop`);
    const before = sightReuseOf(w.heightfield);
    const ahead = openYourEyes(at, w, { crossing, entered });
    const now = sightReuseOf(w.heightfield);
    // a thing the spot itself stands on is looked at from where you stand, a line of no length
    assert.ok(now.misses - before.misses <= 3, `${say}: ${now.misses - before.misses} lines left to trace`);
    assert.ok(now.samples - before.samples <= 6, `${say}: ${now.samples - before.samples} heights asked by them`);
    const whole = openYourEyes(at, worldNow(), { crossing, entered });
    assert.deepEqual(ahead.radial, whole.radial, say);
    assert.deepEqual(ahead.fov, whole.fov, say);
    assert.equal(ahead.tell(), whole.tell(), say);
  }
});

test("a field whose rays are not kept has none traced ahead, and an unfinished walk changes no answer", () => {
  const w = worldNow(), at = { x: 870, y: 1380 };
  assert.deepEqual([...sightLinesAhead(at, { ...w, heightfield: { elevationAt: () => { throw new Error("asked"); } } })], []);
  const lines = sightLinesAhead(at, w);
  for (let i = 0; i < 300; i += 1) lines.next();
  assert.deepEqual(openYourEyes(at, w, { crossing: 404 }).fov, openYourEyes(at, worldNow(), { crossing: 404 }).fov);
});

// ── the page ─────────────────────────────────────────────────────────────────
const CLEANUP = [];
after(() => { for (const stop of CLEANUP.reverse()) { try { stop(); } catch { /* already gone */ } } });
const freePort = () => new Promise((ok, no) => { const s = createServer(); s.on("error", no); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
let chromium = null, browser = null, port = 0;
before(async () => {
  try { chromium = (await import("playwright")).chromium; } catch { return; }
  const atlas = await new Promise((ok) => { const s = createHttp((req, res) => { if (!req.url.startsWith("/atlas/")) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": "text/html" });
    res.end('<!doctype html><html><body><svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400"><rect x="0" y="0" width="1500" height="2400" fill="#101418"/></svg></body></html>'); }); s.listen(0, "127.0.0.1", () => { CLEANUP.push(() => s.close()); ok(s.address().port); }); });
  port = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], { cwd: ROOT, env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: `http://127.0.0.1:${atlas}` }, stdio: ["ignore", "pipe", "ignore"] });
  CLEANUP.push(() => proc.kill());
  await new Promise((ok, no) => { const t = setTimeout(() => no(new Error("the rig did not start")), 30_000); proc.stdout.on("data", (b) => { if (String(b).includes(`localhost:${port}`)) { clearTimeout(t); ok(); } }); });
  browser = await chromium.launch(); CLEANUP.push(() => browser.close());
});
const SKIP = "NO PLAYWRIGHT: whether a visitor's map and column come before the look is unguarded on this machine";

/** The World page as a visitor. `held`: the look's pieces wait until the test lets them go. `open`: the Telling stands open. `whole`: a page served
 *  without the pieces, which takes its look at one go: what the others are held against. */
const IN_PIECES = "if (lookInPieces(standpoint, name, key)) {";
async function visit({ held = false, open = false, whole = false } = {}) {
  const page = await machinePage(browser, { viewport: { width: 1500, height: 950 } });
  if (whole) await page.route("**/viewer.mjs*", async (route) => {
    const r = await route.fetch(), body = await r.text();
    assert.equal(body.split(IN_PIECES).length, 2, "the one line that takes a look in pieces");
    await route.fulfill({ response: r, body: body.replace(IN_PIECES, "if (false) {") });
  });
  page.__errors = []; page.on("pageerror", (e) => page.__errors.push(e.message));
  await page.addInitScript(([held, open]) => {
    if (open) { try { localStorage.setItem("pm_world_painting_only", "0"); } catch { /* none */ } }
    // the page's one use of a message to itself is the look's next piece
    window.__held = held; window.__waiting = [];
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (...a) { if (window.__held) window.__waiting.push(() => post.apply(this, a)); else post.apply(this, a); };
    window.__letGo = () => { window.__held = false; for (const go of window.__waiting.splice(0)) go(); };
  }, [held, open]);
  await page.goto(`http://localhost:${port}/`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForFunction(() => document.querySelectorAll("#wv-overlay [data-id]").length > 0, null, { timeout: 60_000 });
  await page.evaluate(() => { const e = document.querySelector(".wv-tour-skip"); if (e?.offsetParent) e.click(); });
  return page;
}
const pane = (page) => page.evaluate(() => document.querySelector(".wv-telling-pane:not([hidden])")?.textContent ?? "");
const onMap = (page) => page.evaluate(() => [...new Set([...document.querySelectorAll("#wv-overlay [data-id]")].map((e) => e.dataset.id))].sort());
const landed = (page) => page.waitForFunction(() => { const t = document.querySelector(".wv-telling-pane:not([hidden])")?.textContent ?? ""; return t.length > 0 && !t.includes("opening your eyes"); }, null, { timeout: 60_000 });
const settled = async (page) => { let last = null; for (let i = 0; i < 40; i += 1) { const now = JSON.stringify(await onMap(page)); if (now === last) return; last = now; await page.waitForTimeout(400); } };
/** what the look tells from a spot and the rest of the map wouldn't draw: compared with what stands while the look is held */
const byId = new Map(RECORD.marks.map((m) => [m.id, m]));
const toldAt = (at) => told(openYourEyes(at, worldNow(), { crossing: 404 }).radial).filter((id) => byId.get(id)?.at && !["parcel"].includes(byId.get(id).kind));
/** a placed mark with a name of its own, some way from the Origin, that stands well apart from `from` */
const places = RECORD.marks.filter((m) => m.kind === "sited" && m.at && m.extent && Math.max(m.extent.w, m.extent.h) < 60 && RECORD.marks.filter((o) => o.id.includes(m.id)).length === 1);
const farFrom = (from) => places.find((m) => from.every((p) => Math.hypot(m.at.x - p.x, m.at.y - p.y) > 2500 && Math.hypot(m.at.x, m.at.y) < 9000));
const A = farFrom([{ x: 0, y: 0 }]), B = farFrom([{ x: 0, y: 0 }, A.at]);
async function choose(page, id) { await page.fill(".wv-search-input", id); await page.click(`.wv-search-hit[data-hit="${id}"]`); }
const looks = (page) => page.evaluate(() => window.__pmViewer.looksTaken());
const column = (page) => page.evaluate(() => { const c = document.querySelector(".wv-homecol"); return c && !c.hidden ? c.querySelector(".wv-homecol-kicker")?.textContent.trim() : null; });

test("THE MAP FIRST: it is drawn while the look is still under way, the pane says so, and in the end map and Telling are the whole look's", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const whole = await visit({ open: true, whole: true });
  await landed(whole); await settled(whole);
  assert.ok((await looks(whole)).whole > 0 && (await looks(whole)).inPieces === 0, "the premise: this page took its look at one go");
  const want = { map: await onMap(whole), text: await pane(whole) }, brings = toldAt({ x: 0, y: 0 });
  await whole.close();
  const page = await visit({ held: true });
  await settled(page);
  assert.match(await pane(page), /opening your eyes…/);
  // (an open Telling leaves the map a narrower window, so the maps are compared by what the look brings, not mark for mark)
  const early = await onMap(page), late = want.map.filter((id) => brings.includes(id) && !early.includes(id));
  assert.ok(early.length > 50, `${early.length} marks stand`); assert.ok(late.length > 0, "the premise: the look brings some that nothing else draws");
  await page.evaluate(() => window.__letGo());
  await landed(page); await settled(page);
  const got = await onMap(page);
  assert.deepEqual(late.filter((id) => !got.includes(id)), [], "every mark the look brings");
  assert.equal(await pane(page), want.text, "and the Telling word for word");
  assert.equal((await looks(page)).whole, 0, "no look was taken at one go");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("A RESULT'S COLUMN FIRST: it opens and the map goes there while the look is held; no dot of the old spot stays, and the new ones come after", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const page = await visit();
  await landed(page); await settled(page);
  const was = toldAt({ x: 0, y: 0 }), stood = (await onMap(page)).filter((id) => was.includes(id));
  await page.evaluate(() => { window.__held = true; });
  await choose(page, A.id);
  await page.waitForFunction(() => { const c = document.querySelector(".wv-homecol"); return c && !c.hidden; }, null, { timeout: 10_000 });
  assert.equal(await column(page), A.household ?? A.by);
  await settled(page);
  assert.match(await pane(page), /opening your eyes…/);
  const between = await onMap(page), here = toldAt(A.at);
  await page.evaluate(() => window.__letGo());
  await landed(page); await settled(page);
  const end = await onMap(page);
  const oldDots = stood.filter((id) => !end.includes(id));   // drawn at the old spot by the look alone
  assert.ok(oldDots.length > 0, "the premise: the old look drew marks the new one doesn't");
  assert.deepEqual(oldDots.filter((id) => between.includes(id)), [], "none of them stands on the new frame meanwhile");
  assert.ok(end.some((id) => here.includes(id) && !between.includes(id)), "and the new spot's own came with its look");
  assert.equal((await looks(page)).whole, 0, "no look was taken at one go");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("ANOTHER SPOT before the look is done: the first is dropped, and what lands is the second's", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const page = await visit();
  await landed(page);
  await choose(page, B.id); await landed(page); await settled(page);
  const ofB = toldAt(B.at), ofA = toldAt(A.at).filter((id) => !ofB.includes(id));
  const want = { text: await pane(page), dots: (await onMap(page)).filter((id) => ofB.includes(id)) }, stood = await onMap(page);
  await page.evaluate(() => { window.__held = true; });
  await choose(page, A.id);
  await page.waitForFunction(() => window.__waiting.length > 0, null, { timeout: 10_000 });
  await page.evaluate(() => window.__letGo()); await page.waitForTimeout(5);   // a piece or more of A's
  await choose(page, B.id);
  await landed(page); await settled(page);
  const end = await onMap(page);
  assert.deepEqual({ text: await pane(page), dots: end.filter((id) => ofB.includes(id)) }, want);
  assert.deepEqual(end.filter((id) => ofA.includes(id) && !stood.includes(id)), [], "nothing of the first spot's look");
  assert.equal((await looks(page)).whole, 0, "and it did not end the second's pieces in one go");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("THE WORLD CHANGES under a look: the old question is dropped, not answered, and the new one is", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const page = await visit({ held: true });
  const gone = toldAt({ x: 0, y: 0 })[0];
  await page.route("**/world-state.json*", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...RECORD, marks: RECORD.marks.filter((m) => m.id !== gone && m.parent !== gone) }) }));
  // the new record is in hand and not yet drawn: the reload waits for the walkers, whose door hangs here until the look has landed
  let answer; const hangs = new Promise((ok) => { answer = ok; });
  await page.route("**/world/walkers*", async (route) => { await hangs; await route.fulfill({ status: 404, body: "" }).catch(() => {}); });
  const recordRead = page.waitForResponse((r) => r.url().includes("world-state.json"));
  await page.evaluate(() => { window.__pmViewer.reload(); });
  await recordRead; await page.waitForTimeout(700);
  await page.evaluate(() => window.__letGo());
  await landed(page);
  assert.equal((await looks(page)).whole, 0, "the new question is taken in pieces as well, not at one go");
  answer(); await settled(page);
  assert.ok(!(await pane(page)).includes(gone) && !(await onMap(page)).includes(gone), `${gone}, which the new record doesn't hold, is told nowhere`);
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("THE TELLING OPENED EARLY says it is still looking, and fills when the look lands", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const page = await visit({ held: true });
  await page.click(".wv-telling-toggle");
  await page.waitForFunction(() => document.querySelector(".wv-telling-pane:not([hidden])")?.getBoundingClientRect().width > 100, null, { timeout: 10_000 });
  assert.match(await pane(page), /opening your eyes…/);
  await page.evaluate(() => window.__letGo());
  await landed(page);
  assert.ok((await pane(page)).length > 500);
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("AN OPEN TELLING: the map stands and the page answers while the look is under way, and its words are the whole look's", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const whole = await visit({ open: true, whole: true });
  await landed(whole); await settled(whole);
  const want = { map: await onMap(whole), text: await pane(whole) };
  await whole.close();
  const page = await visit({ held: true, open: true });
  await settled(page);
  assert.match(await pane(page), /opening your eyes…/);
  assert.ok((await onMap(page)).length > 50, "the map is not waiting for the look");
  await page.evaluate(() => window.__letGo());
  await landed(page); await settled(page);
  assert.deepEqual({ map: await onMap(page), text: await pane(page) }, want, "mark for mark and word for word");
  assert.equal((await looks(page)).whole, 0, "no look was taken at one go");
  assert.deepEqual(page.__errors, []);
  await page.close();
});
