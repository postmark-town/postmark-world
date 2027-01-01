// search-the-whole-town.test.mjs — a resident's search finds a place by its name wherever it is (POS-2110).
//
// Crimson Lace of Maddox House, testing on 30 December 2026: "Attempted to locate the Porch on the World map by searching for its name. The
// search returned two entries, neither of which was the required Porch." As a resident the search covered the houses, the parcels and what was
// in sight, and said so only when it found nothing at all.
//
// The town here is invented, on the real record's regions (a page with no ground mounts no map): seven places called The Porch, as the town had
// that day, thirty-two Porch Bowls, and a resident at the quay whose read holds one lamp. The search's older rules are search-the-town.test.mjs's.
//
// FLIPS (each reds the test named), in spectator/viewer.mjs:
//   · § searchMarkIndex: leave the town's rows out                         → A PLACE OUT OF SIGHT, A GIVEN NAME, WHILE THE TOWN LOADS
//   · § searchTheTown: keep the leading "the"                              → THE ORDER, A PLACE OUT OF SIGHT, A SPECTATOR
//   · § searchTheTown: no distance in the sort                             → THE ORDER, A PLACE OUT OF SIGHT, A SPECTATOR
//   · § searchFrom: the camera for everyone                                → A SPECTATOR
//   · § actOnSearchHit: don't let the mark in as one off the map           → A PLACE OUT OF SIGHT
//   · § offMapRecord: the close look alone                                 → A PLACE OUT OF SIGHT
//   · § offMapRecord: the town's row alone                                 → A THING SOMEBODY HAS SINCE PICKED UP
//   · § offMapRecord: a mark that no longer stands, as any other          → A PLACE TAKEN DOWN
//   · § renderOneMarkHighlight: the read's marks alone                   → A PLACE OUT OF SIGHT
//   · § searchResultsHTML: the note after the rows                       → A PLACE OUT OF SIGHT
//   · § searchListNote: say nothing over a list                           → A PLACE OUT OF SIGHT, WHILE THE TOWN LOADS
//   · § loadTownHouses: don't search again when it lands                   → WHILE THE TOWN LOADS
//   · § loadTownHouses: the resident's own sight of the record              → A DUNGEON'S OWN MARKS
//   · § rankTheTown: keep the "the" that was typed                          → THE ORDER
//   · § markName: without the town's given names                           → A GIVEN NAME
//
//   node --test tools/search-the-whole-town.test.mjs

import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { machinePage } from "./page-machine.mjs";
import { searchTheTown, townRegionMarks } from "../spectator/viewer.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SERVED = JSON.parse(readFileSync(join(ROOT, "WORLD", "world-state.json"), "utf8"));
const CLEANUP = [];
after(() => { for (const stop of CLEANUP.reverse()) { try { stop(); } catch { /* already gone */ } } });

const mark = (by, slug, x, y, over = {}) => ({ id: `${by}/${slug}`, by, household: by, kind: "sited", tier: "market", date: "2026-12-01", at: { x, y }, extent: { w: 8, h: 8 }, body: `${by}'s ${slug}.`, stamps: 0, weight: 0, ...over });
const HERE = { x: 20, y: 40 };
// far, near, and one a step from the middle of the town's map, whichever way the page opens it
const PORCHES = [["ann", 1600, 3900], ["bea", 220, 40], ["cal", 880, 1400], ["dov", -430, 4860], ["eve", 940, 5630], ["fay", 2700, 3800], ["gil", -900, 2600]].map(([by, x, y]) => mark(by, "the-porch", x, y));
const BOWLS = Array.from({ length: 32 }, (_, i) => mark(`bowler-${String(i).padStart(2, "0")}`, "porch-bowl", 30 + i, 40, { kind: "thing", extent: { w: 1, h: 1 } }));
const LAMP = mark("hal", "quay-lamp", 25, 45), CAKE = mark("ida", "the-unlit-cake", 1200, 900), CUP = mark("jon", "tin-cup", -700, 700, { kind: "thing", extent: { w: 1, h: 1 } }), SHED = mark("lou", "old-shed", -800, 500), KEY = mark("mia", "brass-key", -600, 400, { kind: "thing", extent: { w: 1, h: 1 } });
// a dungeon, and a lamp in it that nobody outside is shown
const WELL = mark("ned", "deep-well", 700, -700, { kind: "dungeon", extent: { w: 60, h: 60 } }), WELL_LAMP = mark("ned", "lamp-below", 700, -700, { extent: { w: 2, h: 2 } });
const REGIONS = townRegionMarks(SERVED.marks), FRAME = SERVED.marks.filter((m) => m.id === "the-town/let-there-be-light");
const TOWN = { ...SERVED, marks: [...FRAME, ...REGIONS.filter((m) => !FRAME.includes(m)), ...PORCHES, ...BOWLS, LAMP, CAKE, CUP, SHED, KEY, WELL, WELL_LAMP], parcels: [], households: {}, vague: [], rivalries: [], portfolios: {}, determined: { "ida/the-unlit-cake::name": "The Lit Cake" } };
const READ = { handle: "hal", standpoint: { ...HERE, name: "the quay" }, within: [], nearby: [], records: Object.fromEntries([...REGIONS, LAMP].map((m) => [m.id, m])), telling: "The air is clear.", present: { residents: [] } };

const listen = (handler) => new Promise((ok) => { const s = createHttp(handler); s.listen(0, "127.0.0.1", () => { CLEANUP.push(() => s.close()); ok(s.address().port); }); });
const freePort = () => new Promise((ok, no) => { const s = createServer(); s.on("error", no); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
let chromium = null, browser = null, port = 0, office = 0, asked = [], ledger = null;
before(async () => {
  try { chromium = (await import("playwright")).chromium; } catch { return; }
  const dir = mkdtempSync(join(tmpdir(), "whole-town-"));
  CLEANUP.push(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "world-state.json"), JSON.stringify(TOWN));
  copyFileSync(join(ROOT, "WORLD", "skeleton.json"), join(dir, "skeleton.json"));
  office = await listen((req, res) => {
    const u = new URL(req.url, "http://x");
    for (const h of ["Origin", "Headers", "Methods"]) res.setHeader(`Access-Control-Allow-${h}`, "*");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    const send = (b, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
    asked.push(u.pathname + u.search);
    if (u.pathname === "/ops/whoami") return send({ principal: "rig", handles: ["hal"] });
    if (u.pathname === "/world/my-marks") return send({ drafts: [], docket: [], published: [], backed: [], counts: { drafts: 0, docket: 0, published: 0, backed: 0 }, complete: true });
    if (u.pathname === "/world/enter-exit-ledger" && ledger) return send({ ledger });
    if (u.pathname === "/world/walkers") return send({ at: 187.5, walkers: [{ handle: "hal", ...HERE, standing: true }], standing: [] });
    if (u.pathname === "/world/apex" && !u.searchParams.get("mark")) return send(READ);
    if (u.pathname === "/world/apex" && u.searchParams.get("mark") === CUP.id) return send({ focus: { id: CUP.id, kind: "thing", household: "jon", weight: 0, body: CUP.body, held_by: "kit" } });
    if (u.pathname === "/world/apex" && u.searchParams.get("mark") === SHED.id) return send({ focus: { mark: SHED.id, standing: false, receipt: { status: "withdrawn" }, note: "Lou took the old shed down." } });
    if (u.pathname === "/world/apex" && u.searchParams.get("mark") === KEY.id) return send({ focus: { mark: KEY.id, standing: false, held_by: "kit", left_the_world: true, note: "it is in kit's hands, and it stands nowhere: it has left the World." } });
    send({ error: "bounce", defect: "no such door in the rig" }, 404);
  });
  const atlas = await listen((req, res) => { if (!req.url.startsWith("/atlas/")) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": "text/html" });
    res.end('<!doctype html><html><body><svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400"><rect x="0" y="0" width="1500" height="2400" fill="#101418"/></svg></body></html>'); });
  port = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], { cwd: ROOT, env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: `http://127.0.0.1:${atlas}`, WORLD_DIR: dir }, stdio: ["ignore", "pipe", "ignore"] });
  CLEANUP.push(() => proc.kill());
  await new Promise((ok, no) => { const t = setTimeout(() => no(new Error("the rig did not start")), 30_000); proc.stdout.on("data", (b) => { if (String(b).includes(`localhost:${port}`)) { clearTimeout(t); ok(); } }); });
  browser = await chromium.launch(); CLEANUP.push(() => browser.close());
});
const SKIP = "NO PLAYWRIGHT: whether a resident's search reaches a place out of sight is unguarded on this machine";

/** The World page as the resident `hal`, or as a Spectator. `record(route)` answers for the town's record in place of the rig. */
async function open({ resident = true, record = null } = {}) {
  asked = [];
  const page = await machinePage(browser, { viewport: { width: 1500, height: 950 } });
  const errors = [], records = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (/world-state\.json|\/world\/state/.test(r.url())) records.push(r.url()); });
  if (record) await page.route("**/WORLD/world-state.json*", record);
  await page.addInitScript(([base, h]) => { try { localStorage.setItem("pm.office.base", base); if (h) { localStorage.setItem("pm_key", "rig-key-not-a-secret"); localStorage.setItem("pm.world.act_as", h); } } catch { /* none */ } }, [`http://127.0.0.1:${office}`, resident ? "hal" : null]);
  await page.goto(`http://localhost:${port}/`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForFunction(() => document.querySelector(".wv-minimap > svg")?.getAttribute("viewBox") && document.querySelector(".wv-search-input"), null, { timeout: 60_000 });
  await page.evaluate(() => { const e = document.querySelector(".wv-tour-skip"); if (e?.offsetParent) e.click(); });
  await page.waitForTimeout(1500);
  return { page, errors, records };
}
const list = (page) => page.evaluate(() => ({ hits: [...document.querySelectorAll(".wv-search-hit")].map((b) => ({ id: b.dataset.hit, name: b.childNodes[0].textContent.trim(), sub: b.querySelector(".sub").textContent })), note: document.querySelector(".wv-search-none")?.textContent ?? "" }));
async function search(page, words) { await page.fill(".wv-search-input", words); await page.waitForTimeout(250); return list(page); }
/** the middle of the map as the page shows it, in the world's metres */
const middle = (page) => page.evaluate(() => { const [x, y, w, h] = document.querySelector(".wv-minimap > svg").getAttribute("viewBox").split(/[\s,]+/).map(Number); return { x: (x + w / 2 - 485) * 5, y: (y + h / 2 - 760) * 5 }; });
const nearest = (at) => PORCHES.toSorted((a, b) => Math.hypot(a.at.x - at.x, a.at.y - at.y) - Math.hypot(b.at.x - at.x, b.at.y - at.y)).map((m) => m.id);

test("THE ORDER: a leading \"the\" is no part of a name, equally good answers stand nearest first, and each says whose it is", () => {
  const rows = (marks) => marks.map((m) => ({ id: m.id, name: m.id.endsWith("bowl") ? "Porch Bowl" : "The Porch", placed: !!m.at, whose: m.household, at: m.at ?? null }));
  const marks = rows([...BOWLS, ...PORCHES, { id: "zed/the-porch", household: "zed" }]);
  const got = searchTheTown({ query: "porch", marks, from: HERE });
  assert.deepEqual(got.map((r) => r.id), [...nearest(HERE), "zed/the-porch"], "the seven before any bowl, and one with no place last among its equals");
  assert.equal(got[0].sub, "bea · 200 m · east");
  assert.equal(got.at(-1).sub, "zed", "no place, no distance");
  assert.deepEqual(searchTheTown({ query: "the porch", marks, from: HERE, limit: 99 }).map((r) => r.id), [...nearest(HERE), "zed/the-porch"], "typed whole, the same, and no bowl");
  assert.deepEqual(searchTheTown({ query: "The Porch", marks: [...marks, { id: "yan/porch", name: "Porch", placed: true, whose: "yan", at: HERE }], from: HERE }).map((r) => r.id), ["yan/porch", ...nearest(HERE)], "and it finds a place called only Porch");
  assert.equal(searchTheTown({ query: "porch b", marks, from: HERE })[0].id, "bowler-00/porch-bowl", "a name begun is still a better answer than none");
  assert.deepEqual(searchTheTown({ query: "porch", marks }).map((r) => r.id).slice(0, 3), ["ann/the-porch", "bea/the-porch", "cal/the-porch"], "with nowhere to look from, as they came");
  assert.equal(searchTheTown({ query: "porch", marks: [{ id: "ann/the-porch", name: "The Porch" }] })[0].sub, "ann/the-porch", "a page that doesn't say whose keeps the id");
});

test("A PLACE OUT OF SIGHT is found by a resident, nearest first; choosing it takes the map there and opens it, with no read of the whole World", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const { page, errors, records } = await open();
  const got = await search(page, "porch");
  assert.deepEqual(got.hits.slice(0, 7).map((h) => h.id), nearest(HERE), "the seven, from where the resident stands");
  assert.deepEqual(got.hits[0], { id: "bea/the-porch", name: "The Porch", sub: "bea · 200 m · east" });
  assert.equal(got.note, "Showing 8 of 39 matches. Type more of the name.");
  const seen = await page.evaluate(() => { const n = document.querySelector(".wv-search-none").getBoundingClientRect(), b = document.querySelector(".wv-search-results").getBoundingClientRect(); return n.top >= b.top && n.bottom <= b.bottom; });
  assert.ok(seen, "and that line is in sight without scrolling the list");
  const before = { records: records.length, asked: asked.length };
  await page.click('.wv-search-hit[data-hit="cal/the-porch"]');
  await page.waitForFunction(() => { const c = document.querySelector(".wv-homecol"); return c && !c.hidden; }, null, { timeout: 10_000 });
  await page.waitForTimeout(1200);
  const at = await middle(page);
  assert.ok(Math.hypot(at.x - 880, at.y - 1400) < 10, `the map stands at ${JSON.stringify(at)}`);
  const column = await page.evaluate(() => { const c = document.querySelector(".wv-homecol"); return { kicker: c.querySelector(".wv-homecol-kicker").textContent.trim(), title: c.querySelector(".wv-homecol-title").textContent.trim(), words: c.textContent.includes("cal's the-porch."), walk: !!document.querySelector(".wv-walk-confirm:not([disabled])")?.offsetParent }; });
  assert.deepEqual(column, { kicker: "cal", title: "The Porch", words: true, walk: false }, "whose, what and its own words, though the office has no more to say; and no walk from here");
  assert.deepEqual(await page.evaluate(() => { const l = document.querySelector("#wv-hl-layer"); return { outline: !!l.querySelector(".wv-hl-box"), name: l.textContent.trim() }; }), { outline: true, name: "The Porch" }, "the map shows which spot it is, though it draws no mark out of sight");
  assert.equal(records.length, before.records, "the town's record is not read again");
  const since = asked.slice(before.asked).filter((p) => /mark=cal|\/world\/state/.test(p));
  assert.ok(since.length >= 1 && since.every((p) => p.includes("mark=cal%2Fthe-porch")), `the one mark is asked for, and nothing wider: ${JSON.stringify(since)}`);
  assert.deepEqual(errors, []);
  await page.close();
});

test("A DUNGEON'S OWN MARKS are not in the town's list, even when its record lands while the resident stands in there", async (t) => {
  if (!chromium) return t.skip(SKIP);
  ledger = "# crossings\n\n- 2026-12-29T10:00:00.000Z · hal · enters ned/deep-well · at 400.0000 · word neutral\n";
  try {
    // the town's record waits until the page knows that hal is inside
    const { page } = await open({ record: async (route) => { while (!asked.some((p) => p.includes("enter-exit-ledger"))) await new Promise((ok) => setTimeout(ok, 50)); await new Promise((ok) => setTimeout(ok, 600)); await route.continue(); } });
    await page.fill(".wv-search-input", "deep well");
    await page.waitForFunction(() => document.querySelector('.wv-search-hit[data-hit="ned/deep-well"]'), null, { timeout: 20_000 });
    assert.deepEqual((await search(page, "lamp below")).hits, []);
    await page.close();
  } finally { ledger = null; }
});

test("A GIVEN NAME is found by a resident too, and its column says it", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const { page } = await open();
  assert.deepEqual((await search(page, "lit cake")).hits.map((h) => h.name), ["The Lit Cake"]);
  await page.click(".wv-search-hit");
  await page.waitForFunction(() => document.querySelector(".wv-homecol:not([hidden]) .wv-homecol-title")?.textContent.trim() === "The Lit Cake", null, { timeout: 10_000 });
  await page.close();
});

test("A THING SOMEBODY HAS SINCE PICKED UP is in their hands, whatever the last settlement printed", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const { page } = await open();
  assert.deepEqual((await search(page, "tin cup")).hits.map((h) => h.id), [CUP.id]);
  await page.click(".wv-search-hit");
  await page.waitForFunction(() => document.querySelector(".wv-homecol:not([hidden])")?.textContent.includes("in kit's hands"), null, { timeout: 10_000 });
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.querySelector("#wv-hl-layer").innerHTML), "", "and no outline stands at its old place");
  await page.close();
});

test("A PLACE TAKEN DOWN since the last settlement says so, and no outline stands where it was", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const { page } = await open();
  // the office's two answers for a mark that stands nowhere: taken down, and gone from the World in somebody's hands
  for (const [name, ...says] of [["old shed", "Lou took the old shed down."], ["brass key", "it has left the World.", "in kit's hands"]]) {
    await search(page, name);
    await page.click(".wv-search-hit");
    await page.waitForFunction((all) => { const t = document.querySelector(".wv-homecol:not([hidden])")?.textContent ?? ""; return all.every((x) => t.includes(x)); }, says, { timeout: 10_000 });
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.querySelector("#wv-hl-layer").innerHTML), "", name);
  }
  await page.close();
});

test("A SPECTATOR gets the same order, from the middle of the map", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const { page } = await open({ resident: false });
  assert.deepEqual((await search(page, "porch")).hits.slice(0, 7).map((h) => h.id), nearest(await middle(page)));
  await page.click('.wv-search-hit[data-hit="dov/the-porch"]');
  await page.waitForTimeout(1200);
  // moved by hand, not by choosing something: the map's middle is what counts, not where the page last stood
  for (let i = 0; i < 3; i++) { await page.focus(".wv-minimap"); await page.keyboard.press("ArrowUp"); }
  const box = await page.locator(".wv-minimap > svg").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 60); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2, box.y + box.height - 60, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(900);
  const at = await middle(page);
  assert.ok(Math.hypot(at.x + 430, at.y - 4860) > 500, `the premise: the map was moved (${JSON.stringify(at)})`);
  assert.deepEqual((await search(page, "porch")).hits.slice(0, 7).map((h) => h.id), nearest(at));
  await page.close();
});

test("WHILE THE TOWN LOADS, or when it can't be read, every list says what was searched; when it lands the list fills by itself", async (t) => {
  if (!chromium) return t.skip(SKIP);
  let letGo; const held = new Promise((ok) => { letGo = ok; });
  const slow = await open({ record: async (route) => { await held; await route.continue(); } });
  const LOADING = "The rest of the town is still loading. Only your own marks and what's in sight were searched.";
  assert.deepEqual(await search(slow.page, "lamp"), { hits: [{ id: "hal/quay-lamp", name: "Quay Lamp", sub: "hal · 7 m · southeast" }], note: LOADING });
  assert.deepEqual(await search(slow.page, "porch"), { hits: [], note: `Nothing by that name. ${LOADING}` });
  letGo();
  await slow.page.waitForFunction(() => document.querySelectorAll(".wv-search-hit").length === 8, null, { timeout: 20_000 });
  assert.equal((await list(slow.page)).note, "Showing 8 of 39 matches. Type more of the name.");
  await slow.page.close();

  const down = await open({ record: (route) => route.fulfill({ status: 503, body: "" }) });
  assert.equal((await search(down.page, "lamp")).note, "The rest of the town couldn't be read just now. Only your own marks and what's in sight were searched.");
  await down.page.close();
});
