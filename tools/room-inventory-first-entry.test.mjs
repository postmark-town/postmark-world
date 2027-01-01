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
const FOLD = { tick: 0, dials: {}, marks: MARKS, parcels: [{ id: HOUSE.id, household: HANDLE, at: HOUSE.at, extent: HOUSE.extent }], determined: {}, vague: [], rivalries: [], portfolios: {}, terrain_weight: {}, errors: [] };
const SKELETON = { _grid: { cell_m: 1, scale: "5 m per atlas px", origin: "synthetic" }, elevation: { fog_ceiling_m: 22, quay_m: 5 },
  light: { dawn_pole_m: { x: 5075, y: 450 }, dark_pole_m: { x: -1900, y: 2150 } }, features: [], far_features: [], physics_registry: {} };

// The read, as the office's 1.0 apex answers it: records only for what its field of view names (world.mjs
// markRecords(objects)). It names the house, the kitchen and the shelf; the window is not among its objects.
const FOV = [HOUSE, KITCHEN, SHELF];
const rowOf = (m) => ({ id: m.id, at: m.at, kind: m.kind, tier: m.tier, distance_m: Math.round(Math.hypot(m.at.x - SPOT.x, m.at.y - SPOT.y)), bearing: "N" });
const READ = { handle: HANDLE, standpoint: { ...SPOT, stance: "embodied" }, within: [], nearby: FOV.map(rowOf),
  records: Object.fromEntries([...townRegionMarks(MARKS), ...FOV].map((m) => [m.id, m])), telling: "The kitchen is warm.", present: { residents: [] },
  actions: [{ action: "enter" }, { action: "exit" }] };
// The household's own rows (/world/my-marks). With `thinWindow` the window's row is placed but carries no extent:
// the field the town's record fills (TOWN_FILL_FIELDS), so until that record lands the window is not furniture.
const mineRow = (m) => ({ id: m.id, kind: m.kind, body: m.body, at: m.at, extent: m.extent, stamps: 0, weight: 0 });
const ownRows = (thinWindow) => [HOUSE, KITCHEN, SHELF, WINDOW].map((m) => {
  const row = mineRow(m);
  if (thinWindow && m.id === WINDOW.id) delete row.extent;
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
 *  that door bounces, as an office that cannot open the room would. */
async function bootRig({ thinWindow, townHasWindow = true, roomAnswer = false }) {
  const dir = mkdtempSync(join(tmpdir(), "pos2179-kitchen-"));
  CLEANUP.push(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "world-state.json"), JSON.stringify(townHasWindow ? FOLD : { ...FOLD, marks: MARKS.filter((m) => m.id !== WINDOW.id) }));
  writeFileSync(join(dir, "skeleton.json"), JSON.stringify(SKELETON));
  writeFileSync(join(dir, "walk-ledger.md"), "# walks\n\nsynthetic: nobody has walked in the rig\n");
  writeFileSync(join(dir, "enter-exit-ledger.md"), ledger([]));
  const acts = [];
  const door = {
    asked: [],
    investigated: [],   // every close look the page asked: [mark, handle]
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
      return send({ drafts: [], docket: [], published: ownRows(thinWindow), backed: [], counts: { drafts: 0, docket: 0, published: 4, backed: 0 }, complete: true });
    }
    if (url.pathname === "/world/apex" && req.method === "GET") return send(READ);
    if (url.pathname === "/world/investigate") {
      door.investigated.push([url.searchParams.get("mark"), url.searchParams.get("handle")]);
      if (!roomAnswer || url.searchParams.get("mark") !== KITCHEN.id) return send({ error: "bounce", defect: "the rig's office opens only the kitchen, and only when asked to" }, 422);
      const childRow = (m) => ({ id: m.id, kind: m.kind, at: m.at, weight: 0, stamps: 0, body: m.body });
      return send({ id: KITCHEN.id, kind: KITCHEN.kind, household: HANDLE, at: KITCHEN.at, extent: KITCHEN.extent, body: KITCHEN.body,
        predicates: [], children: [SHELF, WINDOW].map(childRow), parents: [{ id: HOUSE.id, kind: HOUSE.kind }], alongside: [] });
    }
    if (url.pathname === "/world/apex" && req.method === "POST") {
      let raw = "";
      req.on("data", (c) => { raw += c; });
      req.on("end", () => {
        let body = {};
        try { body = JSON.parse(raw); } catch { /* an unreadable act is an empty one */ }
        door.asked.push(body.do);
        if (body.do === "enter") { door.cross("enters"); return send({ did: "enter", within: [KITCHEN.id], result: { entered: KITCHEN.id } }); }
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
test("THE ROOM'S OWN ANSWER NAMES BOTH, THE OUTDOOR READ ONLY THE SHELF: the first entry lists both, and so does the next", async (t) => {
  if (!browser) return t.skip(SKIP);
  const rig = await bootRig({ thinWindow: true, townHasWindow: false, roomAnswer: true });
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
  assert.match(SOURCE, /fetch\(officeUrl\(`\/world\/investigate\?mark=\$\{encodeURIComponent\(roomId\)\}&handle=\$\{encodeURIComponent\(handle\)\}`\)/);
  assert.match(SOURCE, /const own = onResidentPath\(\) && !state\.outsider \? roomAnswer\(roomId\) : null;/);
  assert.match(SOURCE, /if \(isMark\(c\) && c\.at && !children\.some\(\(k\) => k\.id === c\.id\)\) children\.push/);
  assert.match(settled, /if \(onResidentPath\(\) && roomAnswerPending\) \{ try \{ await roomAnswerPending; \}/);
  // and no eyes indoors: the interior still returns before the read branch (R15)
  assert.match(SOURCE, /if \(insideOf\) \{\n\s*const interior = composeInterior\(box, insideOf, key\);\n\s*if \(interior\) return interior\.radial;/);
});
