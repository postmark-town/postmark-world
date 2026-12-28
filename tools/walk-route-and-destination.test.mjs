// walk-route-and-destination.test.mjs — POS-1563's two rulings, on the real local spectator with an INVENTED walker.
//   node --test tools/walk-route-and-destination.test.mjs        (browser: run it through the pod's heavy queue)
//
// Darko, 2026-12-12 (POS-1563's rulings):
//   /a "Own colour, with contrast protection: keep the colour that says whose route it is. Where a colour would vanish
//       over the ground it crosses (blue over water), the line gets an outline or halo in a contrasting colour. That
//       one check is built and walked over water."
//   /b "In the existing status line: the resident column's status reads 'on the way to [destination]' beside the
//       distance and arrival time. The old desk you hid stays hidden."
// Castle Solange's E3 (Erin, 11 December): a night-drive-blue route "disappears over the map's water", and the map
// never says "on the way to".
//
// THE RIG. The server's WORLD_DIR seam serves an invented world (mine-stands-out.test.mjs's shape): a frame, one
// region ring, a river the ground paints from the skeleton (`rig-river`, a channel), and the walk's destination on the
// far bank. A stub office signs the reader in as the invented household walker `rig-blue`, whose face colour is
// night-drive blue (served as residents-meta.json), walking from the near bank across the river to `the-ferry-steps`;
// a second invented resident, `rig-still`, stands. The walk ledger dates the walk at a crossing the clock has not
// reached, so the route stays whole whatever day this runs. Nothing is real: no tester is signed in, no walk is made.
//
// THE FALSIFIERS (each was run; see the PR body):
//   drop the halo line in walkPathsSVG                      → /a's rendered test reds (no halo under the route)
//   `region = moving ? walkingLabel(…)` in residentColumnView → /b's column test reds (no destination in the status)
//   `return walkingLabel(…)` at the top of walkingStatus     → /b's pure tests red
//   draw the pink leg whatever `routed` holds (the FIX undone) → the FIX's near-tier test reds (pink on top of rig-blue)
//   skip it for every own-household walker (`isOwnHandle`)     → the same test reds on rig-teal (its fallback line gone)
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { walkingLabel, walkingStatus, walkerDestinationName, townRegionMarks } from "../spectator/viewer.mjs";
import { machinePage } from "./page-machine.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// ── the invented world ─────────────────────────────────────────────────────
const TOWN = { x: 0, y: 0 };
const NIGHT_DRIVE_BLUE = "#1d3a78";
const FRAME = { id: "rig-town/let-there-be-light", kind: "sited", tier: "constitution", by: "rig-town", at: TOWN, extent: { w: 40000, h: 40000 }, body: "the world frame" };
const REGION = { id: "rig-town/the-town-centre", kind: "sited", tier: "constitution", by: "rig-town", at: TOWN, extent: { w: 1400, h: 1400 }, body: "a synthetic region",
  points: [{ x: -700, y: -700 }, { x: 700, y: -700 }, { x: 700, y: 700 }, { x: -700, y: 700 }] };
const STEPS = { id: "rig-town/the-ferry-steps", kind: "sited", tier: "market", by: "rig-town", at: { x: 0, y: 560 }, extent: { w: 60, h: 60 }, body: "stone steps on the far bank" };
const BOATHOUSE = { id: "rig-town/the-boathouse", kind: "sited", tier: "market", by: "rig-town", at: { x: 420, y: 560 }, extent: { w: 60, h: 60 }, body: "a boathouse on the far bank" };
const RIVER = { id: "rig-river", kind: "channel", centerline_m: [{ x: -900, y: 300, w_m: 180 }, { x: 900, y: 300, w_m: 180 }], receipt: "an invented river for the rig" };
// the river's ring on a mark linked by `feature`, as the town's own waters carry theirs (water-shapes-gen), so the ground
// paints it the way it paints the real river: a filled .wv-tg-water polygon, not the centreline fallback
const RIVER_MARK = { id: "rig-town/rig-river", kind: "sited", tier: "constitution", by: "rig-town", feature: RIVER.id, at: { x: 0, y: 300 }, extent: { w: 1800, h: 180 },
  points: [[-900, 210], [900, 210], [900, 390], [-900, 390]], body: "an invented river" };
const MARKS = [FRAME, REGION, RIVER_MARK, STEPS, BOATHOUSE];
const FROM = { x: 0, y: -300 };
const SKELETON = {
  _grid: { cell_m: 1, scale: "5 m per atlas px", origin: "the Origin, synthetic: atlas (485,760)" },
  elevation: { fog_ceiling_m: 22, quay_m: 5 },
  light: { dawn_pole_m: { x: 5075, y: 450 }, dark_pole_m: { x: -1900, y: 2150 } },
  features: [RIVER], far_features: [], physics_registry: {},
};
const FOLD = { tick: 0, dials: {}, marks: MARKS, parcels: [], determined: {}, vague: [], rivalries: [], portfolios: {}, terrain_weight: {}, errors: [] };
// THE FIX's two controls (lead's read at e746b10c), walking across the same river either side of rig-blue:
//   `rig-teal` is of the reader's household too but has no walk in the ledger, so no personal route is drawn for it:
//   its public pink line must stay; `rig-other` is of another household and HAS a ledger walk: its pink line stays too.
// They start on the near bank's edge, so the near tier's view over the river still holds rig-other (a body of another
// household is culled outside the drawn box; the household's own are drawn wherever they stand).
const TEAL_FROM = { x: -120, y: 120 }, OTHER_FROM = { x: 120, y: 120 };
const LEDGER = [
  "# the rig's walk ledger", "",
  `- 2026-12-12T12:00:00.000Z · rig-blue · from ${FROM.x},${FROM.y} · toward ${STEPS.at.x},${STEPS.at.y} · at 99999.0000 · within 60,60 · to ${STEPS.id} · pace 15`,
  `- 2026-12-12T12:00:00.000Z · rig-other · from ${OTHER_FROM.x},${OTHER_FROM.y} · toward ${OTHER_FROM.x},560 · at 99999.0000 · pace 15`, "",
].join("\n");
const WALKING = { handle: "rig-blue", x: FROM.x, y: FROM.y, moving: true, remaining_m: 860, eta_crossings: 0.06, toward: { ...STEPS.at }, mark_id: STEPS.id };
const TEAL = { handle: "rig-teal", ...TEAL_FROM, moving: true, remaining_m: 860, eta_crossings: 0.06, toward: { x: TEAL_FROM.x, y: 560 } };
const OTHER = { handle: "rig-other", ...OTHER_FROM, moving: true, remaining_m: 860, eta_crossings: 0.06, toward: { x: OTHER_FROM.x, y: 560 } };
const STILL = { handle: "rig-still", x: 200, y: -200, standing: true };
const META = { residents: {
  "rig-blue": { name: "Rig Blue", color: NIGHT_DRIVE_BLUE, household: "The Night-Drive House" },
  "rig-teal": { name: "Rig Teal", color: "#1d6f78", household: "The Night-Drive House" },
  "rig-other": { name: "Rig Other", color: "#7a4a1d", household: "The Other House" },
  "rig-still": { name: "Rig Still", color: "#c25a3a", household: "The Still House" },
} };

// ── /b, the pure half: the status sentence ─────────────────────────────────
test("POS-1563/b · a moving journey names its destination beside the distance and arrival, by the existing resolver", () => {
  const status = walkingStatus(WALKING, MARKS, {});
  const to = walkerDestinationName(WALKING, MARKS, {});
  assert.equal(status, `on the way to ${to} · ${walkingLabel(WALKING.remaining_m, WALKING.eta_crossings)}`);
  assert.match(status, /^on the way to .+ · 860 m to go, ETA /);
  // a changed destination changes the words, and only them
  const changed = { ...WALKING, toward: { ...BOATHOUSE.at }, mark_id: BOATHOUSE.id };
  assert.equal(walkingStatus(changed, MARKS, {}), `on the way to ${walkerDestinationName(changed, MARKS, {})} · ${walkingLabel(860, 0.06)}`);
  assert.notEqual(walkingStatus(changed, MARKS, {}), status, "a new destination is said");
  // a row that knows the destination but not the distance still says where it is going
  assert.equal(walkingStatus({ ...WALKING, remaining_m: undefined }, MARKS, {}), `on the way to ${to}`);
});

test("POS-1563/b · CONTROLS: nothing is guessed — an unresolved named target or a row with no target keeps today's sentence, never 'open ground'", () => {
  const unresolved = { ...WALKING, mark_id: "rig-town/a-place-the-page-has-not-loaded" };
  assert.equal(walkingStatus(unresolved, MARKS, {}), walkingLabel(860, 0.06), "a known target the page cannot resolve names nothing");
  assert.ok(!walkingStatus(unresolved, MARKS, {}).includes("open ground"));
  assert.equal(walkingStatus({ ...WALKING, mark_id: undefined, toward: undefined }, MARKS, {}), walkingLabel(860, 0.06), "no target, no toward: unchanged");
  assert.equal(walkingStatus({ handle: "x" }, MARKS, {}), "on the way", "unknown data: today's words");
  assert.equal(walkingStatus(null, MARKS, {}), "on the way");
});

// ── the rendered half ──────────────────────────────────────────────────────
const CLEANUP = [];
after(() => { for (const stop of CLEANUP.reverse()) { try { stop(); } catch { /* already gone */ } } });
const freePort = () => new Promise((resolve, reject) => {
  const probe = createServer();
  probe.on("error", reject);
  probe.listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});
function syntheticWorld() {
  const dir = mkdtempSync(join(tmpdir(), "pos1563-world-"));
  CLEANUP.push(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "world-state.json"), JSON.stringify(FOLD));
  writeFileSync(join(dir, "skeleton.json"), JSON.stringify(SKELETON));
  writeFileSync(join(dir, "walk-ledger.md"), LEDGER);
  writeFileSync(join(dir, "enter-exit-ledger.md"), "# crossings\n\nsynthetic: nobody has entered anything in the rig\n");
  return dir;
}
async function bootRig() {
  const port = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: "http://127.0.0.1:1", WORLD_DIR: syntheticWorld() }, stdio: ["ignore", "pipe", "pipe"],
  });
  CLEANUP.push(() => proc.kill());
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the rig did not announce itself in 30s")), 30_000);
    proc.stdout.on("data", (b) => { if (String(b).includes("localhost:" + port)) { clearTimeout(timer); resolve(); } });
    proc.on("exit", (code) => { clearTimeout(timer); reject(new Error("the rig exited " + code + " before serving")); });
  });
  return { port };
}
const READ = {
  handle: "rig-blue", standpoint: { ...FROM, name: "the near bank" }, within: [], nearby: [],
  // the resident path paints its ground from the read's records (viewer.mjs § allMarks), so the river's ring rides here
  // beside the region ring, as mine-stands-out's read carries its region for the same reason
  records: Object.fromEntries([...townRegionMarks(MARKS), RIVER_MARK, STEPS, BOATHOUSE].map((m) => [m.id, m])),
  telling: "The rig's air is clear.", present: { residents: [] },
};
async function bootStubOffice() {
  const port = await freePort();
  const srv = createHttp((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1:" + port);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    const send = (b) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
    if (url.pathname === "/ops/whoami") return send({ principal: "rig", handles: ["rig-blue", "rig-teal"] });
    if (url.pathname === "/world/my-marks") return send({ drafts: [], docket: [], published: [], backed: [], counts: { drafts: 0, docket: 0, published: 0, backed: 0 }, complete: true });
    if (url.pathname === "/world/apex") return send(READ);
    if (url.pathname === "/world/walkers") return send({ walkers: [WALKING, TEAL, OTHER], standing: [STILL] });
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "bounce", defect: "no such door in the rig" }));
  });
  await new Promise((resolve) => srv.listen(port, "127.0.0.1", resolve));
  CLEANUP.push(() => srv.close());
  return { port };
}

let chromium = null, rig = null, office = null, browser = null;
before(async () => {
  try { chromium = (await import("playwright")).chromium; } catch { chromium = null; }
  if (!chromium) return;
  [rig, office] = await Promise.all([bootRig(), bootStubOffice()]);
  browser = await chromium.launch();
  CLEANUP.push(() => browser.close());
});
// suite.yml's own words, written out (page-machine.test.mjs reads them in this source), so CI refuses a run in which this skipped
const skipReason = "NO PLAYWRIGHT — playwright is absent, so the halo over water and the column's destination go unguarded on a rendered page";

/** The page as the invented walker's household sees it, with the route drawn. Exported shape for the picture setup too. */
async function openPage(viewport = { width: 1440, height: 900 }) {
  const page = await machinePage(browser, { viewport });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  await page.route("**/world-engine/residents-meta.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(META) }));
  await page.addInitScript((base) => { try { localStorage.setItem("pm.office.base", base); localStorage.setItem("pm_key", "rig-key-not-a-secret"); localStorage.setItem("pm.world.act_as", "rig-blue"); } catch {} },
    "http://127.0.0.1:" + office.port);
  await page.goto("http://localhost:" + rig.port + "/", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector(".wv-telling-pane", { state: "attached", timeout: 90_000 });
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el && el.offsetParent) el.click(); });
  await page.waitForFunction(() => document.querySelector('#wv-walk-layer .wv-walk-path[data-handle="rig-blue"]'), null, { timeout: 60_000 });
  return { page, errors };
}

test("POS-1563/a · the walker's own blue route keeps its colour and carries a light halo where it crosses the painted river", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openPage();
  const seen = await page.evaluate(() => {
    const route = document.querySelector('#wv-walk-layer .wv-walk-path[data-handle="rig-blue"]');
    const halo = route?.previousElementSibling;
    const water = document.querySelector('.wv-tg-water[data-feature="rig-river"]');
    const cs = (el) => el ? getComputedStyle(el) : null;
    const at = (el) => el ? ["x1", "y1", "x2", "y2"].map((k) => el.getAttribute(k)).join(",") : null;
    // where the route crosses the river, in the screen's pixels: walk the route and ask the painted water's own fill
    let crossing = null;
    if (route && water) {
      const m = route.getScreenCTM(), inv = water.getScreenCTM().inverse(), svg = water.ownerSVGElement;
      const p = (x, y) => { const q = svg.createSVGPoint(); q.x = x; q.y = y; return q; };
      const [x1, y1, x2, y2] = ["x1", "y1", "x2", "y2"].map((k) => Number(route.getAttribute(k)));
      for (let i = 0; i <= 200; i++) {
        const s = p(x1 + (x2 - x1) * i / 200, y1 + (y2 - y1) * i / 200).matrixTransform(m);
        if (water.isPointInFill(p(s.x, s.y).matrixTransform(inv))) { crossing = { x: s.x, y: s.y, t: i / 200 }; break; }
      }
    }
    const rgb = (c) => (String(c).match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    return {
      routeStroke: route?.getAttribute("stroke"), routeComputed: rgb(cs(route)?.stroke),
      haloClass: halo?.getAttribute("class") ?? null, haloSameLine: at(halo) === at(route), haloHandle: halo?.getAttribute("data-handle") ?? null,
      haloStroke: rgb(cs(halo)?.stroke), haloWidth: parseFloat(cs(halo)?.strokeWidth ?? "0"), routeWidth: parseFloat(cs(route)?.strokeWidth ?? "0"),
      haloDash: cs(halo)?.strokeDasharray ?? null, routeDash: cs(route)?.strokeDasharray ?? null,
      haloPointer: cs(halo)?.pointerEvents ?? null, routePointer: cs(route)?.pointerEvents ?? null,
      // the water's paint: a flat fill, or (as the ground paints it) a gradient, read stop by stop where it is opaque
      waterColours: (() => {
        const fill = cs(water)?.fill ?? "";
        const ref = fill.match(/url\("?#([^")]+)"?\)/);
        if (!ref) return [rgb(fill)];
        return [...(document.getElementById(ref[1])?.querySelectorAll("stop") ?? [])]
          .filter((s) => Number(getComputedStyle(s).stopOpacity) >= 0.5).map((s) => rgb(getComputedStyle(s).stopColor));
      })(),
      waterTag: water?.tagName ?? null, crossing,
      raw: { route: cs(route)?.stroke, halo: cs(halo)?.stroke, water: cs(water)?.fill, waterOpacity: cs(water)?.fillOpacity },
      // what the ground drew, said in the failure message rather than guessed at
      ground: {
        water: document.querySelectorAll(".wv-tg-water").length, lines: document.querySelectorAll(".wv-tg-water-line").length,
        regions: document.querySelectorAll(".wv-tg-region").length,
        river: [...document.querySelectorAll('[data-feature="rig-river"], [data-src*="rig-river"]')].map((e) => `${e.tagName}.${e.getAttribute("class")} ${e.getAttribute("data-src")}`),
      },
      deskShown: (() => { const d = document.querySelector(".wv-walkdesk"); return !!d && getComputedStyle(d).display !== "none"; })(),
    };
  });
  // relative luminance and contrast ratio (WCAG 2), from the colours the page actually computed
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  await page.close();
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
  assert.equal(seen.routeStroke, NIGHT_DRIVE_BLUE, "the route keeps the walker's own colour");
  assert.ok(seen.waterTag, `the river is painted on the ground (the rig's water is real ground, not a stub); the ground drew ${JSON.stringify(seen.ground)}`);
  assert.ok(seen.crossing, "the route crosses the painted river");
  assert.equal(seen.routeComputed.length, 3, `the route's colour reads as rgb: ${JSON.stringify(seen.raw)}`);
  assert.ok(seen.waterColours.length && seen.waterColours.every((c) => c.length === 3), `the water's paint reads as colours: ${JSON.stringify(seen.raw)}`);
  const weakest = Math.min(...seen.waterColours.map((c) => ratio(seen.routeComputed, c)));
  assert.ok(weakest < 3, `the case the ruling names: blue alone is weak over this water (${weakest.toFixed(2)}:1)`);
  // THE PROTECTION
  assert.equal(seen.haloClass, "wv-walk-path-halo", "a halo sits immediately under the route");
  assert.ok(seen.haloSameLine, "on exactly the route's line");
  for (const c of seen.waterColours)
    assert.ok(ratio(seen.haloStroke, c) >= 4.5, `the halo stands out over every colour of the water (${ratio(seen.haloStroke, c).toFixed(2)}:1 against rgb(${c}))`);
  assert.ok(ratio(seen.haloStroke, seen.routeComputed) >= 4.5, `and the blue stands out on the halo (${ratio(seen.haloStroke, seen.routeComputed).toFixed(2)}:1)`);
  assert.ok(seen.haloWidth > seen.routeWidth, "wider than the route, so it shows either side of it");
  // and nothing else about the route changed: the dash, the pointer, the identity
  assert.equal(seen.haloDash, seen.routeDash, "the same dash, so the halo follows each dash");
  assert.equal(seen.routePointer, "none");
  assert.equal(seen.haloPointer, "none", "decoration takes no pointer");
  assert.equal(seen.haloHandle, null, "the route, not its halo, carries the walker's handle");
  assert.equal(seen.deskShown, false, "the old walk desk stays hidden");
});

// THE FIX at e746b10c (lead's read; brief line 20): nominal colours do not witness paint, so this reads what is PAINTED ON
// TOP where each walk crosses the river, at the near tier. Two readings, each per walker:
//   the stack: at points along the walker's line inside the water, document.elementsFromPoint, with the walk layer's lines
//     made hittable for the reading only (they are pointer-events:none, which a bare hit-test cannot see), and the topmost
//     walk-layer line taken;
//   the pixels: a screenshot of a thin strip down the same line inside the water, counted for the public pink and for the
//     walker's own blue.
// rig-blue's own route must be the top line and its blue must show with no pink; the controls must keep their pink line.
test("POS-1563 FIX · near tier, over the river: the household walker's own colour is the stroke on top; no route drawn, or another household, keeps the pink line", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openPage();
  const pane = await page.locator(".wv-minimap > svg").boundingBox();
  const water0 = await page.locator('.wv-tg-water[data-feature="rig-river"]').boundingBox();
  const route0 = await page.evaluate(() => { const r = document.querySelector('#wv-walk-layer .wv-walk-path[data-handle="rig-blue"]')?.getBoundingClientRect(); return r ? r.x + r.width / 2 : null; });
  // the camera, as a reader moves it: one drag brings rig-blue's crossing to the map's middle (clear of the page's own
  // controls along its left), then the wheel comes in at that point, which stays put under it
  const T = { x: pane.x + pane.width / 2, y: water0 ? water0.y + water0.height / 2 : pane.y + pane.height / 2 };
  const d = { x: T.x - (route0 ?? T.x), y: 0 };
  await page.mouse.move(T.x, T.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(T.x + d.x * i / 10, T.y + d.y * i / 10);
  await page.mouse.up();
  await page.waitForTimeout(600);
  await page.mouse.move(T.x, T.y);
  // notch by notch until the tier first reads near (just under its 1000 m across), so all three crossings stay on the
  // screen; crossing into the tier redraws the walk layer for that zoom
  const tierNow = () => page.evaluate(() => document.querySelector("#wv-overlay")?.getAttribute("data-tier"));
  for (let i = 0; i < 24 && (await tierNow()) !== "near"; i++) { await page.mouse.wheel(0, -240); await page.waitForTimeout(300); }
  await page.waitForFunction(() => document.querySelector("#wv-overlay")?.getAttribute("data-tier") === "near", null, { timeout: 30_000 });
  await page.waitForFunction(() => document.querySelector('#wv-walk-layer .wv-walk-path[data-handle="rig-blue"]'), null, { timeout: 30_000 });
  // …and whatever the camera did meanwhile, rig-blue's crossing is brought back to the map's middle by the same
  // gesture, measured again each time, until it holds still: the reading below needs all three crossings on the
  // screen. One drag computed before the camera had settled left rig-blue off the screen in the full CI suite
  // (World #498 at 42986890, run 49400753880: rig-blue at x ≈ -1, the other two under the page's own controls).
  const routeX = () => page.evaluate(() => { const r = document.querySelector('#wv-walk-layer .wv-walk-path[data-handle="rig-blue"]')?.getBoundingClientRect(); return r ? r.x + r.width / 2 : null; });
  let settled = null;
  for (let i = 0; i < 5 && !settled; i++) {
    const box = await page.locator(".wv-minimap > svg").boundingBox();
    const mid = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const x = await routeX();
    if (x === null) break;
    if (Math.abs(x - mid.x) <= 24) {
      await page.waitForTimeout(400);
      const again = await routeX();
      if (again !== null && Math.abs(again - x) < 1) settled = { x: again, mid: mid.x, tries: i + 1 };   // centred, and still
      continue;
    }
    const dx = mid.x - x;
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down();
    for (let k = 1; k <= 10; k++) await page.mouse.move(mid.x + dx * k / 10, mid.y);
    await page.mouse.up();
    await page.waitForTimeout(600);
  }
  // a camera that never settles is said as that, not as a reading of the water
  assert.ok(settled, `the camera settled with rig-blue's crossing at the map's middle within five measured drags (last x ${await routeX()})`);
  await page.mouse.move(1, 1);
  await page.waitForTimeout(1200);
  const HANDLES = ["rig-blue", "rig-teal", "rig-other"];
  const read = await page.evaluate((handles) => {
    const layer = document.querySelector("#wv-walk-layer");
    const water = document.querySelector('.wv-tg-water[data-feature="rig-river"]');
    const wr = water?.getBoundingClientRect();
    const lines = [...(layer?.querySelectorAll("line") ?? [])].filter((l) => l.getAttribute("x1") === l.getAttribute("x2"))
      .map((l) => { const r = l.getBoundingClientRect(); return { el: l, x: r.x + r.width / 2, top: r.y, bottom: r.y + r.height }; });
    const tag = (l) => `${l.getAttribute("class")}${l.getAttribute("data-handle") ? "[" + l.getAttribute("data-handle") + "]" : ""}`;
    // the stack, read with the walk layer's lines hittable for this reading only
    const lift = document.createElement("style");
    lift.textContent = "#wv-walk-layer line { pointer-events: stroke !important; }";
    document.head.appendChild(lift);
    const elementsAt = (x, y) => document.elementsFromPoint(x, y).slice(0, 6).map((e) => `${e.tagName}.${e.getAttribute("class")}`);
    const out = {};
    for (const h of handles) {
      const body = layer?.querySelector(`[data-handle="${h}"]:not(line)`)?.getBoundingClientRect();
      if (!body || !wr) { out[h] = { body: !!body, water: !!wr }; continue; }
      const cx = body.x + body.width / 2;
      const mine = lines.filter((l) => Math.abs(l.x - cx) < 6);
      const x = mine.length ? mine[0].x : cx;
      // the water's middle, on the screen
      const y0 = Math.max(wr.y + wr.height * 0.2, 1), y1 = Math.min(wr.y + wr.height * 0.8, innerHeight - 1);
      const tops = [];
      for (let i = 0; i <= 24; i++) {
        const y = y0 + (y1 - y0) * i / 24;
        if (!mine.some((l) => l.top <= y && y <= l.bottom)) continue;      // the line does not reach this far
        // the topmost element of the whole page there, so anything painted over the walk is seen too
        const hit = document.elementsFromPoint(x, y)[0];
        if (!hit) continue;
        const walkLine = hit.tagName === "line" && layer.contains(hit);
        // the ground itself on top (the water, the paper) means a dash's gap: no stroke there to judge
        const ground = !walkLine && !!hit.closest(".wv-minimap") && (hit.tagName === "svg" || /wv-tg-/.test(hit.getAttribute("class") ?? ""));
        if (ground) continue;
        tops.push(walkLine ? tag(hit) : `${hit.tagName}.${hit.getAttribute("class")}`);
      }
      const paint = (e) => { const c = getComputedStyle(e); return `${c.stroke}/${c.strokeOpacity}/${c.opacity}/${c.visibility}/${c.display}`; };
      const chain = (e) => { const a = []; for (let p = e.parentElement; p && p !== layer; p = p.parentElement) a.push(`${p.tagName}.${p.getAttribute("class")}${p.getAttribute("clip-path") ? "!clip" : ""}`); return a.join("<"); };
      const at = elementsAt(x, (y0 + y1) / 2);
      out[h] = { x, linesAtBody: mine.map((l) => `${tag(l.el)} ${Math.round(l.top)}..${Math.round(l.bottom)} ${paint(l.el)} in ${chain(l.el)}`), body: Math.round(body.y), at, tops, strip: { x: Math.round(x) - 3, y: Math.round(y0), w: 7, h: Math.round(y1 - y0) } };
    }
    lift.remove();
    return { out, water: wr ? `${Math.round(wr.y)}..${Math.round(wr.y + wr.height)}` : null, tier: document.querySelector("#wv-overlay")?.getAttribute("data-tier"), rings: layer?.querySelectorAll(".wv-walk-dest").length ?? 0,
      legs: layer?.querySelectorAll(".wv-walk-leg").length ?? 0, view: { w: innerWidth, h: innerHeight } };
  }, HANDLES);
  // the pixels, down each strip: the screenshot is decoded by a blank page's canvas (no image library in the tree)
  const shots = {};
  for (const h of HANDLES) {
    const s = read.out[h]?.strip;
    if (!s || s.x < 0 || s.x + s.w > read.view.w || s.h < 1) continue;     // off the screen: said in the failure, not shot
    const clip = { x: s.x, y: s.y, width: s.w, height: s.h };
    shots[h] = (await page.screenshot({ clip })).toString("base64");
  }
  await page.close();
  const decoder = await machinePage(browser, { viewport: { width: 64, height: 64 } });
  const pixels = await decoder.evaluate(async (shots) => {
    const out = {};
    for (const [h, b64] of Object.entries(shots)) {
      const img = new Image();
      img.src = "data:image/png;base64," + b64;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g2 = c.getContext("2d");
      g2.drawImage(img, 0, 0);
      const d = g2.getImageData(0, 0, c.width, c.height).data;
      let pink = 0, blue = 0;
      for (let i = 0; i < d.length; i += 4) {
        const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
        if (r > 150 && r - g > 60 && r > b) pink++;                         // the public pink, at its opacity over halo or water
        if (b > 110 && b - r > 35 && r < 140) blue++;                        // night-drive blue over its halo (the water's own blues are darker)
      }
      out[h] = { pink, blue, of: d.length / 4 };
    }
    return out;
  }, shots);
  await decoder.close();
  const why = JSON.stringify({ read, pixels });
  t.diagnostic(why);
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
  assert.equal(read.tier, "near", "read at the near tier");
  // THE WALKER'S OWN COLOUR IS ON TOP
  const blue = read.out["rig-blue"];
  assert.ok(blue?.tops?.length >= 3, `rig-blue's line was read inside the water: ${why}`);
  assert.ok(blue.tops.every((t) => t === "wv-walk-path[rig-blue]"), `the top line over the water is rig-blue's own route at every point read, not the pink leg: ${JSON.stringify(blue.tops)}`);
  assert.ok(!blue.linesAtBody.some((l) => l.startsWith("wv-walk-leg ")),`no duplicate pink line for a walker whose route was drawn: ${JSON.stringify(blue.linesAtBody)}`);
  assert.equal(pixels["rig-blue"]?.pink, 0, `no pink is painted down rig-blue's crossing: ${why}`);
  assert.ok(pixels["rig-blue"].blue > 0, `the walker's blue is painted there: ${why}`);
  // CONTROLS: the pink line stays where no personal route was drawn, and for another household
  for (const h of ["rig-teal", "rig-other"]) {
    const c = read.out[h];
    assert.ok(c?.tops?.length >= 3, `${h}'s line was read inside the water: ${why}`);
    assert.ok(c.tops.every((t) => t === "wv-walk-leg"), `${h}: the pink leg is its line over the water: ${JSON.stringify(c.tops)}`);
    assert.ok(pixels[h]?.pink > 0, `${h}: its pink is painted down its crossing: ${why}`);
  }
  assert.equal(read.legs, 2, `exactly the two controls draw a pink leg: ${why}`);
  assert.equal(read.rings, 3, `every mover keeps its destination ring, rig-blue's included: ${why}`);
});

test("POS-1563/b · the moving resident's column says where the walk is going beside its distance and arrival; a still resident's does not", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const { page, errors } = await openPage();
  const statusOf = async (handle) => {
    await page.evaluate((h) => window.__pmViewer.select(`walker:${h}`), handle);
    await page.waitForFunction((h) => document.querySelector(".wv-homecol-meta")?.closest("[data-handle], .wv-homecol")?.textContent?.length > 0, handle, { timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(500);
    return page.evaluate(() => ({
      meta: document.querySelector(".wv-homecol-meta")?.textContent?.trim() ?? null,
      deskShown: (() => { const d = document.querySelector(".wv-walkdesk"); return !!d && getComputedStyle(d).display !== "none"; })(),
      panels: document.querySelectorAll(".wv-homecol").length,
    }));
  };
  const walking = await statusOf("rig-blue");
  const still = await statusOf("rig-still");
  await page.close();
  assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
  const to = walkerDestinationName(WALKING, MARKS, {});
  assert.equal(walking.meta, `on the way to ${to} · ${walkingLabel(WALKING.remaining_m, WALKING.eta_crossings)}`, "the status names the destination beside the distance and arrival");
  assert.ok(still.meta != null && !/on the way/.test(still.meta), `a still resident's status is not a journey: ${still.meta}`);
  assert.equal(walking.deskShown, false, "the old walk desk stays hidden");
  assert.ok(walking.panels <= 1, "no second panel: the existing column carries it");
});
