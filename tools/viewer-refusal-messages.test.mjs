// viewer-refusal-messages.test.mjs — POS-2176: two refusals the World page gives, readable where they are said and there until they are read.
//
//   node --test tools/viewer-refusal-messages.test.mjs          (POS2176_SHOTS=<folder> saves the whole-frame pictures)
//
// THE BUG (seen while taking World #647's pictures):
//   STEPPING OUTSIDE, REFUSED. The room card is a nameplate and one small button (spectator/SCENES.md, the room-card row). The door's refusal went
//     inside the button's row, which does not shrink, so the sentence set the row's width: on a phone it ran off the screen and "Nothing was recorded"
//     could not be read; at 1440 it ran out of its card, over the map.
//   "ON THE WAY" WENT AWAY BY ITSELF. When a walk stands and the entry at its end is refused, the page reads the crossings again at once and redraws
//     the card the note was in, taking the note with it. With a quick answer nobody could read it.
//
// THE CLAIMS, each at 390 × 844 (touch) and 1440 × 900 (pointer), on the page's own room card and the page's own mark card, every press the browser's own
// at the centre of what is drawn there (checked), never a dispatched event:
//   1. a refused step outside says the door's whole sentence inside its card: nothing runs past the card, the screen or sideways, the button stays beside
//      the name, and a second refusal replaces the first rather than stacking
//   2. a walk's refused entry says "on the way" with the door's words, and the note is still there after the crossings read that follows at once and
//      after the page's ordinary refresh; it goes when its own close is pressed (pointer or keyboard) and stays gone after a refresh
//   3. moving on takes it away and it does not come back: another mark selected, then a new act at the same door shows only that act's answer
//
// THE CAN-FAIL FLIPS: the old plate (the refusal inside a row that does not shrink) fails claim 1's inside-the-card checks; the old walk (the note put in
// the card and not held) fails claim 2 at the first read after it. Both were run: this file at the base commit, with its pictures as the before set.
//
// THE WORLD IS INVENTED (the exit-drops-interior.test.mjs shape): a synthetic town, an invented room, and a stub office that plays the door. The step
// outside is refused with "Entering and leaving aren't working right now. Nothing was recorded.", the words World #647 gives that refusal on its train,
// staged here as the office's defect (fixture input, not this page's copy). The crossings read is answered at once: nothing is held back.

import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { townRegionMarks } from "../spectator/viewer.mjs";
import { machinePage, readsSettled } from "./page-machine.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = process.env.POS2176_SHOTS ?? null;

// ── THE INVENTED WORLD ─────────────────────────────────────────────────────
const TOWN = { x: 0, y: 0 };
const REGION = { id: "rig-town/the-town-centre", kind: "sited", tier: "constitution", by: "rig-town", at: TOWN, extent: { w: 1400, h: 1400 }, body: "a synthetic region",
  points: [{ x: -700, y: -700 }, { x: 700, y: -700 }, { x: 700, y: 700 }, { x: -700, y: 700 }] };
const FRAME = { id: "rig-town/let-there-be-light", kind: "sited", tier: "constitution", by: "rig-town", at: TOWN, extent: { w: 40000, h: 40000 }, body: "the world frame" };
const STANDPOINT = { x: 200, y: 100 };
const ROOM = { id: "rig-keep/the-long-hall", kind: "sited", tier: "home", by: "rig-keep", at: STANDPOINT, extent: { w: 60, h: 40 }, body: "an invented hall with one door" };
const DOOR = { id: "rig-keep/the-gatehouse", kind: "sited", tier: "home", by: "rig-keep", at: { x: 520, y: -60 }, extent: { w: 30, h: 30 }, body: "an invented gatehouse, a walk away" };
const OTHER = { id: "rig-keep/the-well", kind: "sited", tier: "home", by: "rig-keep", at: { x: -300, y: -200 }, extent: { w: 20, h: 20 }, body: "an invented well" };
const MARKS = [FRAME, REGION, ROOM, DOOR, OTHER];
const FOLD = { tick: 0, dials: {}, marks: MARKS, parcels: [], determined: {}, vague: [], rivalries: [], portfolios: {}, terrain_weight: {}, errors: [] };
const SKELETON = {
  _grid: { cell_m: 1, scale: "5 m per atlas px", origin: "the Origin, synthetic: atlas (485,760)" },
  elevation: { fog_ceiling_m: 22, quay_m: 5 }, light: { dawn_pole_m: { x: 5075, y: 450 }, dark_pole_m: { x: -1900, y: 2150 } },
  features: [], far_features: [], physics_registry: {},
};
const HANDLE = "rig-reader";
const LEDGER_HEAD = "# crossings\n\n";
const ENTERED = `- 2026-08-20T01:00:00.000Z · ${HANDLE} · enters ${ROOM.id} · at 138.0000 · word neutral\n`;
const EXIT_DEFECT = "Entering and leaving aren't working right now. Nothing was recorded.";
const REFUSED_WORDS = "the gatehouse is barred to strangers after dark";
const WALK_REFUSED = {
  handle: HANDLE, from: STANDPOINT, toward: DOOR.at, mark_id: DOOR.id, departed_at_crossing: 1000, leg_m: 340, eta_crossings: 0.003,
  note: "position derives from this record and the clock; you arrive whether or not anyone is watching",
  entry: { queued_for_arrival: false, stop: DOOR.id, eta: 1000.003, refused: REFUSED_WORDS,
    note: "nothing is queued: the mark refuses you as its law stands now. Its own words are above. Nothing has been entered" },
};
const ACTIONS = ["enter", "exit", "walk"].map((a) => ({ action: a, dispatches_to: `world_${a}`, grant: "yours", class: a, blurb: a }));
const rowOf = (m) => ({ id: m.id, at: m.at, kind: m.kind, tier: m.tier, distance_m: Math.round(Math.hypot(m.at.x - STANDPOINT.x, m.at.y - STANDPOINT.y)), bearing: "N" });
const readFor = (inside) => ({
  handle: HANDLE, standpoint: { ...STANDPOINT, name: "the rig's standpoint" },
  within: inside ? [{ id: ROOM.id }] : [], nearby: [ROOM, DOOR, OTHER].map(rowOf),
  records: Object.fromEntries([...townRegionMarks(MARKS), ROOM, DOOR, OTHER].map((m) => [m.id, m])),
  telling: "The rig's air is clear.", present: { residents: [] }, actions: ACTIONS,
});

// ── THE RIG ────────────────────────────────────────────────────────────────
const CLEANUP = [];
after(() => { for (const stop of CLEANUP.reverse()) { try { stop(); } catch { /* already gone */ } } });
const freePort = () => new Promise((resolve, reject) => {
  const probe = createServer();
  probe.on("error", reject);
  probe.listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});
async function loadChromium() { try { return (await import("playwright")).chromium; } catch { return null; } }

/** the page server over a synthetic WORLD_DIR, a stub office that plays the door, and a stub atlas; `inside`: whether the reader is in the hall */
async function bootRig({ inside }) {
  const dir = mkdtempSync(join(tmpdir(), "pos2176-world-"));
  CLEANUP.push(() => rmSync(dir, { recursive: true, force: true }));
  const ledger = LEDGER_HEAD + (inside ? ENTERED : "");
  writeFileSync(join(dir, "world-state.json"), JSON.stringify(FOLD));
  writeFileSync(join(dir, "skeleton.json"), JSON.stringify(SKELETON));
  writeFileSync(join(dir, "walk-ledger.md"), "# walks\n\nsynthetic: nobody has walked in the rig\n");
  writeFileSync(join(dir, "enter-exit-ledger.md"), ledger);
  const office = { acts: [], ledgerReads: 0 };
  const officePort = await freePort();
  const srv = createHttp((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${officePort}`);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    const send = (b, status = 200) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
    if (url.pathname === "/ops/whoami") return send({ principal: "rig", handles: [HANDLE] });
    if (url.pathname === "/world/my-marks") return send({ drafts: [], docket: [], published: [], backed: [], counts: { drafts: 0, docket: 0, published: 0, backed: 0 }, complete: true });
    if (url.pathname === "/world/walkers") return send({ at: 1000, walkers: [], standing: [{ handle: HANDLE, x: STANDPOINT.x, y: STANDPOINT.y, standing: true }] });
    // the crossings, answered at once: nothing is held back to let a note be seen
    if (url.pathname.startsWith("/world/enter-exit-ledger")) { office.ledgerReads += 1; return send({ ledger }); }
    if (url.pathname === "/world/apex" && req.method === "GET") return send(readFor(inside));
    if (url.pathname === "/world/apex" && req.method === "POST") {
      let raw = "";
      req.on("data", (c) => { raw += c; });
      req.on("end", () => {
        let body = {};
        try { body = JSON.parse(raw); } catch { /* an unreadable act is an empty one */ }
        office.acts.push({ act: body.do, args: body.args ?? {} });
        if (body.do === "exit") return send({ error: "bounce", defect: EXIT_DEFECT, hint: "" }, 501);
        if (body.do === "enter") return send({ error: "bounce", defect: `you are not at that door — ${DOOR.id} stands ~340 m from where you stand`, hint: "a door is entered from within its extent; nothing was recorded", walk: { to: DOOR.at, mark: DOOR.id } }, 409);
        if (body.do === "walk") return send({ did: "walk", result: WALK_REFUSED });
        return send({ error: "bounce", defect: "the rig's office takes no such act" }, 422);
      });
      return;
    }
    send({ error: "bounce", defect: "no such door in the rig" }, 404);
  });
  await new Promise((resolve) => srv.listen(officePort, "127.0.0.1", resolve));
  CLEANUP.push(() => srv.close());
  const atlasPort = await freePort();
  const SHEET = '<!doctype html><html><body><svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400"><rect x="0" y="0" width="1500" height="2400" fill="#101418"/></svg></body></html>';
  const atlas = createHttp((req, res) => { if (req.url.startsWith("/atlas/")) { res.writeHead(200, { "content-type": "text/html" }); return res.end(SHEET); } res.writeHead(404); res.end(""); });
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
  return { port, officePort, office };
}

let chromium = null, browser = null;
before(async () => {
  chromium = await loadChromium();
  if (!chromium) return;
  browser = await chromium.launch();
  CLEANUP.push(() => browser.close());
});
const SKIP = "NO PLAYWRIGHT: whether the World page's refusals can be read, and stay to be read, is unguarded on this machine";
const SIZES = [["1440", { viewport: { width: 1440, height: 900 } }], ["390", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }]];

async function openPage(rig, device) {
  const page = await machinePage(browser, device);
  page.__errors = [];
  page.on("pageerror", (e) => page.__errors.push(e.message.slice(0, 200)));
  await page.addInitScript((base) => { try { localStorage.setItem("pm.office.base", base); localStorage.setItem("pm_key", "rig-key-not-a-secret"); localStorage.setItem("pm.world.act_as", "rig-reader"); } catch {} },
    `http://127.0.0.1:${rig.officePort}`);
  await page.goto(`http://localhost:${rig.port}/`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector(".wv-telling-pane", { state: "attached", timeout: 90_000 });
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el && el.offsetParent) el.click(); });
  await page.waitForFunction(() => !!window.__pmViewer, null, { timeout: 60_000 });
  return page;
}
/** the browser's own press at the centre of `sel`, after checking that what is drawn there is it: a tap on a phone, the pointer on a desktop */
async function press(page, sel, phone) {
  const el = page.locator(`${sel} >> visible=true`).first();   // the one the reader sees (a mark's card can also stand folded elsewhere)
  await el.scrollIntoViewIfNeeded();
  // a column slides in and a pane folds away over a few frames: measure once the control has stopped moving and nothing is passing over it
  const probe = async () => {
    const b = await el.boundingBox();
    if (!b) return { b: null, hit: { hits: false } };
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    return { b, x, y, hit: await el.evaluate((e, [px, py]) => { const at = document.elementFromPoint(px, py); const r = e.getBoundingClientRect(); return { hits: !!at && (e === at || e.contains(at)), w: r.width, h: r.height }; }, [x, y]) };
  };
  let seen = await probe();
  for (const until = Date.now() + 5_000; Date.now() < until;) {
    await page.waitForTimeout(120);
    const next = await probe();
    const still = !!seen.b && !!next.b && ["x", "y", "width", "height"].every((k) => Math.abs(seen.b[k] - next.b[k]) < 0.5);
    seen = next;
    if (still && seen.hit.hits) break;
  }
  assert.ok(seen.b, `${sel} is on the page to press`);
  const { x, y, hit } = seen;
  assert.ok(hit.hits, `the centre of ${sel} is ${sel} itself, not something over it: ` + JSON.stringify(hit));
  console.log(`POS2176-PRESS ${JSON.stringify({ sel, by: phone ? "touchscreen.tap" : "mouse.click", at: [Math.round(x), Math.round(y)], ...hit })}`);
  if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  return hit;
}
/** wait for `sel` as the reader sees it: any match drawn on the page, not only the first (which may be a folded copy) */
const shown = (page, sel, timeout) => page.locator(`${sel} >> visible=true`).first().waitFor({ state: "visible", timeout });
const shot = async (page, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `${name}.png`) }); } };

/** the refusal on the room card, measured where it is drawn */
const plateRefusal = (page) => page.evaluate(() => {
  const card = document.querySelector(".wv-room-card"), notes = [...(card?.querySelectorAll(".wv-int-exit .wv-int-company") ?? [])];
  const p = notes.at(-1), btn = card?.querySelector(".wv-int-exit-btn"), plate = card?.querySelector(".wv-nameplate");
  if (!card || !p) return { missing: { card: !!card, note: !!p } };
  const c = card.getBoundingClientRect(), r = p.getBoundingClientRect(), b = btn.getBoundingClientRect(), n = plate?.getBoundingClientRect();
  return {
    text: p.textContent, notes: notes.length,
    insideCard: r.left >= c.left - 0.5 && r.right <= c.right + 0.5 && r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5,
    insideScreen: r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
    wrapped: p.scrollWidth <= p.clientWidth + 1,
    buttonBesideName: !!n && Math.abs((b.top + b.bottom) / 2 - (n.top + n.bottom) / 2) < Math.max(b.height, n.height) / 2,
    sideways: document.documentElement.scrollWidth > innerWidth,
    card: { left: Math.round(c.left), right: Math.round(c.right) }, note: { left: Math.round(r.left), right: Math.round(r.right) },
  };
});

for (const [tag, device] of SIZES) {
  test(`1. POS-2176 · ${tag}: a refused step outside says the door's whole sentence inside its card, beside the button, one refusal at a time`, async (t) => {
    if (!chromium) return t.skip(SKIP);
    const phone = tag === "390";
    const rig = await bootRig({ inside: true });
    const page = await openPage(rig, device);
    await page.waitForSelector(".wv-room-card .wv-int-exit-btn", { timeout: 90_000 });
    await readsSettled(page);
    await press(page, ".wv-room-card .wv-int-exit-btn", phone);
    await page.waitForFunction(() => !!document.querySelector(".wv-room-card .wv-int-exit .wv-int-company"), null, { timeout: 15_000 });
    await page.waitForTimeout(300);
    const seen = await plateRefusal(page);
    await shot(page, `exit-refused-${tag}`);
    console.log(`POS2176-RECEIPT ${JSON.stringify({ claim: 1, size: tag, ...seen })}`);
    assert.deepEqual(rig.office.acts.map((a) => a.act), ["exit"], "one exit, sent by the press");
    assert.equal(seen.text, `The door did not take it: ${EXIT_DEFECT}`, "the door's whole sentence");
    assert.ok(seen.insideCard, "inside its card: " + JSON.stringify(seen));
    assert.ok(seen.insideScreen && seen.wrapped && !seen.sideways, "on the screen, wrapped, nothing sideways: " + JSON.stringify(seen));
    assert.ok(seen.buttonBesideName, "the button stays beside the name: " + JSON.stringify(seen));
    // pressed again: still one refusal, the latest
    await press(page, ".wv-room-card .wv-int-exit-btn", phone);
    await page.waitForFunction(() => document.querySelector(".wv-room-card .wv-int-exit-btn")?.disabled === false, null, { timeout: 15_000 });
    await page.waitForTimeout(300);
    const again = await plateRefusal(page);
    assert.equal(rig.office.acts.length, 2, "the second press was sent");
    assert.equal(again.notes, 1, "one refusal at a time, not a stack");
    assert.ok(again.insideCard && again.wrapped, "and it still fits: " + JSON.stringify(again));
    assert.deepEqual(page.__errors, [], "no page errors");
    await page.close();
  });
}

/** the walk's note for the gatehouse, anywhere on the page (its column holds the selected mark; a card of it elsewhere may be folded away) */
const walkNote = (page) => page.evaluate(([mark, words]) => {
  const sheets = [...document.querySelectorAll(`.wv-cross-sheet[data-for="${mark}"]`)].filter((s) => /^on the way/.test(s.querySelector(".wv-cross-head")?.textContent ?? "") && s.textContent.includes(words));
  const s = sheets[0] ?? null, r = s?.getBoundingClientRect();
  return { count: sheets.length, shown: !!s && r.width > 0 && r.height > 0, inColumn: !!s?.closest(".wv-homecol"), text: s?.textContent ?? null, close: !!s?.querySelector("[data-walk-note-close]") };
}, [DOOR.id, REFUSED_WORDS]);
/** the gatehouse's own controls, where the page puts them for a selected mark: its column's door and the walk offered there, and the note's close */
const DOOR_ENTER = `.wv-homecol [data-enter="${DOOR.id}"]`, DOOR_WALK = `.wv-homecol [data-walk-enter="${DOOR.id}"]`, NOTE_CLOSE = `.wv-cross-sheet[data-for="${DOOR.id}"] [data-walk-note-close]`;
/** select the gatehouse (as a click on it would: the page's own selection, the setup's only instrument), then enter, then the offered walk */
async function walkAndBeRefused(page, rig, phone) {
  await page.evaluate((id) => window.__pmViewer.select(id), DOOR.id);
  await shown(page, DOOR_ENTER, 30_000);
  await press(page, DOOR_ENTER, phone);
  await shown(page, DOOR_WALK, 15_000);
  const before = rig.office.ledgerReads;
  await press(page, DOOR_WALK, phone);
  // the crossings are read again at once after the walk (the office answers immediately), then the page draws
  const deadline = Date.now() + 15_000;
  while (rig.office.ledgerReads <= before && Date.now() < deadline) await page.waitForTimeout(50);
  await readsSettled(page);
  await page.waitForTimeout(300);
  return rig.office.ledgerReads > before;
}

for (const [tag, device] of SIZES) {
  test(`2. POS-2176 · ${tag}: a walk's refused entry says "on the way" and stays through the read after it and a refresh, until its own close is pressed`, async (t) => {
    if (!chromium) return t.skip(SKIP);
    const phone = tag === "390";
    const rig = await bootRig({ inside: false });
    const page = await openPage(rig, device);
    await readsSettled(page);
    const reread = await walkAndBeRefused(page, rig, phone);
    let note = await walkNote(page);
    await shot(page, `walk-note-${tag}`);
    console.log(`POS2176-RECEIPT ${JSON.stringify({ claim: 2, size: tag, reread, ...note })}`);
    assert.deepEqual(rig.office.acts.map((a) => a.act), ["enter", "walk"], "the enter, then the walk it offered, each by a press");
    assert.ok(reread, "the crossings were read again after the walk, as the page does");
    assert.ok(note.shown && note.count === 1, "the note is there after that read: " + JSON.stringify(note));
    assert.match(note.text, /nothing is queued/, "with the office's note, and the door's words: " + note.text);
    // the page's ordinary refresh (the record, the walkers and the crossings read again, then drawn)
    await page.evaluate(() => window.__pmViewer.reload());
    await readsSettled(page);
    note = await walkNote(page);
    assert.ok(note.shown && note.count === 1, "and after the page's ordinary refresh: " + JSON.stringify(note));
    // ITS OWN CLOSE: a real press on a phone; the keyboard on a desktop (focus it by Tab from the note's body, then Enter)
    if (phone) {
      const hit = await press(page, NOTE_CLOSE, true);
      assert.ok(hit.w >= 32 && hit.h >= 32, "a target a finger can take: " + JSON.stringify(hit));
    } else {
      await page.locator(NOTE_CLOSE + " >> visible=true").first().focus();
      const focused = await page.evaluate(() => document.activeElement?.hasAttribute?.("data-walk-note-close") ?? false);
      assert.ok(focused, "the close takes the keyboard's focus");
      console.log(`POS2176-PRESS ${JSON.stringify({ sel: NOTE_CLOSE, by: "focus, then keyboard Enter", focused })}`);
      await page.keyboard.press("Enter");
    }
    await page.waitForTimeout(300);
    assert.equal((await walkNote(page)).count, 0, "closed");
    await page.evaluate(() => window.__pmViewer.reload());
    await readsSettled(page);
    assert.equal((await walkNote(page)).count, 0, "and a refresh does not bring it back");
    assert.deepEqual(page.__errors, [], "no page errors");
    await page.close();
  });
}

test("3. POS-2176 · moving on takes the note away and it does not come back: another mark selected, then a new act at the same door shows only its own answer", async (t) => {
  if (!chromium) return t.skip(SKIP);
  const [, device] = SIZES[0];
  const rig = await bootRig({ inside: false });
  const page = await openPage(rig, device);
  await readsSettled(page);
  await walkAndBeRefused(page, rig, false);
  assert.equal((await walkNote(page)).count, 1, "the note is there to begin with");
  await page.evaluate((id) => window.__pmViewer.select(id), OTHER.id);
  await page.waitForTimeout(300);
  await page.evaluate((id) => window.__pmViewer.select(id), DOOR.id);
  await page.evaluate(() => window.__pmViewer.reload());
  await readsSettled(page);
  assert.equal((await walkNote(page)).count, 0, "another mark chosen: the note went, and coming back to the gatehouse does not bring it");
  // a new act at the same door: its own answer (the offer to walk), and no old note beside it
  await shown(page, DOOR_ENTER, 30_000);
  await press(page, DOOR_ENTER, false);
  await shown(page, DOOR_WALK, 15_000);
  assert.equal((await walkNote(page)).count, 0, "only the new act's answer");
  assert.deepEqual(page.__errors, [], "no page errors");
  await page.close();
});
