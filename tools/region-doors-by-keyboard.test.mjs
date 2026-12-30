// region-doors-by-keyboard.test.mjs — a region's hung picture says it is a button, so a keyboard can press it
// (the Dead-Doorbell Dobsonfly, lovelyloro, 2026-12-27).
//
//   node --test tools/region-doors-by-keyboard.test.mjs
//
// The picture's hit shape has carried role="button" and a Tab stop since 2026-09-13, and nothing answered a key on it: a click opened the
// region's column, Enter and Space did nothing. The mounted sheet's own region groups carried the same role and Tab stop with nothing behind
// them for anybody, so the keyboard met most regions twice. The real page is driven, with real keys and a real mouse.
//
// ⚑ THE FLIPS, each run:
//   • drop pressRegionDoor(regionDoor) from onViewerKeydown → (1), (2) red; ask nothing of event.repeat → (9) reds
//   • drop the hand-back after placedArtLayer.innerHTML → (5) reds; hand it back to a pointer too → (10) reds
//   • drop the focusin listener's showRegionDoor → (6) reds; never set regionDoorKept → (6) reds at its (7) line
//   • drop the same place's button from returnFocus → (3) reds; keep role/tabindex on g.region, or listen for focus on the layer → (8) reds
//   • let a pointer's place take Enter too (drop the !walkState.destination clause), or drop the pointerdown line → (11) reds
//   • answer a finger's own click too (drop pointerAnswered) → (17) reds; drop the error path's placeCardKeyboard → (18) reds
//   • drop the map's click listener → (12) reds; keep role="img" on the map or on a door's picture → (13) reds
//   • drop hoverMark(id) on reach, on leaving, or on Escape, or the ring's rules → (14) reds
//   • make "back" a span again → (15) reds; drop placeCardKeyboard → (15) and (16) red; drop its "gone elsewhere" line → (16) reds
//   • measure the whole pane, or do not look again once the column is open → (19) reds
//   • never stand aside, do not take the keyboard to the name, put away what is not showing, or keep the last one's aside → (20) reds
//   • let the walk have Enter on the name, or on a link → (21) reds; ask nothing of :focus-visible → (22) reds
//   • count a place in sight by its first pixel → (23) reds; drop the fade's rules → (24) reds; drop resettleColumn → (25) reds
//   • count the Filters panel's ground as clear → (26) reds; do not give the place the focus before a bare click's press → (27) reds
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer as createNetServer } from "node:net";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { machinePage } from "./page-machine.mjs";
import { placedArtSVG, townRegionMarks, isWalkableTarget } from "../spectator/viewer.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(join(ROOT, "spectator", "viewer.mjs"), "utf8");
// every region on the record, as the town's own sheet draws them: a button each, with nothing behind it
const SERVED = JSON.parse(readFileSync(join(ROOT, "WORLD/world-state.json"), "utf8"));
const SHEET_REGIONS = townRegionMarks(SERVED.marks).map((m) => m.id.split("/").pop());
const SHEET = `<!doctype html><html><body>
<svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400" width="1500" height="2400" role="img" aria-label="The ground">
  <rect x="0" y="0" width="1500" height="2400" fill="#dfe3ea"/>
  ${SHEET_REGIONS.map((id, n) => `<g class="clickable region" data-id="${id}" tabindex="0" role="button" aria-label="${id}"><path d="M ${60 + 90 * n} 950 l 60 0 l 0 60 Z" fill="#cfe0cf"/></g>`).join("\n  ")}
</svg></body></html>`;

async function loadChromium() { try { return (await import("playwright")).chromium; } catch { return null; } }
const freePort = () => new Promise((resolve, reject) => {
  const probe = createNetServer();
  probe.on("error", reject);
  probe.listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});
const CLEANUP = [];
after(() => { for (const stop of CLEANUP.reverse()) { try { stop(); } catch { /* gone */ } } });

async function bootRig(atlasOrigin) {
  const port = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: atlasOrigin }, stdio: ["ignore", "pipe", "pipe"] });
  CLEANUP.push(() => proc.kill());
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the rig did not announce itself in 30s")), 30_000);
    proc.stdout.on("data", (b) => { if (String(b).includes(`localhost:${port}`)) { clearTimeout(timer); resolve(); } });
    proc.on("exit", (c) => { clearTimeout(timer); reject(new Error(`the rig exited ${c} before serving`)); });
  });
  return port;
}

let chromium = null, browser = null, port = null;
before(async () => {
  chromium = await loadChromium();
  if (!chromium) return;
  const atlas = await freePort();
  const server = createServer((req, res) => {
    const sheet = (req.url ?? "").startsWith("/atlas/ground.html");
    res.writeHead(sheet ? 200 : 404, { "content-type": "text/html; charset=utf-8", "access-control-allow-origin": "*" });
    res.end(sheet ? SHEET : "");
  });
  await new Promise((r) => server.listen(atlas, "127.0.0.1", r));
  CLEANUP.push(() => server.close());
  port = await bootRig(`http://127.0.0.1:${atlas}`);
  browser = await chromium.launch();
  CLEANUP.push(() => browser.close());
});

const HIT = ".wv-far-art-hit[data-id]";
// an invented resident at an invented office, so a walk can be drawn and waiting: `walks` is every walk the page asked for
const ACTOR = "rig-actor", OFFICE = "http://office.rig.test";
async function signIn(page) {
  page.walks = [];
  const at = { x: 0, y: 0 };
  // three marks beside the resident, so the Telling has cards on this path too; the office takes a moment to look closer at one
  const near = SERVED.marks.filter((m) => m?.kind === "sited" && m.at && Number.isFinite(m.at.x) && m.extent)
    .sort((a, b) => Math.hypot(a.at.x, a.at.y) - Math.hypot(b.at.x, b.at.y)).slice(0, 3);
  const read = { handle: ACTOR, standpoint: { ...at, name: "the rig's standpoint", stance: "embodied" }, within: [], telling: "The rig's air is clear.",
    nearby: near.map((m) => ({ id: m.id, at: m.at, kind: m.kind, tier: m.tier, distance_m: 10, bearing: "N", weight: 1 })),
    records: Object.fromEntries([...townRegionMarks(SERVED.marks), ...near].map((m) => [m.id, m])), present: { residents: [] }, you: { here: "the rig", at },
    actions: [{ action: "walk", dispatches_to: "world_walk", grant: "yours", class: "walk", blurb: "set out" }] };
  await page.route(`${OFFICE}/**`, (route) => {
    const req = route.request(), path = new URL(req.url()).pathname;
    const send = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body),
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,OPTIONS" } });
    if (req.method() === "OPTIONS") return send({});
    if (req.method() === "POST") { page.walks.push(req.postDataJSON()); return send({ did: "walk", result: { leg_m: 10, eta_crossings: 0.1 } }); }
    if (path === "/ops/whoami") return send({ principal: false, household: "rig-house", handles: [ACTOR] });
    if (path === "/world/my-marks") return send({ drafts: [], docket: [], published: [], backed: [], counts: { drafts: 0, docket: 0, published: 0, backed: 0 }, complete: true });
    if (path === "/world/apex") return send(read);
    if (path === "/world/investigate" && page.officeFails) return setTimeout(() => send({ error: "bounce", defect: "the office is out" }, 503), 500);
    if (path === "/world/investigate") {
      const id = new URL(req.url()).searchParams.get("mark");
      const far = SERVED.marks.find((m) => m?.kind === "sited" && m.at && !near.some((n) => n.id === m.id));
      return setTimeout(() => send({ id, body: "looked closer", predicates: [], parents: [], alongside: [], children: id === far.id ? [] : [{ id: far.id, kind: far.kind, weight: 1 }], more: {} }), 700);
    }
    if (path === "/world/present") return send({ at: 187.5, residents: [] });
    if (path === "/world/walkers") return send({ at: 187.5, walkers: [], standing: [{ handle: ACTOR, ...at, standing: true }] });
    return send({ error: "bounce", defect: "no such door in the rig" }, 404);
  });
  await page.addInitScript(([base, who]) => { try { localStorage.setItem("pm.office.base", base); localStorage.setItem("pm_key", "rig-key-not-a-secret"); localStorage.setItem("pm.world.act_as", who); } catch {} }, [OFFICE, ACTOR]);
}
async function openMap({ resident = false, touch = false, width = 1400, height = 900 } = {}) {
  const page = await machinePage(browser, { viewport: { width, height }, ...(touch ? { hasTouch: true } : {}) });
  if (resident) await signIn(page);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message.slice(0, 200)));
  await page.goto(`http://localhost:${port}/`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector(".wv-telling-pane", { state: "attached", timeout: 90_000 });
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el && el.offsetParent) el.click(); });
  await page.waitForSelector("#wv-placed-art-layer", { state: "attached", timeout: 60_000 });
  await page.waitForTimeout(2500);
  if (width >= 1200) for (let i = 0; i < 7; i++) { await page.mouse.move(700, 450); await page.mouse.wheel(0, 80); await page.waitForTimeout(150); }
  else for (let i = 0; i < 10 && await page.evaluate((h) => document.querySelectorAll(h).length < 8, HIT); i++) {
    await page.evaluate(() => document.querySelector(".wv-map-zoom-out").click()); await page.waitForTimeout(400);
  }
  await page.waitForSelector(HIT, { state: "attached", timeout: 30_000 });
  await page.waitForTimeout(1500);
  return page;
}
const seen = (page) => page.evaluate(() => {
  const c = document.querySelector(".wv-homecol"), a = document.activeElement, up = !!c && !c.hidden && c.offsetParent !== null;
  return { up, kicker: up ? c.querySelector(".wv-homecol-kicker")?.textContent?.trim() : null, title: up ? c.querySelector(".wv-homecol-title")?.textContent?.trim() : null,
    on: a?.matches?.(".wv-far-art-hit") ? a.getAttribute("data-id") : a?.tagName?.toLowerCase(), cls: a?.getAttribute?.("class") ?? "", view: document.querySelector(".wv-minimap > svg").getAttribute("viewBox") };
});
/** Tab from the map itself until a region's button has the keyboard: reached by keys, as a reader reaches it. */
async function tabToRegion(page, id = null) {
  await page.evaluate(() => document.querySelector(".wv-minimap > svg").focus());
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const s = await seen(page);
    if (/wv-far-art-hit/.test(s.cls) && (!id || s.on === id)) return s.on;
  }
  return null;
}
const unguarded = "NO PLAYWRIGHT: a region's button and the keyboard went UNGUARDED.";

for (const [n, key] of [[1, "Enter"], [2, "Space"]]) {
  test(`(${n}) ${key} on a region's button opens its column, as a click does`, async (t) => {
    if (!chromium) return t.skip(unguarded);
    const page = await openMap();
    const id = await tabToRegion(page);
    assert.ok(id, "Tab reaches a region's button");
    const name = await page.evaluate(() => document.activeElement.getAttribute("aria-label"));
    assert.equal((await seen(page)).up, false, "nothing is open yet");
    await page.evaluate(() => { document.body.style.minHeight = "3000px"; });   // a page that could scroll
    const top = await page.evaluate(() => scrollY);
    await page.keyboard.press(key);
    await page.waitForTimeout(1200);
    assert.equal(await page.evaluate(() => scrollY), top, "the page did not scroll");
    const s = await seen(page);
    assert.equal(s.up, true, "the column opened");
    assert.equal(s.kicker, "Region");
    assert.equal(s.title, name, "…and it is the place the keyboard was on");
    assert.equal(s.on, id, "the keyboard is still on that place");
    assert.deepEqual(page.errors, []);
    await page.close();
  });
}

test("(3) Tab into the column, Escape: the keyboard comes back to the same place, even after the map redrew", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap();
  const id = await tabToRegion(page);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1200);
  // by Tab, stop after stop, as a reader gets there
  let inside = false;
  for (let i = 0; i < 60 && !inside; i++) { await page.keyboard.press("Tab"); inside = await page.evaluate(() => !!document.activeElement.closest(".wv-homecol")); }
  assert.equal(inside, true, "Tab reaches the open column");
  // the redraw a poll or a zoom brings: every button in the layer is a new node
  await page.evaluate(() => { const l = document.querySelector("#wv-placed-art-layer"); l.innerHTML = l.innerHTML; });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  const s = await seen(page);
  assert.equal(s.up, false, "the column closed");
  assert.equal(s.on, id, "and the keyboard is on the same place's button");
  await page.close();
});

test("(4) [pin] a region's press is asked before the walk's Enter, so it can never confirm a walk", () => {
  const fn = SOURCE.slice(SOURCE.indexOf("const onViewerKeydown = "));
  const door = fn.indexOf("pressRegionDoor(regionDoor)"), walk = fn.indexOf("confirmSelectedWalk()");
  assert.ok(door > 0 && walk > 0 && door < walk);
});

test("(5) a zoom redraws the pictures and the keyboard stays on the place it was on", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap();
  const id = await tabToRegion(page);
  await page.evaluate(() => { window.__was = document.activeElement; });
  await page.mouse.move(700, 450); await page.mouse.wheel(0, -80);
  await page.waitForFunction(() => !window.__was.isConnected, null, { timeout: 15_000 });
  const s = await seen(page);
  assert.equal(s.on, id, "the same place's new button has the keyboard");
  // …and in close, where no region hangs a picture, it is on the map and not the top of the page
  for (let i = 0; i < 40 && await page.evaluate((h) => document.querySelectorAll(h).length, HIT); i++) { await page.mouse.wheel(0, -240); await page.waitForTimeout(150); }
  assert.equal((await seen(page)).on, "svg", "the picture went, so the map has it");
  await page.close();
});

test("(6) a place reached outside the pane is brought into sight; one in sight moves nothing", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap();
  const first = await tabToRegion(page);
  const still = (await seen(page)).view;
  // push it out of the pane by hand, leave it, and come back to it by key
  const out = async () => page.evaluate(() => {
    const p = document.querySelector(".wv-minimap").getBoundingClientRect(), b = document.activeElement.getBoundingClientRect();
    return b.right <= p.left || b.left >= p.right || b.bottom <= p.top || b.top >= p.bottom;
  });
  assert.equal(await out(), false);
  for (let i = 0; i < 12 && !(await out()); i++) { await page.keyboard.press("ArrowRight"); await page.waitForTimeout(500); }
  assert.notEqual((await seen(page)).view, still, "the arrows moved the map");
  assert.equal(await out(), true, "the arrows carried it out of the pane");
  const s = await seen(page);
  if (s.on !== first) { t.diagnostic(`the picture left the drawn margin (${s.on})`); await page.close(); return assert.fail("the button left before it was out of sight"); }
  const away = s.view;
  await page.waitForTimeout(1200);
  assert.equal((await seen(page)).view, away, "a reader panning away is not pulled back");
  // (7) …nor by a redraw, which hands the keyboard back to a button that is out of sight
  await page.evaluate(() => { window.__was = document.activeElement; });
  await page.mouse.move(700, 450); await page.mouse.wheel(0, -40);
  await page.waitForFunction(() => !window.__was.isConnected, null, { timeout: 15_000 });
  await page.waitForTimeout(600);
  assert.equal((await seen(page)).on, first, "the redraw kept the keyboard on the place");
  assert.equal(await out(), true, "(7) and did not move the map to it");
  await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab");
  await page.waitForTimeout(800);
  assert.equal((await seen(page)).on, first);
  assert.equal(await out(), false, "reached by key, it is in sight");
  await page.close();
});

test("(9) a held Enter is one press: the column opens and stays open", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap();
  assert.ok(await tabToRegion(page));
  await page.keyboard.down("Enter");
  await page.waitForTimeout(500);
  await page.keyboard.down("Enter");   // the browser's own repeat: a second keydown with repeat true
  await page.waitForTimeout(800);
  assert.equal((await seen(page)).up, true);
  await page.keyboard.up("Enter");
  // …and a new press puts it away, as a second click does
  await page.keyboard.press("Enter");
  await page.waitForTimeout(800);
  assert.equal((await seen(page)).up, false);
  await page.close();
});

test("(10) a mouse's focus is never moved: a clicked picture that redraws hands the keyboard to nothing", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap();
  const at = await page.evaluate((h) => {
    for (const r of document.querySelectorAll(h)) {
      const b = r.getBoundingClientRect();
      for (let fx = 0.05; fx < 1; fx += 0.05) for (let fy = 0.05; fy < 1; fy += 0.05) {
        const x = b.x + b.width * fx, y = b.y + b.height * fy;
        if (document.elementsFromPoint(x, y)[0] === r) return { x, y };
      }
    }
    return null;
  }, HIT);
  assert.ok(at, "some region's picture is exposed");
  await page.mouse.click(at.x, at.y);
  assert.equal(await page.evaluate(() => document.activeElement.matches(".wv-far-art-hit") && !document.activeElement.matches(":focus-visible")), true,
    "the click focused the picture's button, as a pointer does");
  await page.evaluate(() => { window.__was = document.activeElement; });
  await page.mouse.move(700, 450); await page.mouse.wheel(0, -80);
  await page.waitForFunction(() => !window.__was.isConnected, null, { timeout: 15_000 });
  assert.equal((await seen(page)).on, "body");
  await page.close();
});

test("(8) every region is one stop: the mounted sheet's own groups are no longer buttons", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap();
  const r = await page.evaluate((h) => ({
    groups: document.querySelectorAll(".wv-minimap > svg g.region").length,
    dead: document.querySelectorAll(".wv-minimap > svg g.region:is([role],[tabindex],[aria-label])").length,
    hits: [...document.querySelectorAll(h)].map((e) => e.getAttribute("data-id")),
  }), HIT);
  assert.equal(r.groups, SHEET_REGIONS.length, "the sheet's groups are mounted, so the next line is about them");
  assert.equal(r.dead, 0, "none of them says it is a button");
  assert.equal(new Set(r.hits).size, r.hits.length, "and no place is hung twice");
  // …counted as a keyboard counts them: Tab from the map to its first control stops once on each pictured place, and on nothing else of the map's
  await page.evaluate(() => document.querySelector(".wv-minimap > svg").focus());
  const stops = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => { const a = document.activeElement; return a.closest(".wv-minimap > svg") ? a.getAttribute("data-id") ?? a.outerHTML.slice(0, 80) : null; });
    if (at === null) break;
    stops.push(at);
  }
  const hung = await page.evaluate((h) => [...document.querySelectorAll(h)].map((e) => e.getAttribute("data-id")), HIT);
  assert.deepEqual([...stops].sort(), [...hung].sort(), "one Tab stop for each pictured place");
  await page.close();
});

/** a point on the map where this region's own button is on top and no other clickable is in reach, or null */
const clearPoint = (page, id) => page.evaluate((i) => {
  const r = document.querySelector(`.wv-far-art-hit[data-id="${CSS.escape(i)}"]`);
  if (!r) return null;
  const b = r.getBoundingClientRect();
  const others = [...document.querySelectorAll(".ov-pip[data-id], .ov-glyph[data-id], .ov-home[data-id], .wv-walker-hit, .ov-creature-hit")].map((e) => e.getBoundingClientRect());
  for (let fx = 0.05; fx < 1; fx += 0.05) for (let fy = 0.05; fy < 1; fy += 0.05) {
    const x = b.x + b.width * fx, y = b.y + b.height * fy;
    if (document.elementsFromPoint(x, y)[0] !== r) continue;
    if (others.every((o) => Math.hypot(Math.max(o.left - x, 0, x - o.right), Math.max(o.top - y, 0, y - o.bottom)) > 26)) return { x, y };
  }
  return null;
}, id);
const walkWaiting = (page) => page.evaluate(() => !!document.querySelector("[data-walk-chip]"));

test("(11) a resident: a place opened by key never sets anybody walking, and a clicked place's Enter still confirms its walk", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap({ resident: true });
  const near = new Set(townRegionMarks(SERVED.marks).filter(isWalkableTarget).map((m) => m.id));
  const ids = (await page.evaluate((h) => [...document.querySelectorAll(h)].map((e) => e.getAttribute("data-id")), HIT)).filter((i) => near.has(i));
  assert.ok(ids.length, "some place on the map is near enough in size to set out for");
  // by key
  const id = ids[0];
  assert.equal(await tabToRegion(page, id), id);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1000);
  assert.equal((await seen(page)).up, true, "it opened");
  assert.equal(await walkWaiting(page), true, "and its walk is drawn and waiting, as after a click");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(800);
  assert.deepEqual(page.walks, [], "a second press closes the place; it does not set out");
  assert.equal((await seen(page)).up, false);
  // by mouse, as it has always been
  let at = null;
  for (const i of ids) if ((at = await clearPoint(page, i))) break;
  assert.ok(at, "some such place has a clear spot to click");
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(1000);
  assert.equal(await walkWaiting(page), true, "the click drew the walk");
  assert.match((await seen(page)).cls, /wv-far-art-hit/, "and gave the picture's button focus, so the next line is about the case");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1000);
  assert.equal(page.walks.length, 1, "Enter confirms the walk that was drawn");
  assert.equal(page.walks[0].do, "walk");
  await page.close();
});

test("(12) a press with no pointer (a screen reader's or voice control's activate) opens the place, once", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap();
  const press = () => page.evaluate((h) => { const e = document.querySelector(h); e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); return e.getAttribute("aria-label"); }, HIT);
  const name = await press();
  await page.waitForTimeout(1000);
  const s = await seen(page);
  assert.equal(s.up, true);
  assert.equal(s.title, name);
  await press();
  await page.waitForTimeout(800);
  assert.equal((await seen(page)).up, false, "and again puts it away");
  // a real mouse is one press, not two: the column a click opens stays open
  const ids = await page.evaluate((h) => [...document.querySelectorAll(h)].map((e) => e.getAttribute("data-id")), HIT);
  let at = null;
  for (const i of ids) if ((at = await clearPoint(page, i))) break;
  assert.ok(at);
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(1000);
  assert.equal((await seen(page)).up, true);
  await page.close();
});

test("(13) said once: the map is not one picture, and a place's name is its button's alone", async (t) => {
  const door = placedArtSVG({ at: { x: 0, y: 0 }, extent: { w: 90, h: 90 }, href: "/media/x.jpg", id: "a/b", label: "Evermoon", clickable: true });
  assert.equal(door.match(/aria-label="Evermoon"/g).length, 1);
  assert.doesNotMatch(door, /role="img"/);
  const hung = placedArtSVG({ at: { x: 0, y: 0 }, extent: { w: 90, h: 90 }, href: "/media/x.jpg", id: "a/b", label: "Pando" });
  assert.match(hung, /role="img" aria-label="Pando"/, "a picture that is no door is still a named picture");
  if (!chromium) return t.skip(unguarded);
  const page = await openMap();
  assert.deepEqual(await page.evaluate(() => { const v = document.querySelector(".wv-minimap > svg"); return [v.getAttribute("role"), v.getAttribute("aria-label")]; }), ["group", "The ground"],
    "a group, under the sheet's own name");
  assert.equal(await page.evaluate((h) => [...document.querySelectorAll(h)].filter((e) => e.parentElement.closest('[role="img"]')).length, HIT), 0);
  await page.close();
});

test("(14) a place reached by key shows its name and a ring in its own shape; left, the name goes", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap();
  const id = await tabToRegion(page);
  await page.waitForTimeout(500);
  const look = () => page.evaluate(() => {
    const e = document.activeElement, cs = getComputedStyle(e), under = e.parentElement.querySelector(".wv-far-art-ring, .wv-far-art-frame"), uc = under && getComputedStyle(under);
    const name = e.getAttribute("aria-label");
    return { stroke: cs.strokeWidth, still: cs.vectorEffect, dark: uc?.strokeWidth, outline: cs.outlineStyle, name,
      shown: [...document.querySelectorAll(".wv-bubbles > *, .wv-minimap svg text")].some((n) => n.getClientRects().length && n.textContent.includes(name)) };
  });
  const s = await look();
  assert.deepEqual([s.stroke, s.still, s.dark, s.outline], ["4px", "non-scaling-stroke", "10px", "none"], JSON.stringify(s));
  assert.equal(s.shown, true, `the name is on the page: ${s.name}`);
  await page.evaluate(() => document.querySelector(".wv-search-input").focus());
  await page.waitForTimeout(400);
  await tabToRegion(page, id);
  await page.waitForTimeout(400);
  assert.equal((await look()).shown, true, "back on it, the name is back");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const after = await look();
  assert.deepEqual([after.shown, after.name], [false, s.name], "Escape puts the name away and leaves the keyboard on the place");
  await tabToRegion(page, id);
  await page.evaluate(() => document.querySelector(".wv-search-input").focus());
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate((n) => [...document.querySelectorAll(".wv-bubbles > *")].some((b) => b.getClientRects().length && b.textContent.includes(n)), s.name), false);
  assert.ok(id);
  await page.close();
});

test("(15) a card's \"back\" is a button a key can press, and a step in or back keeps the keyboard", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap();
  const back = page.locator(".wv-telling-pane .wv-back");
  await page.evaluate(() => document.querySelector(".wv-telling-toggle").click());   // the Telling beside the map: its cards open in place
  await page.waitForTimeout(1200);
  // the i-th card's own name, or the j-th relation in the open card, given focus; its words, or null when there is none
  const focusName = (i, inside) => page.evaluate(([n, within]) => {
    const e = [...document.querySelectorAll(".wv-telling-pane .wv-card .wv-pick")].filter((b) => !!b.closest(".wv-expand") === within && !!b.closest(".cname"))[n];
    e?.focus(); return e ? e.textContent.trim() : null;
  }, [i, inside]);
  let into = null;
  for (let i = 0; i < 15 && !into && await focusName(i, false); i++) {
    await page.keyboard.press("Enter"); await page.waitForTimeout(400);
    for (let j = 0; j < 12 && !into; j++) {
      const name = await focusName(j, true);
      if (!name) break;
      await page.keyboard.press("Enter"); await page.waitForTimeout(400);
      if (await back.count()) into = name;
    }
  }
  assert.ok(into, "some card on this record goes a step in");
  const on = () => page.evaluate(() => [document.activeElement.tagName, document.activeElement.textContent.trim()]);
  assert.deepEqual(await on(), ["BUTTON", "◂ back"], "a step in: the keyboard is on back");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  assert.equal(await back.count(), 0, "Enter went back");
  assert.deepEqual(await on(), ["BUTTON", into], "and the keyboard is on the name it went in by");
  await page.keyboard.press("Enter"); await page.waitForTimeout(400);
  assert.deepEqual(await on(), ["BUTTON", "◂ back"]);
  await page.keyboard.press("Space"); await page.waitForTimeout(400);
  assert.equal(await back.count(), 0, "Space goes back too");
  assert.deepEqual(await on(), ["BUTTON", into]);
  await page.close();
});

test("(16) a resident's cards ask the office: the keyboard waits on the card's name, then goes in, and is not pulled from elsewhere", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap({ resident: true });
  await page.evaluate(() => document.querySelector(".wv-telling-toggle").click());
  await page.waitForTimeout(1200);
  const on = () => page.evaluate(() => { const a = document.activeElement; return { text: a.textContent.trim().slice(0, 60), back: a.matches(".wv-back"), card: a.matches(".wv-card .wv-pick") && !a.closest(".wv-expand"), body: a === document.body }; });
  const openCard = async (pg) => {
    const had = await pg.evaluate(() => { const e = [...document.querySelectorAll(".wv-telling-pane .wv-card .cname .wv-pick")].filter((b) => !b.closest(".wv-expand"))[1]; e?.focus(); return !!e; });
    assert.ok(had, "the resident's Telling has a card to open");
    await pg.keyboard.press("Enter");
    await pg.waitForSelector(".wv-telling-pane .wv-expand .wv-rnode .wv-pick", { timeout: 10_000 });
    await pg.evaluate(() => document.querySelector(".wv-telling-pane .wv-expand .wv-rnode .wv-pick").focus());
    await pg.keyboard.press("Enter");
    await pg.waitForTimeout(150);
  };
  await openCard(page);
  const waiting = await on();
  assert.equal(waiting.card, true, "while the office looks, the keyboard is on the card's own name: " + JSON.stringify(waiting));
  await page.waitForSelector(".wv-telling-pane .wv-back", { timeout: 10_000 });
  assert.equal((await on()).back, true, "the answer came: the keyboard is on back");
  await page.close();
  // a reader who has moved on while the office looks is left where they are
  const other = await openMap({ resident: true });
  await other.evaluate(() => document.querySelector(".wv-telling-toggle").click());
  await other.waitForTimeout(1200);
  await openCard(other);
  await other.evaluate(() => document.querySelector(".wv-search-input").focus());
  await other.waitForSelector(".wv-telling-pane .wv-back", { timeout: 10_000 });
  await other.waitForTimeout(300);
  assert.equal(await other.evaluate(() => document.activeElement.matches(".wv-search-input")), true, "the late answer took the keyboard from nobody");
  await other.close();
});

test("(17) a finger's tap opens a place once, shows no keyboard ring, and never moves the focus to a text box", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap({ touch: true });
  const ids = await page.evaluate((h) => [...document.querySelectorAll(h)].map((e) => e.getAttribute("data-id")), HIT);
  let at = null;
  for (const i of ids) if ((at = await clearPoint(page, i))) break;
  assert.ok(at, "some place has a clear spot to tap");
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForTimeout(1200);
  assert.equal((await seen(page)).up, true, "the tap opened it, and once: a second press would have put it away");
  const after = () => page.evaluate(() => ({ typing: document.activeElement.matches("input, textarea, [contenteditable]"), ring: !!document.querySelector(".wv-far-art-hit:focus-visible") }));
  assert.deepEqual(await after(), { typing: false, ring: false });
  // a bare press straight after a finger's is still a press: it puts the place away, and another opens it
  const bare = () => page.evaluate(() => document.activeElement.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true })));
  await bare(); await page.waitForTimeout(700);
  assert.equal((await seen(page)).up, false);
  await bare(); await page.waitForTimeout(700);
  assert.equal((await seen(page)).up, true);
  await page.locator(".wv-homecol-close").tap();
  await page.waitForTimeout(800);
  assert.equal((await seen(page)).up, false);
  assert.deepEqual(await after(), { typing: false, ring: false }, "closing it by tap raises no phone keyboard either");
  await page.close();
});

test("(18) the office fails a step in: the keyboard is on the card's own name, not the top of the page", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap({ resident: true });
  await page.evaluate(() => document.querySelector(".wv-telling-toggle").click());
  await page.waitForTimeout(1200);
  await page.evaluate(() => [...document.querySelectorAll(".wv-telling-pane .wv-card .cname .wv-pick")].filter((b) => !b.closest(".wv-expand"))[1].focus());
  await page.keyboard.press("Enter");
  await page.waitForSelector(".wv-telling-pane .wv-expand .wv-rnode .wv-pick", { timeout: 10_000 });
  page.officeFails = true;
  await page.evaluate(() => document.querySelector(".wv-telling-pane .wv-expand .wv-rnode .wv-pick").focus());
  await page.keyboard.press("Enter");
  await page.waitForSelector(".wv-telling-pane .wv-expand .wv-err", { timeout: 15_000 });
  const onName = () => page.evaluate(() => { const a = document.activeElement; return a.matches(".wv-card .wv-pick") && !a.closest(".wv-expand"); });
  assert.equal(await onName(), true);
  // the page keeps the office's no, so a second try is answered at once, with no wait to have moved the keyboard first
  const rel = ".wv-telling-pane .wv-expand .wv-rnode .wv-pick";
  for (let i = 0; i < 3 && !(await page.locator(rel).count()); i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(400); }
  await page.evaluate((r) => document.querySelector(r).focus(), rel);
  await page.keyboard.press("Enter");
  await page.waitForSelector(".wv-telling-pane .wv-expand .wv-err", { timeout: 5_000 });
  assert.equal(await onName(), true, "and the same the second time");
  await page.close();
});

/** what the keyboard is on, and how much of it a reader can see: its box inside the pane, clear of a column that is showing */
const sight = (page) => page.evaluate(() => {
  const e = document.activeElement, col = document.querySelector(".wv-homecol"), p = document.querySelector(".wv-minimap").getBoundingClientRect();
  const open = !col.hidden, showing = open && getComputedStyle(col).opacity !== "0", b = e.getBoundingClientRect(), inCol = col.contains(e);
  const right = showing && !inCol ? col.getBoundingClientRect().left : p.right;
  const w = Math.min(b.right, right) - Math.max(b.left, p.left), h = Math.min(b.bottom, p.bottom) - Math.max(b.top, p.top);
  return { open, showing, inCol, onMap: !!e.closest(".wv-minimap") && !inCol, place: e.matches(".wv-far-art-hit") ? e.getAttribute("data-id") : null,
    title: e.matches(".wv-homecol-title"), what: e.getAttribute("aria-label") ?? e.textContent.trim().slice(0, 40), body: e === document.body,
    share: w > 0 && h > 0 ? (w * h) / (b.width * b.height) : 0 };
});
/** Tab (or Shift+Tab) `n` times with a column open: every stop, as a reader meets it */
async function walk(page, key, n) {
  const stops = [];
  for (let i = 0; i < n; i++) { await page.keyboard.press(key); await page.waitForTimeout(60); const s = await sight(page); if (s.body) break; stops.push(s); }
  return stops;
}
const pressFirstPlace = async (page) => { const id = await tabToRegion(page); await page.keyboard.press("Enter"); await page.waitForTimeout(900); return id; };

for (const [width, height] of [[1440, 900], [1000, 900]]) {
  test(`(19) ${width} wide, a column open: Tab and Shift+Tab never land where the column hides them`, async (t) => {
    if (!chromium) return t.skip(unguarded);
    const page = await openMap({ width, height });
    await pressFirstPlace(page);
    const on = await sight(page);
    assert.deepEqual([on.showing, !!on.place, on.share], [true, true, 1], "the place just opened is not under its own column");
    for (const [key, n] of [["Tab", 40], ["Shift+Tab", 60]]) {
      const stops = await walk(page, key, n), map = stops.filter((s) => s.onMap);
      assert.ok(map.filter((s) => s.place).length >= 5, `${key} met the places again`);
      assert.deepEqual(map.filter((s) => s.place && s.share < 1).map((s) => [s.what, s.share]), [], `${key}: every place is whole beside the column`);
      assert.deepEqual(map.filter((s) => !(s.share > 0)).map((s) => s.what), [], `${key}: and no control of the map's is under it`);
      assert.ok(stops.every((s) => s.showing), "the column stayed where it was");
    }
    await page.close();
  });
}

for (const [width, height] of [[390, 844], [820, 900]]) {
  test(`(20) ${width} wide, where the column covers the map: a key's press goes to its name, and it stands aside while the keyboard is on the map`, async (t) => {
    if (!chromium) return t.skip(unguarded);
    const page = await openMap({ width, height });
    const id = await pressFirstPlace(page);
    let s = await sight(page);
    assert.deepEqual([s.showing, s.title], [true, true], "the column is showing and the keyboard is on its name");
    const words = await page.evaluate(() => document.querySelector(".wv-homecol").textContent);
    const stops = await walk(page, "Shift+Tab", 60), map = stops.filter((x) => x.onMap);
    assert.ok(map.some((x) => x.place) && map.some((x) => !x.place), "the places and the map's own controls were all met");
    assert.deepEqual(map.filter((x) => x.showing || !(x.share > 0) || !x.open).map((x) => x.what), [], "on the map: nothing hidden, and the column still open");
    assert.deepEqual(map.filter((x) => x.place && x.share < 1).map((x) => x.what), [], "every place is whole");
    assert.deepEqual(stops.filter((x) => x.inCol && !x.showing).map((x) => x.what), [], "in the column: it is showing");
    // forward again into the column: back as it was
    for (let i = 0; i < 60 && !(s = await sight(page)).inCol; i++) await page.keyboard.press("Tab");
    assert.deepEqual([s.inCol, s.showing], [true, true]);
    assert.equal(await page.evaluate(() => document.querySelector(".wv-homecol").textContent), words, "the same page, unread from");
    // on the same place while its column stands aside, a press brings it back: it does not put away what cannot be seen
    assert.equal(await tabToRegion(page, id), id);
    assert.equal((await sight(page)).showing, false);
    await page.keyboard.press("Enter"); await page.waitForTimeout(500);
    s = await sight(page);
    assert.deepEqual([s.open, s.showing, s.title], [true, true, true]);
    // Escape in it: closed, and the keyboard is on the place, in sight
    await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    s = await sight(page);
    assert.deepEqual([s.open, s.place, s.share], [false, id, 1]);
    // Escape while it stands aside closes it too, and the next one opens showing
    await page.keyboard.press("Enter"); await page.waitForTimeout(500);
    assert.equal(await tabToRegion(page, id), id);
    await page.keyboard.press("Escape"); await page.waitForTimeout(400);
    assert.equal((await sight(page)).open, false);
    assert.equal(await page.evaluate(() => document.querySelector(".is-homecol-aside") === null), true, "nothing is left standing aside for the next one");
    await page.keyboard.press("Enter"); await page.waitForTimeout(500);
    s = await sight(page);
    assert.deepEqual([s.showing, s.title], [true, true]);
    await page.close();
  });
}

test("(21) a resident with a phone: opening a place by key, held or pressed again, on its name or a link in it, sets nobody walking", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const near = new Set(townRegionMarks(SERVED.marks).filter(isWalkableTarget).map((m) => m.id));
  for (const [width, height] of [[390, 844], [1400, 900]]) {
    const page = await openMap({ resident: true, width, height });
    const id = (await page.evaluate((h) => [...document.querySelectorAll(h)].map((e) => e.getAttribute("data-id")), HIT)).find((i) => near.has(i));
    assert.equal(await tabToRegion(page, id), id);
    await page.keyboard.down("Enter"); await page.waitForTimeout(500);
    await page.keyboard.down("Enter"); await page.keyboard.down("Enter"); await page.keyboard.up("Enter");
    await page.waitForTimeout(500);
    assert.equal((await sight(page)).showing, true, "held, it opened and stayed");
    assert.equal(await walkWaiting(page), true, "and a walk is drawn, so the next lines are about it");
    if (width === 390) {
      assert.equal((await sight(page)).title, true);
      await page.keyboard.press("Enter"); await page.waitForTimeout(500);
    }
    // a link in the column: its Enter is the link's
    const link = await page.evaluate(() => {
      const c = document.querySelector(".wv-homecol-scroll") ?? document.querySelector(".wv-homecol"), a = document.createElement("a");
      a.href = "#rig"; a.textContent = "a link in the prose"; a.onclick = (e) => { e.preventDefault(); window.__followed = true; }; c.append(a); a.focus(); return document.activeElement === a;
    });
    assert.ok(link);
    await page.keyboard.press("Enter"); await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => window.__followed === true), true, "the link was followed");
    assert.deepEqual(page.walks, [], "and nobody set out");
    await page.close();
  }
});

test("(22) a finger and a mouse see no difference: the column a tap or a click opens is showing, and keeps the focus where it was", async (t) => {
  if (!chromium) return t.skip(unguarded);
  for (const opts of [{ touch: true, width: 390, height: 844 }, { width: 700, height: 844 }]) {
    const page = await openMap(opts);
    const ids = await page.evaluate((h) => [...document.querySelectorAll(h)].map((e) => e.getAttribute("data-id")), HIT);
    let at = null;
    for (const i of ids) if ((at = await clearPoint(page, i)) && at.y > 200) break;
    assert.ok(at);
    const view = (await seen(page)).view;
    if (opts.touch) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(1000);
    const s = await sight(page);
    assert.deepEqual([s.open, s.showing, s.title], [true, true, false]);
    assert.equal((await seen(page)).view, view, "and the map did not move");
    await page.close();
  }
});

test("(23) a place partly out of the pane is brought whole, by what is missing and no more", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap();
  const id = await tabToRegion(page);
  // dragged until two thirds of it are out over the left edge, then reached again by key
  const box = await page.evaluate(() => { const b = document.activeElement.getBoundingClientRect(), p = document.querySelector(".wv-minimap").getBoundingClientRect(); return { by: b.left - p.left + b.width * 0.66, right: p.right }; });
  await page.mouse.move(box.right - 60, 700); await page.mouse.down(); await page.mouse.move(box.right - 60 - box.by / 2, 700, { steps: 6 }); await page.mouse.move(box.right - 60 - box.by, 700, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(900);
  const share = await page.evaluate((i) => { const b = document.querySelector(`.wv-far-art-hit[data-id="${CSS.escape(i)}"]`).getBoundingClientRect(), p = document.querySelector(".wv-minimap").getBoundingClientRect(); return (b.right - p.left) / b.width; }, id);
  assert.ok(share > 0.1 && share < 0.7, `some of it is in the pane and some is not: ${share}`);
  assert.equal(await tabToRegion(page, id), id);
  await page.waitForTimeout(300);
  const s = await sight(page);
  assert.deepEqual([s.place, s.share], [id, 1]);
  const gap = await page.evaluate(() => { const b = document.activeElement.getBoundingClientRect(), p = document.querySelector(".wv-minimap").getBoundingClientRect(); return Math.min(b.left - p.left, p.right - b.right, b.top - p.top, p.bottom - b.bottom); });
  assert.ok(gap >= 11, `with room for its ring: ${gap}`);
  await page.close();
});

test("(24) a place whose picture is part faded wears its ring whole, over a picture still as faded as it was", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap();
  await tabToRegion(page);
  const r = await page.evaluate(() => {
    const e = document.activeElement, art = e.parentElement, fade = document.createElementNS("http://www.w3.org/2000/svg", "g");
    fade.setAttribute("class", "wv-art-fade"); fade.setAttribute("opacity", "0.5"); fade.setAttribute("style", "--art:0.5");
    art.replaceWith(fade); fade.append(art); e.focus();
    const on = [getComputedStyle(fade).opacity, getComputedStyle(art.querySelector("image")).opacity];
    e.blur();
    return { on, off: [getComputedStyle(fade).opacity, getComputedStyle(art.querySelector("image")).opacity], shown: e.matches(":focus-visible") };
  });
  assert.deepEqual(r.on, ["1", "0.5"]);
  assert.deepEqual(r.off, ["0.5", "1"]);
  assert.match(SOURCE, /class="wv-art-fade" opacity="\$\{a\}" style="--art:\$\{a\}"/, "and the page writes the share for that rule to read");
  await page.close();
});

test("(25) the page zoomed to 200% with the keyboard on a place and its column open: the place is still in sight", async (t) => {
  if (!chromium) return t.skip(unguarded);
  const page = await openMap({ width: 1440, height: 900 });
  const id = await pressFirstPlace(page);
  for (const [w, h] of [[720, 450], [1440, 900]]) {   // a page zoom is a smaller window in CSS pixels
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(900);
    const s = await sight(page);
    assert.deepEqual([s.open, s.showing, s.place], [true, w === 1440, id], `${w} wide`);
    assert.ok(s.share > (w === 1440 ? 0.99 : 0.5), `${w} wide: ${s.share}`);
  }
  await page.close();
});

test("(26) with the Filters panel open, no place the keyboard reaches is under it", async (t) => {
  if (!chromium) return t.skip(unguarded);
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const page = await openMap({ width, height });
    await page.evaluate(() => document.querySelector(".wv-filters-open").focus());
    await page.keyboard.press("Enter"); await page.waitForTimeout(500);
    const panel = () => page.evaluate(() => { const b = document.querySelector(".wv-dpanel")?.getBoundingClientRect(); return b && b.width > 0 ? { l: b.left, r: b.right, t: b.top, b: b.bottom } : null; });
    assert.ok(await panel(), "the panel is open");
    await tabToRegion(page);
    let met = 0;
    for (let i = 0; i < 12; i++) {
      const s = await sight(page);
      if (!s.place) break;
      met++;
      const p = await panel(), b = await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
      assert.ok(p, "it stays open");
      assert.ok(b.r <= p.l || b.l >= p.r || b.b <= p.t || b.t >= p.b, `${width}: ${s.what} is clear of the panel`);
      assert.equal(s.share, 1);
      await page.keyboard.press("Tab"); await page.waitForTimeout(80);
    }
    assert.ok(met >= 5, `${met} places met`);
    await page.close();
  }
});

for (const [width, height] of [[390, 844], [820, 900], [1440, 900]]) {
  test(`(27) ${width} wide, a press with no pointer: closing the column gives the keyboard to the place that was pressed`, async (t) => {
    if (!chromium) return t.skip(unguarded);
    const page = await openMap({ width, height });
    const id = await page.evaluate((h) => { const e = document.querySelector(h); e.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true })); return e.getAttribute("data-id"); }, HIT);
    await page.waitForTimeout(700);
    let s = await sight(page);
    assert.equal(s.showing, true);
    if (width < 1000) assert.equal(s.title, true, "it covers the map, so its name has the keyboard");
    else {
      assert.deepEqual([s.place, s.share], [id, 1], "beside the map: the keyboard is on the place, and it is in sight");
      for (let i = 0; i < 60 && !s.inCol; i++) { await page.keyboard.press("Tab"); s = await sight(page); }
      assert.equal(s.inCol, true, "Tab reaches the column");
    }
    await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    s = await sight(page);
    assert.deepEqual([s.open, s.place, s.share], [false, id, 1]);
    await page.close();
  });
}
