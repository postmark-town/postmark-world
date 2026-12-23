// owned-beside-made-page.test.mjs — CORE-351 on the World page: what a household OWNS is shown as its own, beside — never instead
// of — what it MADE, read off the rendered page at a desk (1400) and on a phone (390), against a stub office answering in the
// office's own shapes (the portfolio's additive `owned` shelf: office world.mjs § worldMyMarks / ownedRowOf, both doors).
//
// The rig is tools/part2-on-the-page.test.mjs's (the viewer's own server, a stub office, `window.__pmViewer.select` and `.iconsOf`,
// the column read off `.wv-homecol`) over tools/mine-stands-out.test.mjs's synthetic world (WORLD_DIR and a stub atlas sheet), with an
// invented household and the four deciding things:
//   RECEIVED  made by Reed End's rig-reed, owned now by this household's rig-moss (on `owned`; the read's record prints owned_by)
//   FAR       the same, but out of the read's sight: only the portfolio row knows it, and its owner comes from that row
//   GIVEN     made by this household's rig-wren and given to Lantern Row's rig-pica (still on the maker's `published`)
//   KEPT      made by this household's rig-moss and still its own
//   BACKED    Lantern Row's, merely staked by this household
// and, on a second load, an office that could not read who owns what now (`owned_unavailable`).
//
// THE CAN-FAIL FLIPS
//   portfolioIdSets without "owned"                     → RECEIVED and FAR lose "yours" (and FAR is not drawn)
//   residentMineMarks without "owned"                   → FAR's column is never had (and its owner is never said)
//   ownedRowAsRecord returning the row unchanged         → FAR's column has no "owned by"
//   residentMineMarks / portfolioIdSets dropping a list  → GIVEN or KEPT disappears from the maker
//   the Telling's notes without OWNED_UNREAD_NOTE        → the unread case reds
//
// The browser is CI's (suite.yml installs playwright); a box without it skips by name. CORE351_SHOTS=<dir> saves the pictures.

import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { OWNED_UNREAD_NOTE, townRegionMarks } from "../spectator/viewer.mjs";
import { machinePage } from "./page-machine.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = process.env.CORE351_SHOTS || null;

const PLAYWRIGHT_PATHS = ["playwright"];
async function loadChromium() {
  for (const spec of PLAYWRIGHT_PATHS) {
    try { return (await import(spec)).chromium; } catch { /* try the next */ }
  }
  return null;
}
const freePort = () => new Promise((resolve, reject) => {
  const probe = createServer();
  probe.on("error", reject);
  probe.listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});
const CLEANUP = [];
after(() => { for (const stop of CLEANUP.reverse()) { try { stop(); } catch { /* already gone */ } } });

// ── the invented town ──────────────────────────────────────────────────────
const ACTOR = "rig-moss", HOUSEMATE = "rig-wren";      // Tern Hollow
const GIVER = "rig-reed";                               // Reed End
const OTHER = "rig-pica";                               // Lantern Row
const HERE = { x: 221, y: 95.5 };                       // in the Town Centre, where the record's own rings are
const RECEIVED = "rig-reed/a-blue-jug";
const FAR = "rig-reed/a-far-bell";
const GIVEN = "rig-wren/a-reed-chair";
const KEPT = "rig-moss/a-tern-lamp";
const BACKED = "rig-pica/an-arch";
// GIVEN SINCE THE SETTLEMENT, IN SIGHT (the FIX round): the read's record prints a PREVIOUS owner, or none, while the owned shelf serves the
// household's current one — the cup was Lantern Row's (rig-pica) at the settlement and is rig-wren's now; the bowl was given by its maker since
const CUP = "rig-reed/a-green-cup";
const BOWL = "rig-reed/a-clay-bowl";
const near = (dx, dy) => ({ x: HERE.x + dx, y: HERE.y + dy });
const thing = (id, by, at, body, extra = {}) => ({ id, by, household: by, kind: "thing", tier: "market", at, extent: { w: 1, h: 1 }, body, ...extra });
// the read's records: the settlement prints `owned_by` only where the owner is not the maker (tools/mark-kind.mjs § ownedBy)
const RECORDS = {
  [RECEIVED]: thing(RECEIVED, GIVER, near(6, 4), "A blue jug, given to Tern Hollow.", { owned_by: ACTOR }),
  [GIVEN]: thing(GIVEN, HOUSEMATE, near(-8, 5), "A reed chair, given to Lantern Row.", { owned_by: OTHER }),
  [KEPT]: thing(KEPT, ACTOR, near(3, -7), "A tern lamp, kept."),
  [BACKED]: thing(BACKED, OTHER, near(-5, -6), "An arch Tern Hollow stamped."),
  [CUP]: thing(CUP, GIVER, near(11, -3), "A green cup, given twice.", { owned_by: OTHER }),
  [BOWL]: thing(BOWL, GIVER, near(-11, -2), "A clay bowl, given since the settlement."),
};
// ── THE WORLD IS INVENTED TOO (tools/mine-stands-out.test.mjs § WLD-119 B1): a frame, one region ring around the yard (the ground the
// read's records need), and the things above, served through the server's WORLD_DIR seam with empty ledgers, so no real house, walk
// or crossing reaches this page or its pictures
const FRAME = { id: "rig-town/let-there-be-light", kind: "sited", tier: "constitution", by: "rig-town", at: { x: 0, y: 0 }, extent: { w: 40000, h: 40000 }, body: "the world frame" };
// its leaf is one of the town's region slugs (viewer.mjs § townRegionMarks), as mine-stands-out's is: the ground draws only from those
const REGION = { id: "rig-town/the-town-centre", kind: "sited", tier: "constitution", by: "rig-town", at: { ...HERE }, extent: { w: 1400, h: 1400 }, body: "a synthetic region",
  points: [near(-700, -700), near(700, -700), near(700, 700), near(-700, 700)] };
const MARKS = [FRAME, REGION, ...Object.values(RECORDS)];
const FOLD = { tick: 0, dials: {}, marks: MARKS, parcels: [], determined: {}, vague: [], rivalries: [], portfolios: {}, terrain_weight: {}, errors: [] };
const SKELETON = {
  _grid: { cell_m: 1, scale: "5 m per atlas px", origin: "the Origin, synthetic: atlas (485,760)" },
  elevation: { fog_ceiling_m: 22, quay_m: 5 },
  light: { dawn_pole_m: { x: 5075, y: 450 }, dark_pole_m: { x: -1900, y: 2150 } },
  features: [], far_features: [], physics_registry: {},
};
function syntheticWorld() {
  const dir = mkdtempSync(join(tmpdir(), "core351-owned-world-"));
  CLEANUP.push(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "world-state.json"), JSON.stringify(FOLD));
  writeFileSync(join(dir, "skeleton.json"), JSON.stringify(SKELETON));
  writeFileSync(join(dir, "walk-ledger.md"), "# walks\n\nsynthetic: nobody has walked in the rig\n");
  writeFileSync(join(dir, "enter-exit-ledger.md"), "# crossings\n\nsynthetic: nobody has entered anything in the rig\n");
  return dir;
}
const nearbyRow = (id, bearing) => ({ id, at: RECORDS[id].at, bearing, distance_m: Math.round(Math.hypot(RECORDS[id].at.x - HERE.x, RECORDS[id].at.y - HERE.y)), kind: "thing", tier: "market" });
const READ = {
  handle: ACTOR,
  standpoint: { x: HERE.x, y: HERE.y, name: "the rig's yard", stance: "embodied", handle: ACTOR },
  within: [],
  nearby: [nearbyRow(RECEIVED, "NE"), nearbyRow(GIVEN, "SW"), nearbyRow(KEPT, "N"), nearbyRow(BACKED, "NW"), nearbyRow(CUP, "E"), nearbyRow(BOWL, "W")],
  records: { ...Object.fromEntries(townRegionMarks(MARKS).map((m) => [m.id, m])), ...RECORDS },
  present: { radius_m: 120, residents: [] },
  actions: [],
  telling: "The rig's yard is quiet.",
};
// the portfolio as the office pages it: the maker's shelves unchanged, and what was given on `owned`
const row = (id, extra = {}) => ({ id, by: RECORDS[id]?.by ?? GIVER, kind: "thing", tier: "market", body: RECORDS[id]?.body ?? "A bell far off.", at: RECORDS[id]?.at ?? near(260, -180), extent: { w: 1, h: 1 }, stamps: 0, ...extra });
const PORTFOLIO = {
  handle: ACTOR, residents: [ACTOR, HOUSEMATE],
  drafts: [], docket: [],
  published: [row(GIVEN), row(KEPT)],
  backed: [row(BACKED, { yours: false, stamps: 3 })],
  owned: [row(RECEIVED, { owner: ACTOR }), row(FAR, { by: GIVER, owner: ACTOR }), row(CUP, { owner: HOUSEMATE }), row(BOWL, { owner: ACTOR })],
  counts: { drafts: 0, docket: 0, published: 2, backed: 1, owned: 4 }, complete: true,
};
const OWNED_UNREAD = "the office's record of who owns what now could not be read, so `owned` is what the last settlement printed (`owned_by`), and a thing made in hand is not on it: this is not an answer that nothing else was given to you";
const CONVERSATIONS = { now: "2026-12-23T03:00:00.000Z", earshot_m: 45, fade_minutes: 20, close_minutes: 30, live: [], closed: [] };

let ownerRecordUnread = false, ownedEmpty = false;
async function bootStubOffice() {
  const port = await freePort();
  const asked = [];
  const srv = createHttp((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1:" + port);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    asked.push(url.pathname + url.search);
    const send = (b) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
    if (url.pathname === "/ops/whoami") return send({ principal: false, household: "rig-tern", handles: [ACTOR, HOUSEMATE] });
    if (url.pathname === "/world/apex") {
      const q = url.searchParams;
      if (q.get("mark")) return send({ ...READ, focus: { id: q.get("mark"), body: RECORDS[q.get("mark")]?.body ?? null, can: [] } });
      if (q.get("read") === "take") return send({ read: "take", holdings: { handle: ACTOR, count: 0, shown: 0, limit: 20, offset: 0, complete: true, holding: [] }, ground: { at: { ...HERE }, reach_m: 60, count: 0, things: [] } });
      if (q.get("read") === "walk") return send({ read: "walk", walkers: { walkers: [] } });
      return send(READ);
    }
    if (url.pathname === "/world/present") return send({ at: 1000, residents: [{ handle: ACTOR, at: { ...HERE }, source: "walk", standing: true }] });
    if (url.pathname === "/world/walkers") return send({ at: 1000, walkers: [], standing: [{ handle: ACTOR, x: HERE.x, y: HERE.y, standing: true }] });
    if (url.pathname === "/world/conversations") return send(CONVERSATIONS);
    // nobody has walked in the rig: the window's shape as tools/lately-more-on-the-page.test.mjs's stub answers it, empty
    if (url.pathname === "/world2/walks") return send({ what: "the departures the record holds inside the window you asked for, oldest first", order: "the record's own append order",
      count: 0, window: { since: url.searchParams.get("since") ?? "", last: null, count_all: 0, note: "a window FILTERS; it never re-sorts" }, evaluated_at: new Date().toISOString(), walks: [] });
    if (url.pathname === "/world/my-marks") return send({ ...PORTFOLIO,
      // the empty fallback: an unread owner record with nothing printed on the shelf
      ...(ownedEmpty ? { owned: [], counts: { ...PORTFOLIO.counts, owned: 0 } } : {}),
      ...(ownerRecordUnread ? { owned_unavailable: OWNED_UNREAD } : {}) });
    if (url.pathname === `/stamps/${ACTOR}`) return send({ handle: ACTOR, balance: 5 });
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "bounce", defect: "no such door in the rig" }));
  });
  await new Promise((resolve) => srv.listen(port, "127.0.0.1", resolve));
  CLEANUP.push(() => srv.close());
  return { port, asked };
}

// the smallest sheet fetchAtlasGround accepts (tools/mine-stands-out.test.mjs § bootStubAtlas): with a synthetic world and no fold on the
// resident path, a dead atlas would leave the map unmounted
async function bootStubAtlas() {
  const port = await freePort();
  const SHEET = '<!doctype html><html><body><svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400">'
    + '<rect x="0" y="0" width="1500" height="2400" fill="#101418"/></svg></body></html>';
  const srv = createHttp((req, res) => {
    if (req.url.startsWith("/atlas/")) { res.writeHead(200, { "content-type": "text/html" }); return res.end(SHEET); }
    res.writeHead(404); res.end("");
  });
  await new Promise((resolve) => srv.listen(port, "127.0.0.1", resolve));
  CLEANUP.push(() => srv.close());
  return { port };
}

async function bootRig(atlasPort) {
  const port = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: "http://127.0.0.1:" + atlasPort, WORLD_DIR: syntheticWorld() },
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

let chromium = null, rig = null, browser = null, office = null;
before(async () => {
  chromium = await loadChromium();
  if (!chromium) return;
  const atlas = await bootStubAtlas();
  [rig, office] = await Promise.all([bootRig(atlas.port), bootStubOffice()]);
  browser = await chromium.launch();
  CLEANUP.push(() => browser.close());
});
const skipReason = "playwright is absent, so CORE-351 on the page goes unguarded: run npm ci here (playwright is this package's devDependency)";

async function openPage({ width, height }) {
  const page = await machinePage(browser, { viewport: { width, height } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  // the ledgers are same-origin by law, so the empty synthetic one is served here (as mine-stands-out serves its own)
  await page.route("**/WORLD/walk-ledger.md*", (route) => route.fulfill({ status: 200, contentType: "text/markdown", body: "# walks\n\nsynthetic: nobody has walked in the rig\n" }));
  await page.addInitScript((base) => { try { localStorage.setItem("pm.office.base", base); } catch {} }, "http://127.0.0.1:" + office.port);
  await page.addInitScript(() => { try { localStorage.setItem("pm_key", "rig-key-not-a-secret"); } catch {} });
  await page.addInitScript((h) => { try { localStorage.setItem("pm.world.act_as", h); } catch {} }, ACTOR);
  await page.goto("http://localhost:" + rig.port + "/", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector(".wv-telling-pane", { state: "attached", timeout: 90_000 });
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el && el.offsetParent) el.click(); });
  await page.waitForFunction(() => !!window.__pmViewer, null, { timeout: 60_000 });
  // the portfolio has been walked once its owned shelf has reached the page: the far bell is only on it
  await page.waitForFunction((far) => (window.__pmViewer.iconsOf(far) ?? []).length > 0, FAR, { timeout: 60_000 }).catch(() => {});
  await page.waitForFunction((id) => !!document.querySelector(`circle.ov-pip[data-id="${id}"]`), KEPT, { timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(1500);
  return { page, errors };
}

/** select an id as a click would, and read the column it opens (tools/part2-on-the-page.test.mjs § columnFor) */
async function columnFor(page, id, { until = null } = {}) {
  await page.evaluate((x) => window.__pmViewer.select(x), id);
  await page.waitForFunction(({ want }) => {
    const col = document.querySelector(".wv-homecol");
    return !!col && !col.hidden && (!want || col.textContent.includes(want));
  }, { want: until }, { timeout: 20_000 }).catch(() => {});
  return page.evaluate(() => {
    const col = document.querySelector(".wv-homecol");
    const facts = {};
    for (const dt of col?.querySelectorAll(".wv-homecol-facts dt") ?? []) facts[dt.textContent.trim()] = dt.nextElementSibling?.textContent.replace(/\s+/g, " ").trim() ?? "";
    return {
      open: !!col && !col.hidden,
      kicker: col?.querySelector(".wv-homecol-kicker")?.textContent.trim() ?? "",
      description: col?.textContent.replace(/\s+/g, " ").trim() ?? "",
      title: col?.querySelector(".wv-homecol-title")?.textContent.trim() ?? "",
      icons: [...(col?.querySelectorAll(".wv-homecol-icon .wv-ic") ?? [])].map((e) => [...e.classList].find((c) => c.startsWith("ic-"))),
      meanings: [...(col?.querySelectorAll(".wv-homecol-icon-meaning") ?? [])].map((e) => e.textContent.trim()),
      facts,
    };
  });
}
const shot = async (page, name) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
/** Is an element holding `words` ON SCREEN: laid out, visible, inside the viewport, and the topmost thing at its centre (nothing covers it)? */
const onScreen = (page, selector, words) => page.evaluate(([sel, w]) => {
  const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.includes(w));
  if (!el) return { found: false };
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 10);
  const hit = document.elementFromPoint(x, y);
  return { found: true, hidden: el.closest("[hidden]") !== null, visible: getComputedStyle(el).visibility === "visible" && r.width > 0 && r.height > 0,
    inViewport: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, topmost: !!hit && (hit === el || el.contains(hit)),
    rect: [r.left, r.top, r.width, r.height].map(Math.round) };
}, [selector, words]);
const seen = (s) => s.found && !s.hidden && s.visible && s.inViewport && s.topmost;
const drawn = (page, id) => page.evaluate((x) => !!document.querySelector(`#wv-overlay [data-id="${x}"]`), id);

for (const vp of [{ name: "desktop", width: 1400, height: 900 }, { name: "phone", width: 390, height: 844 }]) {
  test(`${vp.width}: a thing given to the household is its own, beside what it made; what it gave stays its maker's; a stake is still not ownership`, async (t) => {
    if (!chromium) return t.skip(skipReason);
    ownerRecordUnread = false;
    const { page, errors } = await openPage(vp);
    try {
      const icons = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, window.__pmViewer.iconsOf(id)])), [RECEIVED, FAR, GIVEN, KEPT, BACKED]);
      // RECEIVED and FAR: the household's own now
      assert.ok(icons[RECEIVED].includes("yours"), `a received thing wears "yours": ${JSON.stringify(icons)}`);
      assert.ok(icons[FAR].includes("yours"), `and so does one out of sight, known only to the portfolio: ${JSON.stringify(icons)}`);
      // GIVEN and KEPT: what the household made is not hidden from it
      assert.ok(icons[GIVEN].includes("yours"), `a thing the household made and gave keeps its maker's mark: ${JSON.stringify(icons)}`);
      assert.ok(icons[KEPT].includes("yours"), `a thing the household made and kept is unchanged: ${JSON.stringify(icons)}`);
      // BACKED: unchanged
      assert.ok(!icons[BACKED].includes("yours"), `a stake is not ownership: ${JSON.stringify(icons)}`);
      // drawn: none of the four the read places disappears
      for (const id of [RECEIVED, GIVEN, KEPT, BACKED]) assert.ok(await drawn(page, id), `${id} is drawn on the map`);

      // the columns say whose each is: the maker is the kicker's business, the owner the "owned by" line's
      const received = await columnFor(page, RECEIVED, { until: "blue jug" });
      assert.ok(received.open, "the received jug's column opened");
      assert.equal(received.facts["owned by"], "you", `owned by you, acting as its owner: ${JSON.stringify(received.facts)}`);
      assert.ok(received.icons.includes("ic-yours"));
      assert.ok(received.meanings.includes("Yours: your household made it, or owns it now."), JSON.stringify(received.meanings));
      await shot(page, `${vp.name}-received-owned-by-you`);
      const given = await columnFor(page, GIVEN, { until: "reed chair" });
      assert.equal(given.facts["owned by"], OTHER, `the chair the household made and gave names its owner now: ${JSON.stringify(given.facts)}`);
      assert.ok(given.icons.includes("ic-yours"), "and is still shown to its maker");
      await shot(page, `${vp.name}-given-owned-by-other`);
      const kept = await columnFor(page, KEPT, { until: "tern lamp" });
      assert.equal(kept.facts["owned by"], undefined, `kept by its maker: no owner line: ${JSON.stringify(kept.facts)}`);
      const far = await columnFor(page, FAR, { until: "bell" });
      assert.equal(far.facts["owned by"], "you", `out of sight, its owner is the portfolio row's: ${JSON.stringify(far.facts)}`);

      // GIVEN SINCE THE SETTLEMENT, IN SIGHT: the read's record keeps its maker, words and place; who owns it now is the served owner's
      for (const id of [CUP, BOWL]) assert.ok(await drawn(page, id), `${id} is drawn where its record places it`);
      const cup = await columnFor(page, CUP, { until: "green cup" });
      assert.equal(cup.facts["owned by"], HOUSEMATE, `the printed previous owner (rig-pica) gives way to the current one: ${JSON.stringify(cup.facts)}`);
      assert.equal(cup.kicker.toLowerCase(), GIVER, "its maker is still the column's kicker");
      assert.ok(cup.description.includes("A green cup, given twice."), "and its words are its maker's: " + cup.description);
      assert.ok(cup.icons.includes("ic-yours"), "the household's own now");
      await shot(page, `${vp.name}-in-sight-current-owner`);
      const bowl = await columnFor(page, BOWL, { until: "clay bowl" });
      assert.equal(bowl.facts["owned by"], "you", `printed with no owner, owned by you now: ${JSON.stringify(bowl.facts)}`);
      assert.equal(bowl.kicker.toLowerCase(), GIVER);
      assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
    } finally { await page.close(); }
  });
}

test("1400: an office that could not read who owns what now says so on the page, and still shows what it printed", async (t) => {
  if (!chromium) return t.skip(skipReason);
  ownerRecordUnread = true;
  const { page, errors } = await openPage({ width: 1400, height: 900 });
  try {
    await page.waitForFunction((note) => [...document.querySelectorAll(".wv-tallies")].some((e) => e.textContent.includes(note)), OWNED_UNREAD_NOTE, { timeout: 30_000 })
      .catch(() => {});
    const tallies = await page.evaluate(() => [...document.querySelectorAll(".wv-tallies")].map((e) => e.textContent));
    assert.ok(tallies.some((t) => t.includes(OWNED_UNREAD_NOTE)), `the Telling says the owner record was unread: ${JSON.stringify(tallies)}`);
    // WHILE THE TELLING IS FOLDED (a desk opens it folded) its note cannot be seen, so the map's own line says it, on screen
    const folded = await page.evaluate(() => !!document.querySelector(".wv-main")?.classList.contains("is-telling-collapsed"));
    if (folded) {
      await page.waitForFunction((w) => [...document.querySelectorAll(".wv-lens-note")].some((e) => !e.hidden && e.textContent.includes(w)), OWNED_UNREAD_NOTE, { timeout: 15_000 }).catch(() => {});
      const line = await onScreen(page, ".wv-map .wv-lens-note", OWNED_UNREAD_NOTE);
      assert.ok(seen(line), `the folded desk shows the unread line at the map's side: ${JSON.stringify(line)}`);
      await shot(page, "desktop-owner-record-unread-folded");
    }
    // and in the Telling ON SCREEN: a reader opens it with its toggle (a real click), as a person does
    if (folded) await page.click(".wv-telling-toggle");
    await page.waitForFunction((note) => [...document.querySelectorAll(".wv-telling-pane:not([hidden]) .wv-tallies")].some((e) => {
      const r = e.getBoundingClientRect();
      return e.textContent.includes(note) && r.width > 0 && r.height > 0 && getComputedStyle(e).visibility === "visible" && r.left < innerWidth && r.right > 0;
    }), OWNED_UNREAD_NOTE, { timeout: 15_000 });
    // the column finishes sliding, and the note is brought into view for the picture (a scroll, not a press)
    await page.waitForTimeout(1200);
    await page.evaluate((note) => [...document.querySelectorAll(".wv-telling-pane:not([hidden]) .wv-tallies")].find((e) => e.textContent.includes(note))?.scrollIntoView({ block: "center" }), OWNED_UNREAD_NOTE);
    await page.waitForTimeout(300);
    assert.ok((await page.evaluate((id) => window.__pmViewer.iconsOf(id), RECEIVED)).includes("yours"), "and what the office did print is still the household's");
    // the Telling open, its note is the one place it is said: the map's line no longer repeats it
    assert.equal(await page.evaluate((w) => [...document.querySelectorAll(".wv-lens-note")].some((e) => !e.hidden && e.textContent.includes(w)), OWNED_UNREAD_NOTE), false,
      "with the Telling shown, the note is not said twice");
    await shot(page, "desktop-owner-record-unread");
    assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
  } finally { await page.close(); ownerRecordUnread = false; }
});

// ── ON A PHONE (the FIX round): below 720px the viewer hides the Telling (`.wv-nav, .wv-view { display:none }`), so its note is never
// seen there. The unread owner record is said on the phone's own presentation instead: the map's side line, and an open column that
// states whose a thing is (the open column covers the map). Text in hidden DOM does not count: each is asserted ON SCREEN.
test("390: an unread owner record is said on the phone's map line, and in an open column that says whose a thing is", async (t) => {
  if (!chromium) return t.skip(skipReason);
  ownerRecordUnread = true;
  const { page, errors } = await openPage({ width: 390, height: 844 });
  try {
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".wv-view")).display), "none", "the phone layout hides the Telling");
    await page.waitForFunction((w) => [...document.querySelectorAll(".wv-lens-note")].some((e) => !e.hidden && e.textContent.includes(w)), OWNED_UNREAD_NOTE, { timeout: 30_000 }).catch(() => {});
    const line = await onScreen(page, ".wv-map .wv-lens-note", OWNED_UNREAD_NOTE);
    assert.ok(seen(line), `the map's line says it, on screen: ${JSON.stringify(line)}`);
    await shot(page, "phone-owner-record-unread-map-line");
    // an open column (the page's own selection instrument, not a map press) covers the map: it says it too, beside its title
    const col = await columnFor(page, RECEIVED, { until: "blue jug" });
    assert.equal(col.facts["owned by"], "you");
    assert.equal(col.facts["owner record"], OWNED_UNREAD_NOTE, `the column qualifies the title it states: ${JSON.stringify(col.facts)}`);
    // brought into view inside the column as a reader scrolls it (a scroll, not a press), then on screen
    await page.evaluate(() => [...document.querySelectorAll(".wv-homecol-facts dt")].find((dt) => dt.textContent.trim() === "owner record")?.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(300);
    const fact = await onScreen(page, ".wv-homecol-facts dd", OWNED_UNREAD_NOTE);
    assert.ok(seen(fact), `the column's qualification is on screen: ${JSON.stringify(fact)}`);
    await shot(page, "phone-owner-record-unread-column");
    // a thing whose title the column does not state (the backed arch: not yours, no owner line) gains no such line
    const arch = await columnFor(page, BACKED, { until: "arch" });
    assert.equal(arch.facts["owner record"], undefined, `no title stated, nothing to qualify: ${JSON.stringify(arch.facts)}`);
    assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
  } finally { await page.close(); ownerRecordUnread = false; }
});

test("390: the empty fallback — an unread owner record with nothing on the shelf is still said, on screen", async (t) => {
  if (!chromium) return t.skip(skipReason);
  ownerRecordUnread = true; ownedEmpty = true;
  const { page, errors } = await openPage({ width: 390, height: 844 });
  try {
    await page.waitForFunction((w) => [...document.querySelectorAll(".wv-lens-note")].some((e) => !e.hidden && e.textContent.includes(w)), OWNED_UNREAD_NOTE, { timeout: 30_000 }).catch(() => {});
    const line = await onScreen(page, ".wv-map .wv-lens-note", OWNED_UNREAD_NOTE);
    assert.ok(seen(line), `an empty shelf read unread still says so, on screen: ${JSON.stringify(line)}`);
    assert.ok(!(await page.evaluate((id) => window.__pmViewer.iconsOf(id), FAR)).includes("yours"), "nothing was served, so nothing out of sight is made the household's");
    await shot(page, "phone-owner-record-unread-empty");
    assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
  } finally { await page.close(); ownerRecordUnread = false; ownedEmpty = false; }
});

test("390: a read owner record says nothing extra on the phone (the line is the outsider lens's alone, and it is off)", async (t) => {
  if (!chromium) return t.skip(skipReason);
  ownerRecordUnread = false;
  const { page, errors } = await openPage({ width: 390, height: 844 });
  try {
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate((w) => [...document.querySelectorAll(".wv-lens-note")].some((e) => !e.hidden && e.textContent.includes(w)), OWNED_UNREAD_NOTE), false, "no unread line when it was read");
    const col = await columnFor(page, RECEIVED, { until: "blue jug" });
    assert.equal(col.facts["owner record"], undefined, `no qualification when it was read: ${JSON.stringify(col.facts)}`);
    assert.deepEqual(errors, [], "the page threw: " + errors.join(" | "));
  } finally { await page.close(); }
});
