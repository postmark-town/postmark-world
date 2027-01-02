// room-inventory-first-entry.test.mjs — POS-2179: a room's "what is in here" is whole once the page holds what
// it draws from, and never stays short on screen after that.
//
//   run-heavy node --test tools/room-inventory-first-entry.test.mjs
//
// THE REPORT (leo-hart, 1 January, signed in, same page, no reload): "The first two times I went in, 'What is in
// here' listed only the Kitchen Shelf. From the third time on it listed the Kitchen Window too. I hadn't moved."
//
// THE ORDER THIS GUARDS, found at source and shown on the real page (it is one supported order, not a proof of
// Leo's own trigger). On the resident path a room is composed from the page's index: the read's records plus the
// household's own rows (composeInterior → investigate over worldForRoom(world, allMarks())), and investigate admits
// a child by GEOMETRY, so a thing needs its extent. The town's record arrives later and once (loadTownHouses, after
// the first read), and fillOwnFromTown can give an own row the fields TOWN_FILL_FIELDS names (at, extent,
// placementParent among them), which is what makes it furniture. When that record landed, the page only repainted
// the old radial (drawOverlay(lastRadial)); it did not compose the room again. A room entered before the record
// landed kept "what is in here — 1", list and floor, under a window the index now placed in it, until the next
// entry. Now an open room is composed again when the record lands, and the crossing's own "You're inside. Loading
// the room…" line stays while the record is still arriving (crossingSettled).
//
// No indoor read is added (the room still draws from what the page holds, R15), no admission rule changes, and no
// new words: the loading line is the one the crossing already shows.
//
// Every world here is synthetic. Nothing reads a record.

import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { townRegionMarks } from "../spectator/viewer.mjs";
import { machinePage, readsSettled } from "./page-machine.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(join(ROOT, "spectator", "viewer.mjs"), "utf8");

// ── THE INVENTED KITCHEN ───────────────────────────────────────────────────
const HANDLE = "rig-cook";
const TOWN = { x: 0, y: 0 };
const SPOT = { x: 200, y: 100 };
const REGION = { id: "rig-town/the-town-centre", kind: "sited", tier: "constitution", by: "rig-town", at: TOWN, extent: { w: 1400, h: 1400 }, body: "a synthetic region",
  points: [{ x: -700, y: -700 }, { x: 700, y: -700 }, { x: 700, y: 700 }, { x: -700, y: 700 }] };
const FRAME = { id: "rig-town/let-there-be-light", kind: "sited", tier: "constitution", by: "rig-town", at: TOWN, extent: { w: 40000, h: 40000 }, body: "the world frame" };
const HOUSE = { id: `${HANDLE}/the-house`, kind: "parcel", tier: "home", by: HANDLE, household: HANDLE, at: SPOT, extent: { w: 30, h: 30 }, body: "the cook's plot" };
const KITCHEN = { id: `${HANDLE}/the-kitchen`, kind: "sited", tier: "home", by: HANDLE, household: HANDLE, at: SPOT, extent: { w: 5, h: 5 }, body: "The kitchen: soup's on." };
// the two contents, placed as leo-hart's are (a shelf beside the centre, a window off it, both things that hold)
const SHELF = { id: `${HANDLE}/the-kitchen-shelf`, kind: "thing", tier: "home", by: HANDLE, household: HANDLE, at: { x: 201, y: 100 }, extent: { w: 2, h: 1 }, body: "The kitchen shelf.", holder: true };
const WINDOW = { id: `${HANDLE}/the-kitchen-window`, kind: "thing", tier: "home", by: HANDLE, household: HANDLE, at: { x: 201.7, y: 98.7 }, extent: { w: 1.6, h: 1.6 }, body: "The kitchen window.", holder: true };
const MARKS = [FRAME, REGION, HOUSE, KITCHEN, SHELF, WINDOW];
// eleven jars on the floor, for the budget case: with the shelf and the window, thirteen things, one past the room
// answer's budget (the engine's context_budget, 12)
const jar = (i, at) => ({ id: `${HANDLE}/the-jar-${String(i + 1).padStart(2, "0")}`, kind: "thing", tier: "home", by: HANDLE, household: HANDLE,
  at, extent: { w: 0.4, h: 0.4 }, body: `Jar ${i + 1}.` });
const JARS = Array.from({ length: 11 }, (_, i) => jar(i, { x: 198.6 + (i % 4) * 0.9, y: 101 + Math.floor(i / 4) * 0.5 }));
// POS-2191: seven jars more, in the kitchen's lower rows, for the page's own forty: with the shelf and the window, twenty
// things, eight past the engine's twelve and all within forty
const MORE_JARS = Array.from({ length: 7 }, (_, k) => jar(11 + k, { x: 198.6 + (k % 4) * 0.9, y: 98.2 + Math.floor(k / 4) * 0.5 }));
const jarsOf = (jars, many) => (jars ? (many ? [...JARS, ...MORE_JARS] : JARS) : []);
/** the room answer's order (world-verbs investigate): nearest the room's centre first, then by id */
const nearestFirst = (things) => [...things].sort((a, b) => Math.hypot(a.at.x - SPOT.x, a.at.y - SPOT.y) - Math.hypot(b.at.x - SPOT.x, b.at.y - SPOT.y) || a.id.localeCompare(b.id));
const ROOM_ANSWER_BUDGET = 12;   // the engine's context_budget: what an office answers without the page's word
const PAGE_BUDGET = 40;          // the page's INTERIOR_BUDGET, the most an office that knows the word names (office #1864)
const FOLD = { tick: 0, dials: {}, marks: MARKS, parcels: [{ id: HOUSE.id, household: HANDLE, at: HOUSE.at, extent: HOUSE.extent }], determined: {}, vague: [], rivalries: [], portfolios: {}, terrain_weight: {}, errors: [] };
const SKELETON = { _grid: { cell_m: 1, scale: "5 m per atlas px", origin: "synthetic" }, elevation: { fog_ceiling_m: 22, quay_m: 5 },
  light: { dawn_pole_m: { x: 5075, y: 450 }, dark_pole_m: { x: -1900, y: 2150 } }, features: [], far_features: [], physics_registry: {} };

// The read, as the office's 1.0 apex answers it: records only for what its field of view names (world.mjs
// markRecords(objects)). It names the house, the kitchen and the shelf; the window is not among its objects.
const FOV = [HOUSE, KITCHEN, SHELF];
const rowOf = (m) => ({ id: m.id, at: m.at, kind: m.kind, tier: m.tier, distance_m: Math.round(Math.hypot(m.at.x - SPOT.x, m.at.y - SPOT.y)), bearing: "N" });
// `withWindow`: the read's field of view names the window too (the office's live answer once it does).
// `thinRecord`: the read's records also carry the window as a thin record, with no place (no `at`, no extent), so the
// page's index holds a row for it that cannot be placed.
const readFor = (withWindow = false, thinRecord = false) => {
  const fov = withWindow ? [...FOV, WINDOW] : FOV;
  const thin = thinRecord && !withWindow ? [{ id: WINDOW.id, kind: WINDOW.kind, tier: WINDOW.tier, by: WINDOW.by, body: WINDOW.body }] : [];
  return { handle: HANDLE, standpoint: { ...SPOT, stance: "embodied" }, within: [], nearby: fov.map(rowOf),
    records: Object.fromEntries([...townRegionMarks(MARKS), ...fov, ...thin].map((m) => [m.id, m])), telling: "The kitchen is warm.", present: { residents: [] },
    actions: [{ action: "enter" }, { action: "exit" }] };
};
const READ = readFor(false);
// The household's own rows (/world/my-marks). With `thinWindow` the window's row is placed but carries no extent:
// the field the town's record fills (TOWN_FILL_FIELDS), so until that record lands the window is not furniture.
const mineRow = (m) => ({ id: m.id, kind: m.kind, body: m.body, at: m.at, extent: m.extent, stamps: 0, weight: 0 });
const ownRows = (thinWindow, jars = null, manyJars = false) => [HOUSE, KITCHEN, SHELF, WINDOW, ...jarsOf(jars, manyJars)].map((m) => {
  const row = mineRow(m);
  if (thinWindow && m.id === WINDOW.id) delete row.extent;
  if (jars === "thin" && m.id.includes("/the-jar-")) delete row.extent;
  return row;
});
const ledger = (acts) => "# crossings\n\n" + acts.map(([n, act]) => `- 2026-08-20T0${n}:00:00.000Z · ${HANDLE} · ${act} ${KITCHEN.id} · at 13${n}.0000${act === "enters" ? " · word neutral" : ""}\n`).join("");

// ── THE RIG (the page server over a synthetic WORLD_DIR, a stub office, a stub atlas; as exit-drops-interior) ──
const CLEANUP = [];
after(() => { for (const stop of CLEANUP.reverse()) { try { stop(); } catch { /* already gone */ } } });
const freePort = () => new Promise((resolve, reject) => {
  const probe = createServer();
  probe.on("error", reject);
  probe.listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});

/** `thinWindow`: the window's own row carries no extent. `townHasWindow`: the town's record holds the window (false:
 *  a record printed before it, so no fill can place it). `roomAnswer`: the office answers the room's own close look
 *  (/world/investigate, the engine's investigate shape: children as childRow, no extent) with both things; otherwise
 *  that door bounces, as an office that cannot open the room would.
 *  THE FRONT DOOR (`frontDoor`), as the office's deploy keeps its hot World reads: the first answer at an address is
 *  kept, and a later request at that same address is handed the kept answer, however old (past its short window the
 *  real one hands the old answer to the first asker while it fetches again). `seedOld`: an address the page has asked
 *  before (one without a fresh `after=`, the same at every load) already holds an older answer, the sparse one.
 *  `liveWindow`: when the office's live answer names the window: "always", "never", or "afterEnter" (from the first
 *  accepted enter on). */
/** `manyJars`: the seven jars more (twenty things). `officeBudget`: the office knows the page's `budget` word (office #1864:
 *  a whole number from 1, at most forty); without it the word is ignored and the engine's twelve answer, as an office
 *  before #1864 does. */
async function bootRig({ thinWindow, townHasWindow = true, roomAnswer = false, frontDoor = false, seedOld = false, liveWindow = "never", jars = null, readWindowThin = false, manyJars = false, officeBudget = false }) {
  const dir = mkdtempSync(join(tmpdir(), "pos2179-kitchen-"));
  CLEANUP.push(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "world-state.json"), JSON.stringify(townHasWindow ? FOLD : { ...FOLD, marks: MARKS.filter((m) => m.id !== WINDOW.id) }));
  writeFileSync(join(dir, "skeleton.json"), JSON.stringify(SKELETON));
  writeFileSync(join(dir, "walk-ledger.md"), "# walks\n\nsynthetic: nobody has walked in the rig\n");
  writeFileSync(join(dir, "enter-exit-ledger.md"), ledger([]));
  const acts = [];
  const kept = new Map();   // the front door's copies, by the whole address
  const door = {
    asked: [],
    investigated: [],   // every close look the page asked: [mark, handle]
    reads: [],          // every resident read: { address, kept } (kept: the front door handed its kept answer)
    windowLive: liveWindow === "always",
    cross(act) { acts.push([acts.length + 1, act]); writeFileSync(join(dir, "enter-exit-ledger.md"), ledger(acts)); },
  };
  const officePort = await freePort();
  const office = createHttp((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${officePort}`);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    const send = (b, status = 200) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
    if (url.pathname === "/ops/whoami") return send({ principal: "rig", handles: [HANDLE] });
    if (url.pathname === "/world/my-marks") {
      const published = ownRows(thinWindow, jars, manyJars);
      return send({ drafts: [], docket: [], published, backed: [], counts: { drafts: 0, docket: 0, published: published.length, backed: 0 }, complete: true });
    }
    if (url.pathname === "/world/apex" && req.method === "GET") {
      const address = url.pathname + url.search;
      const telling = url.searchParams.get("telling") === "true";
      if (frontDoor && kept.has(address)) { if (telling) door.reads.push({ address, kept: true }); return send(kept.get(address)); }
      const answer = seedOld && telling && !url.searchParams.has("after") ? readFor(false) : readFor(door.windowLive, readWindowThin);
      if (frontDoor) kept.set(address, answer);
      if (telling) door.reads.push({ address, kept: false });
      return send(answer);
    }
    if (url.pathname === "/world/investigate") {
      door.investigated.push([url.searchParams.get("mark"), url.searchParams.get("handle"), url.searchParams.get("budget")]);
      if (!roomAnswer || url.searchParams.get("mark") !== KITCHEN.id) return send({ error: "bounce", defect: "the rig's office opens only the kitchen, and only when asked to" }, 422);
      const childRow = (m) => ({ id: m.id, kind: m.kind, at: m.at, weight: 0, stamps: 0, body: m.body });
      // nearest first, cut at the budget, and the cut said in `more` (world-verbs investigate)
      const all = nearestFirst([SHELF, WINDOW, ...jarsOf(jars, manyJars)]);
      // the office's word (office #1864 § investigateBudget): a whole number from 1, at most forty; anything else is no word
      const word = Number(url.searchParams.get("budget"));
      const budget = officeBudget && Number.isInteger(word) && word >= 1 ? Math.min(word, PAGE_BUDGET) : ROOM_ANSWER_BUDGET;
      const shown = all.slice(0, budget);
      return send({ id: KITCHEN.id, kind: KITCHEN.kind, household: HANDLE, at: KITCHEN.at, extent: KITCHEN.extent, body: KITCHEN.body,
        predicates: [], children: shown.map(childRow), parents: [{ id: HOUSE.id, kind: HOUSE.kind }], alongside: [],
        more: { predicates: 0, children: all.length - shown.length } });
    }
    if (url.pathname === "/world/apex" && req.method === "POST") {
      let raw = "";
      req.on("data", (c) => { raw += c; });
      req.on("end", () => {
        let body = {};
        try { body = JSON.parse(raw); } catch { /* an unreadable act is an empty one */ }
        door.asked.push(body.do);
        if (body.do === "enter") { door.cross("enters"); if (liveWindow === "afterEnter") door.windowLive = true; return send({ did: "enter", within: [KITCHEN.id], result: { entered: KITCHEN.id } }); }
        if (body.do === "exit") { door.cross("exits"); return send({ did: "exit", within: [], result: { exited: KITCHEN.id } }); }
        send({ error: "bounce", defect: "the rig's office takes only an enter or an exit" }, 422);
      });
      return;
    }
    send({ error: "bounce", defect: "no such door in the rig" }, 404);
  });
  await new Promise((resolve) => office.listen(officePort, "127.0.0.1", resolve));
  CLEANUP.push(() => office.close());

  const atlasPort = await freePort();
  const SHEET = '<!doctype html><html><body><svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400"><rect x="0" y="0" width="1500" height="2400" fill="#101418"/></svg></body></html>';
  const atlas = createHttp((req, res) => {
    if (req.url.startsWith("/atlas/")) { res.writeHead(200, { "content-type": "text/html" }); return res.end(SHEET); }
    res.writeHead(404); res.end("");
  });
  await new Promise((resolve) => atlas.listen(atlasPort, "127.0.0.1", resolve));
  CLEANUP.push(() => atlas.close());

  const port = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: `http://127.0.0.1:${atlasPort}`, WORLD_DIR: dir }, stdio: ["ignore", "pipe", "pipe"],
  });
  CLEANUP.push(() => proc.kill());
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the rig did not announce itself in 30s")), 30_000);
    proc.stdout.on("data", (b) => { if (String(b).includes(`localhost:${port}`)) { clearTimeout(timer); resolve(); } });
    proc.on("exit", (code) => { clearTimeout(timer); reject(new Error(`the rig exited ${code} before serving`)); });
  });
  return { port, officePort, door };
}

let browser = null;
before(async () => {
  try { browser = await (await import("playwright")).chromium.launch(); CLEANUP.push(() => browser.close()); } catch { browser = null; }
});
const SKIP = "NO PLAYWRIGHT: whether a room entered before the town's record lands is composed again is unguarded on this machine";

/** The reader signed in as the Site signs them in (WorldSignIn stores pm_key before the viewer boots). `holdTown`
 *  keeps the page's one fetch of the town's record (loadTownHouses) waiting until `release()`. */
async function openPage(rig, { holdTown = false } = {}) {
  const page = await machinePage(browser, { viewport: { width: 1500, height: 950 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  let release = () => {};
  const town = { asked: 0, served: 0 };
  if (holdTown) {
    const held = new Promise((resolve) => { release = resolve; });
    await page.route("**/WORLD/world-state.json*", async (route) => { town.asked += 1; await held; town.served += 1; await route.continue(); });
  }
  await page.addInitScript((base) => { try { localStorage.setItem("pm.office.base", base); localStorage.setItem("pm_key", "rig-key-not-a-secret"); localStorage.setItem("pm.world.act_as", "rig-cook"); } catch {} },
    `http://127.0.0.1:${rig.officePort}`);
  await page.goto(`http://localhost:${rig.port}/`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector(".wv-telling-pane", { state: "attached", timeout: 90_000 });
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el && el.offsetParent) el.click(); });
  return { page, errors, town, release: () => release() };
}
/** The page's own enter: the kitchen's "enter" button, pressed as a reader presses it. */
async function enter(page) {
  const sel = `button.wv-enter[data-enter="${KITCHEN.id}"]`;
  await page.waitForSelector(sel, { state: "attached", timeout: 60_000 });
  await page.evaluate((s) => document.querySelector(s).click(), sel);
  await page.waitForFunction(() => !!document.querySelector(".wv-minimap.is-scene-mark"), null, { timeout: 60_000 });
}
/** What the room says it holds (the telling's list) and what its floor draws. */
const room = (page) => page.evaluate(() => {
  const pane = document.querySelector(".wv-telling-pane") ?? document;
  return {
    label: [...pane.querySelectorAll(".wv-section-lbl")].map((e) => e.textContent.trim()).find((t) => t.startsWith("what is in here")) ?? null,
    listed: [...new Set([...pane.querySelectorAll(".wv-cards [data-id]")].map((e) => e.dataset.id))].sort(),
    floor: [...new Set([...document.querySelectorAll("#wv-overlay [data-id]")].map((e) => e.dataset.id))].sort(),
  };
});
const waitForListed = (page, n) => page.waitForFunction((want) => {
  const pane = document.querySelector(".wv-telling-pane") ?? document;
  return new Set([...pane.querySelectorAll(".wv-cards [data-id]")].map((e) => e.dataset.id)).size === want;
}, n, { timeout: 30_000 });

test("THE INVENTED KITCHEN IS WHOLE: both contents stand inside it, and the read names only the shelf", () => {
  assert.deepEqual(Object.keys(READ.records).filter((id) => id.startsWith(`${HANDLE}/the-kitchen-`)), [SHELF.id], "the window is not in the read");
  assert.equal(ownRows(true).find((r) => r.id === WINDOW.id).extent, undefined, "the thin own row carries no extent");
  assert.deepEqual(ownRows(false).find((r) => r.id === WINDOW.id).extent, WINDOW.extent);
});

test("THE RECORD LANDS AFTER THE FIRST ENTRY: the open room lists and draws both things, with nothing pressed", async (t) => {
  if (!browser) return t.skip(SKIP);
  const rig = await bootRig({ thinWindow: true });
  const { page, errors, town, release } = await openPage(rig, { holdTown: true });
  try {
    await enter(page);
    // not readsSettled: it waits on every read the page has out, the held record among them
    await waitForListed(page, 1);
    const held = await room(page);
    // THE PARTIAL INPUT IS REAL (the falsifier: a pass only because everything was in hand before entry): the record
    // was asked for and is still held, and the room composed from what the page held shows the shelf alone
    assert.equal(town.asked, 1, "the page asked for the town's record once");
    assert.equal(town.served, 0, "and it is still held");
    assert.deepEqual(held.listed, [SHELF.id], "before the record, the window's own row is not furniture");
    release();
    // ⚑ THE FLIP: drop the recompose after loadTownHouses in the read handler → the open room stays
    //   "what is in here — 1" (list and floor) until the next entry, and this times out
    await waitForListed(page, 2);
    const landed = await room(page);
    assert.equal(town.served, 1, "the record landed");
    assert.deepEqual(landed.listed, [SHELF.id, WINDOW.id], "the open room lists both, nothing pressed");
    assert.equal(landed.label, "what is in here — 2");
    assert.ok(landed.floor.includes(WINDOW.id) && landed.floor.includes(SHELF.id), `the floor draws both: ${landed.floor}`);
    assert.deepEqual(rig.door.asked, ["enter"], "one press, no reload, no second entry");
    assert.deepEqual(errors, [], "no page error");
  } finally { await page.close().catch(() => {}); }
});

// LEO'S SECOND REPORT (the live recurrence): "in the kitchen's own answer, Shelf yes and Window yes, every time I
// looked, even while the page showed only the Shelf. The bigger answer that comes when I step outside was the one
// that changed". The room's list followed the outdoor read's index, not the room's own answer. Here the room answer
// is complete, the outdoor read names the shelf alone, and nothing else places the window (its own row has no extent
// and the town's record predates it), so only the room's own answer can put it on the list.
// Two ways the index can hold the window unusably: its own row without an extent, or a row without a place at all
// (a thin record). The second is the one where resolving the answer's child to the index's row must keep the answer's
// own `at` (⚑ THE FLIP for it: push `byId.get(c.id) ?? c` as it stood → the unplaced row is pushed, interiorFurniture
// drops it, and the list stays "— 1").
for (const [variant, extra] of [
  ["its own row has no extent", {}],
  ["the index holds it with no place", { readWindowThin: true }],
]) test(`THE ROOM'S OWN ANSWER NAMES BOTH, THE OUTDOOR READ ONLY THE SHELF (${variant}): the first entry lists both, and so does the next`, async (t) => {
  if (!browser) return t.skip(SKIP);
  const rig = await bootRig({ thinWindow: true, townHasWindow: false, roomAnswer: true, ...extra });
  const { page, errors } = await openPage(rig);
  try {
    await readsSettled(page);
    await enter(page);
    // ⚑ THE FLIP: drop the roomAnswer children from composeInterior → the list stays "what is in here — 1" on every
    //   entry (the outdoor read never names the window), and this times out
    await waitForListed(page, 2);
    const first = await room(page);
    assert.deepEqual(first.listed, [SHELF.id, WINDOW.id], "the first entry lists both");
    assert.equal(first.label, "what is in here — 2");
    assert.ok(rig.door.investigated.some(([mark, handle]) => mark === KITCHEN.id && handle === HANDLE), `the room's own answer was asked as the reader: ${JSON.stringify(rig.door.investigated)}`);
    await page.click(".wv-int-exit-btn", { timeout: 60_000 });
    await page.waitForFunction(() => !document.querySelector(".wv-minimap.is-scene-mark"), null, { timeout: 60_000 });
    await readsSettled(page);
    await enter(page);
    await waitForListed(page, 2);
    assert.deepEqual((await room(page)).listed, [SHELF.id, WINDOW.id], "and the next entry, the same");
    assert.deepEqual(rig.door.asked, ["enter", "exit", "enter"], "two entries, no reload");
    assert.deepEqual(errors, [], "no page error");
  } finally { await page.close().catch(() => {}); }
});

// THE CAUSE ON THE LIVE TOWN (the office's server log, read by time, size and the cache's own word): the read on
// stepping outside was an OLDER answer handed out again by the front door's cache, not a narrower sight. The page
// asked the same address every time (handle, crossing, telling), so an answer kept from before the load or the act
// fitted it. Here the room's own answer is off and nothing else places the window, so only the read can: these two
// hold the read's address, not the room's answer.
test("THE FRONT DOOR KEEPS AN OLDER ANSWER AT THE READ'S ADDRESS: a freshly loaded page reads past it, and its first entry lists both", async (t) => {
  if (!browser) return t.skip(SKIP);
  const rig = await bootRig({ thinWindow: true, townHasWindow: false, frontDoor: true, seedOld: true, liveWindow: "always" });
  const { page, errors } = await openPage(rig);
  try {
    await readsSettled(page);
    await enter(page);
    // ⚑ THE FLIP: drop readAddress from loadResidentRead → the read asks the address used before, the front door hands
    //   it the older sparse answer, and the first entry stays "what is in here — 1"
    await waitForListed(page, 2);
    assert.deepEqual((await room(page)).listed, [SHELF.id, WINDOW.id]);
    assert.ok(rig.door.reads.length >= 1 && rig.door.reads.every((r) => /[?&]after=/.test(r.address)), `every read asked this load's own address: ${JSON.stringify(rig.door.reads)}`);
    assert.deepEqual(errors, [], "no page error");
  } finally { await page.close().catch(() => {}); }
});

test("AFTER YOUR OWN ACT THE READ ASKS A NEW ADDRESS: the front door's copy from before the act never comes back", async (t) => {
  if (!browser) return t.skip(SKIP);
  // the office's live answer names the window from the first accepted enter on; the load's read, rightly, does not
  const rig = await bootRig({ thinWindow: true, townHasWindow: false, frontDoor: true, liveWindow: "afterEnter" });
  const { page, errors } = await openPage(rig);
  try {
    await readsSettled(page);
    await enter(page);
    await waitForListed(page, 1);
    assert.deepEqual((await room(page)).listed, [SHELF.id], "the first entry draws from the load's read, which was true then");
    await page.click(".wv-int-exit-btn", { timeout: 60_000 });
    await page.waitForFunction(() => !document.querySelector(".wv-minimap.is-scene-mark"), null, { timeout: 60_000 });
    await readsSettled(page);
    await enter(page);
    // ⚑ THE FLIP: drop the generation bump from actAnswered → the read after the exit asks the load's address, gets the
    //   kept answer from before the enter, and the second entry stays "— 1"
    await waitForListed(page, 2);
    assert.deepEqual((await room(page)).listed, [SHELF.id, WINDOW.id], "the second entry lists both");
    const addresses = rig.door.reads.map((r) => r.address);
    assert.ok(new Set(addresses).size >= 2, `the read after the acts asked a new address: ${JSON.stringify(rig.door.reads)}`);
    assert.ok(rig.door.reads.every((r) => !r.kept), `no read was handed a copy kept from before an act: ${JSON.stringify(rig.door.reads)}`);
    assert.deepEqual(rig.door.asked, ["enter", "exit", "enter"]);
    assert.deepEqual(errors, [], "no page error");
  } finally { await page.close().catch(() => {}); }
});

// THE ROOM ANSWER'S BUDGET. The engine's investigate names at most context_budget (12) children, nearest first, and
// says what it cut in `more.children`. The page asks its room answer for its own INTERIOR_BUDGET, forty (POS-2191), and
// an office that knows the word (office #1864) names up to forty; the door takes no offset. An office that does not know
// the word yet ignores it and answers its twelve (Alance, 1 January: "should the page ever ask an Office that doesn't know
// the number yet, it gets today's twelve, no error"). A thing past the answer's cut that the index does not place cannot
// come from that answer, so the list must not read as the whole room: it says so in the close look's own words.
const heldBackLine = (page) => page.evaluate(() => document.querySelector(".wv-telling-pane .wv-int-held-back")?.textContent ?? null);
const askedBudgets = (rig) => rig.door.investigated.filter(([mark, handle]) => mark === KITCHEN.id && handle === HANDLE).map(([, , budget]) => budget);
test("AN OFFICE THAT DOES NOT KNOW THE WORD: the page asks for forty, is answered twelve with no error, and says more is held back", async (t) => {
  if (!browser) return t.skip(SKIP);
  // thirteen things; only the room's answer can place any but the shelf, and it names twelve, with `more.children: 1`
  const rig = await bootRig({ thinWindow: true, townHasWindow: false, roomAnswer: true, jars: "thin" });
  const { page, errors } = await openPage(rig);
  try {
    await readsSettled(page);
    await enter(page);
    await waitForListed(page, ROOM_ANSWER_BUDGET);
    await readsSettled(page);
    const r = await room(page);
    assert.ok(askedBudgets(rig).length && askedBudgets(rig).every((b) => b === String(PAGE_BUDGET)), `the room's answer was asked for the page's forty: ${JSON.stringify(rig.door.investigated)}`);
    assert.equal(r.listed.length, ROOM_ANSWER_BUDGET, "what the answer named: the older office's twelve");
    assert.equal(r.label, `what is in here — ${ROOM_ANSWER_BUDGET}`);
    // ⚑ THE FLIP: drop `heldBack` from composeInterior → twelve of thirteen read as the whole room, and this reds
    assert.equal(await heldBackLine(page), "…and more the eye holds back — investigate deeper.", "the list does not claim to be the whole room");
    assert.deepEqual(errors, [], "no page error");
  } finally { await page.close().catch(() => {}); }
});

test("AN OFFICE THAT KNOWS THE WORD (POS-2191): a room of twenty the index cannot place is listed whole from its own answer, the 13th and the 20th among them", async (t) => {
  if (!browser) return t.skip(SKIP);
  // twenty things; only the room's answer can place any but the shelf; asked for forty, it names all twenty, `more.children: 0`
  const rig = await bootRig({ thinWindow: true, townHasWindow: false, roomAnswer: true, jars: "thin", manyJars: true, officeBudget: true });
  const { page, errors } = await openPage(rig);
  const all = nearestFirst([SHELF, WINDOW, ...JARS, ...MORE_JARS]);
  assert.equal(all.length, 20);
  try {
    await readsSettled(page);
    await enter(page);
    // ⚑ THE FLIP: drop `&budget=${INTERIOR_BUDGET}` from roomAnswer's request → the office answers twelve, and this reds
    await waitForListed(page, all.length);
    await readsSettled(page);
    const r = await room(page);
    assert.deepEqual(askedBudgets(rig).filter((b) => b !== String(PAGE_BUDGET)), [], `every ask of the room's answer carried the page's forty: ${JSON.stringify(rig.door.investigated)}`);
    assert.equal(r.label, `what is in here — ${all.length}`);
    assert.deepEqual(r.listed, all.map((m) => m.id).sort(), "the whole room, from its own answer");
    assert.ok(r.listed.includes(all[12].id) && r.listed.includes(all[19].id), "the 13th and the 20th (the last), past the engine's twelve");
    assert.equal(await heldBackLine(page), null, "a whole list is not told it is held back");
    assert.deepEqual(errors, [], "no page error");
  } finally { await page.close().catch(() => {}); }
});

test("THE SAME CUT ANSWER, BUT THE INDEX PLACES ALL THIRTEEN: the list is whole, and says nothing is held back", async (t) => {
  if (!browser) return t.skip(SKIP);
  const rig = await bootRig({ thinWindow: false, townHasWindow: true, roomAnswer: true, jars: "placed" });
  const { page, errors } = await openPage(rig);
  try {
    await readsSettled(page);
    await enter(page);
    await waitForListed(page, 13);
    await readsSettled(page);
    assert.equal((await room(page)).label, "what is in here — 13");
    assert.equal(await heldBackLine(page), null, "a whole list is not told it is held back");
    assert.deepEqual(errors, [], "no page error");
  } finally { await page.close().catch(() => {}); }
});

test("THE CONTROL: with everything in hand before entry, the first entry lists both, and so does the next", async (t) => {
  if (!browser) return t.skip(SKIP);
  const rig = await bootRig({ thinWindow: false });
  const { page, errors } = await openPage(rig);
  try {
    await readsSettled(page);
    await enter(page);
    await readsSettled(page);
    assert.deepEqual((await room(page)).listed, [SHELF.id, WINDOW.id], "first entry");
    await page.click(".wv-int-exit-btn", { timeout: 60_000 });
    await page.waitForFunction(() => !document.querySelector(".wv-minimap.is-scene-mark"), null, { timeout: 60_000 });
    await readsSettled(page);
    await enter(page);
    await readsSettled(page);
    assert.deepEqual((await room(page)).listed, [SHELF.id, WINDOW.id], "second entry");
    assert.deepEqual(rig.door.asked, ["enter", "exit", "enter"]);
    assert.deepEqual(errors, [], "no page error");
  } finally { await page.close().catch(() => {}); }
});

test("[pin] the two seams: the read's record load composes an open room again, and the loading line waits for the record", () => {
  // the read handler: the town's record, once, and an open room composed again when it lands
  assert.match(SOURCE, /loadTownHouses\(\)\?\.then\(\(\) => \{ if \(interiorByKey\.has\(standpointKey\(\)\)\) renderCurrent\(\); \}\);/);
  // crossingSettled: "You're inside. Loading the room…" stays while the record is still landing
  const settled = SOURCE.slice(SOURCE.indexOf("async function crossingSettled(press)"), SOURCE.indexOf("async function loadEnterExitLedger("));
  assert.match(settled, /if \(onResidentPath\(\) && townHousesPending\) \{ try \{ await townHousesPending; \} catch \{/);
  assert.ok(settled.indexOf("await townHousesPending") < settled.indexOf('#wv-crossing-working")?.remove()'), "the wait comes before the line is removed");
  // the room's own answer: asked by the reader's handle, added to the index's children, never under the lens
  assert.match(SOURCE, /fetch\(readAddress\(officeUrl\(`\/world\/investigate\?mark=\$\{encodeURIComponent\(roomId\)\}&handle=\$\{encodeURIComponent\(handle\)\}&budget=\$\{INTERIOR_BUDGET\}`\)\)/);
  // the reads' generation: this load's nonce and the act count make the address; the read key carries it; an older
  // generation never lays the index; every answered act moves it on
  assert.match(SOURCE, /const readAddress = \(url\) => perActAddress\(url, `\$\{perActNonce\}\.g\$\{readGeneration\}`\);/);
  assert.match(SOURCE, /const p = fetch\(readAddress\(url\), \{ headers: authHeaders\(\), credentials: "same-origin" \}\)/);
  assert.match(SOURCE, /\$\{state\.outsider \? "#" \+ OUTSIDER_LENS : ""\}#g\$\{readGeneration\}`;/);
  assert.match(SOURCE, /if \(askedGeneration === readGeneration && readStillWanted\(/);
  assert.match(SOURCE, /if \(raw\.error !== "bounce"\) \{ readGeneration \+= 1; forgetCloseLooks\(\);/);
  // the room's answer is this office's, reader's, crossing's and generation's
  assert.match(SOURCE, /const k = `\$\{officeBase\(\)\}\|\$\{handle\}\|\$\{state\.crossing\}\|g\$\{readGeneration\}\|\$\{roomId\}`;/);
  assert.match(SOURCE, /const own = onResidentPath\(\) && !state\.outsider \? roomAnswer\(roomId\) : null;/);
  assert.match(SOURCE, /if \(!isMark\(c\) \|\| !c\.at \|\| children\.some\(\(k\) => k\.id === c\.id\)\) continue;/);
  assert.match(SOURCE, /children\.push\(held \? \{ \.\.\.held, \.\.\.\(held\.at \? \{\} : \{ at: c\.at \}\) \} : \{ \.\.\.c \}\);/, "an index row without a place keeps the answer's `at`");
  assert.match(settled, /if \(onResidentPath\(\) && roomAnswerPending\) \{ try \{ await roomAnswerPending; \}/);
  // and no eyes indoors: the interior still returns before the read branch (R15)
  assert.match(SOURCE, /if \(insideOf\) \{\n\s*const interior = composeInterior\(box, insideOf, key\);\n\s*if \(interior\) return interior\.radial;/);
});
