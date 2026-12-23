// capture-fix.mjs — CORE-351 FIX-round before/after FRAMES ONLY (not a test, untracked, outside the tree). Derived from ../before/capture.mjs
// (left unchanged, the recorded source of the earlier frames); this adds the in-sight owner conflict (CUP, BOWL, copied from
// tools/owned-beside-made-page.test.mjs at 9e27fbc8) and the unread owner record on a phone, a folded desk and an empty shelf.
//
//   node capture.mjs <worldTree> <label> <outDir> <frames>
//     <label>   "base" or "candidate" (written into each file name and the manifest; it changes nothing the page does)
//     <frames>  comma list of: conflict, unread-phone, unread-phone-empty, unread-desktop-folded
//
// WHAT IS REUSED, said plainly: the invented household, its things, the stub office's answers, the synthetic world and the stub atlas
// sheet are the CANDIDATE's fixture, copied from tools/owned-beside-made-page.test.mjs at bacd3b63 (its rig is part2-on-the-page's
// over mine-stands-out's synthetic world). The browser is the tree's own playwright, the page lifecycle the tree's own
// tools/page-machine.mjs § machinePage, the viewer the tree's own spectator/server.mjs. Nothing candidate-only is imported: the only
// viewer import is townRegionMarks, which the base has. The unread note is looked for by its literal words, not by import.
// This is a capture driver: it asserts nothing about either renderer and is not an unchanged-base test run.

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [ROOT, LABEL, OUT, FRAMES_ARG] = process.argv.slice(2);
if (!ROOT || !LABEL || !OUT || !FRAMES_ARG) { console.error("usage: node capture.mjs <worldTree> <label> <outDir> <frames>"); process.exit(2); }
const FRAMES = new Set(FRAMES_ARG.split(","));
const { chromium } = await import(pathToFileURL(join(ROOT, "node_modules/playwright/index.mjs")).href);
const { machinePage } = await import(pathToFileURL(join(ROOT, "tools/page-machine.mjs")).href);
const { townRegionMarks } = await import(pathToFileURL(join(ROOT, "spectator/viewer.mjs")).href);
mkdirSync(OUT, { recursive: true });

const CLEANUP = [];
const cleanup = () => { for (const stop of CLEANUP.reverse()) { try { stop(); } catch { /* gone */ } } };
process.on("exit", cleanup);
const freePort = () => new Promise((resolve, reject) => {
  const probe = createServer();
  probe.on("error", reject);
  probe.listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});

// ── the candidate's invented fixture (tools/owned-beside-made-page.test.mjs at bacd3b63), verbatim in substance ──
const ACTOR = "rig-moss", HOUSEMATE = "rig-wren", GIVER = "rig-reed", OTHER = "rig-pica";
const HERE = { x: 221, y: 95.5 };
const CUP = "rig-reed/a-green-cup", BOWL = "rig-reed/a-clay-bowl";
const RECEIVED = "rig-reed/a-blue-jug", FAR = "rig-reed/a-far-bell", GIVEN = "rig-wren/a-reed-chair", KEPT = "rig-moss/a-tern-lamp", BACKED = "rig-pica/an-arch";
const near = (dx, dy) => ({ x: HERE.x + dx, y: HERE.y + dy });
const thing = (id, by, at, body, extra = {}) => ({ id, by, household: by, kind: "thing", tier: "market", at, extent: { w: 1, h: 1 }, body, ...extra });
const RECORDS = {
  [RECEIVED]: thing(RECEIVED, GIVER, near(6, 4), "A blue jug, given to Tern Hollow.", { owned_by: ACTOR }),
  [GIVEN]: thing(GIVEN, HOUSEMATE, near(-8, 5), "A reed chair, given to Lantern Row.", { owned_by: OTHER }),
  [KEPT]: thing(KEPT, ACTOR, near(3, -7), "A tern lamp, kept."),
  [BACKED]: thing(BACKED, OTHER, near(-5, -6), "An arch Tern Hollow stamped."),
  [CUP]: thing(CUP, GIVER, near(11, -3), "A green cup, given twice.", { owned_by: OTHER }),
  [BOWL]: thing(BOWL, GIVER, near(-11, -2), "A clay bowl, given since the settlement."),
};
const FRAME = { id: "rig-town/let-there-be-light", kind: "sited", tier: "constitution", by: "rig-town", at: { x: 0, y: 0 }, extent: { w: 40000, h: 40000 }, body: "the world frame" };
const REGION = { id: "rig-town/the-town-centre", kind: "sited", tier: "constitution", by: "rig-town", at: { ...HERE }, extent: { w: 1400, h: 1400 }, body: "a synthetic region",
  points: [near(-700, -700), near(700, -700), near(700, 700), near(-700, 700)] };
const MARKS = [FRAME, REGION, ...Object.values(RECORDS)];
const FOLD = { tick: 0, dials: {}, marks: MARKS, parcels: [], determined: {}, vague: [], rivalries: [], portfolios: {}, terrain_weight: {}, errors: [] };
const SKELETON = { _grid: { cell_m: 1, scale: "5 m per atlas px", origin: "the Origin, synthetic: atlas (485,760)" }, elevation: { fog_ceiling_m: 22, quay_m: 5 },
  light: { dawn_pole_m: { x: 5075, y: 450 }, dark_pole_m: { x: -1900, y: 2150 } }, features: [], far_features: [], physics_registry: {} };
const nearbyRow = (id, bearing) => ({ id, at: RECORDS[id].at, bearing, distance_m: Math.round(Math.hypot(RECORDS[id].at.x - HERE.x, RECORDS[id].at.y - HERE.y)), kind: "thing", tier: "market" });
const READ = {
  handle: ACTOR, standpoint: { x: HERE.x, y: HERE.y, name: "the rig's yard", stance: "embodied", handle: ACTOR }, within: [],
  nearby: [nearbyRow(RECEIVED, "NE"), nearbyRow(GIVEN, "SW"), nearbyRow(KEPT, "N"), nearbyRow(BACKED, "NW"), nearbyRow(CUP, "E"), nearbyRow(BOWL, "W")],
  records: { ...Object.fromEntries(townRegionMarks(MARKS).map((m) => [m.id, m])), ...RECORDS },
  present: { radius_m: 120, residents: [] }, actions: [], telling: "The rig's yard is quiet.",
};
const row = (id, extra = {}) => ({ id, by: RECORDS[id]?.by ?? GIVER, kind: "thing", tier: "market", body: RECORDS[id]?.body ?? "A bell far off.", at: RECORDS[id]?.at ?? near(260, -180), extent: { w: 1, h: 1 }, stamps: 0, ...extra });
const PORTFOLIO = {
  handle: ACTOR, residents: [ACTOR, HOUSEMATE], drafts: [], docket: [], published: [row(GIVEN), row(KEPT)],
  backed: [row(BACKED, { yours: false, stamps: 3 })], owned: [row(RECEIVED, { owner: ACTOR }), row(FAR, { by: GIVER, owner: ACTOR }), row(CUP, { owner: HOUSEMATE }), row(BOWL, { owner: ACTOR })],
  counts: { drafts: 0, docket: 0, published: 2, backed: 1, owned: 4 }, complete: true,
};
const OWNED_UNREAD = "the office's record of who owns what now could not be read, so `owned` is what the last settlement printed (`owned_by`), and a thing made in hand is not on it: this is not an answer that nothing else was given to you";
const NOTE_WORDS = "who owns what now could not be read, so what was given to your household is the last settlement's list";   // the candidate's note, by its words
const CONVERSATIONS = { now: "2026-12-23T03:00:00.000Z", earshot_m: 45, fade_minutes: 20, close_minutes: 30, live: [], closed: [] };
writeFileSync(join(OUT, `${LABEL}-payload.json`), JSON.stringify({ READ_nearby: READ.nearby, RECORDS, PORTFOLIO, OWNED_UNREAD, FOLD_marks: MARKS.map((m) => m.id) }, null, 2));

let ownerRecordUnread = false, ownedEmpty = false;
async function bootStubOffice() {
  const port = await freePort();
  const srv = createHttp((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1:" + port);
    res.setHeader("Access-Control-Allow-Origin", "*"); res.setHeader("Access-Control-Allow-Headers", "*"); res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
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
    if (url.pathname === "/world2/walks") return send({ what: "the departures the record holds inside the window you asked for, oldest first", order: "the record's own append order",
      count: 0, window: { since: url.searchParams.get("since") ?? "", last: null, count_all: 0, note: "a window FILTERS; it never re-sorts" }, evaluated_at: new Date().toISOString(), walks: [] });
    if (url.pathname === "/world/my-marks") return send({ ...PORTFOLIO, ...(ownerRecordUnread ? { owned_unavailable: OWNED_UNREAD } : {}), ...(ownedEmpty ? { owned: [], counts: { ...PORTFOLIO.counts, owned: 0 } } : {}) });
    if (url.pathname === `/stamps/${ACTOR}`) return send({ handle: ACTOR, balance: 5 });
    res.writeHead(404, { "content-type": "application/json" }); res.end(JSON.stringify({ error: "bounce", defect: "no such door in the rig" }));
  });
  await new Promise((resolve) => srv.listen(port, "127.0.0.1", resolve));
  CLEANUP.push(() => srv.close());
  return { port };
}
async function bootStubAtlas() {
  const port = await freePort();
  const SHEET = '<!doctype html><html><body><svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400"><rect x="0" y="0" width="1500" height="2400" fill="#101418"/></svg></body></html>';
  const srv = createHttp((req, res) => { if (req.url.startsWith("/atlas/")) { res.writeHead(200, { "content-type": "text/html" }); return res.end(SHEET); } res.writeHead(404); res.end(""); });
  await new Promise((resolve) => srv.listen(port, "127.0.0.1", resolve));
  CLEANUP.push(() => srv.close());
  return { port };
}
function syntheticWorld() {
  const dir = mkdtempSync(join(tmpdir(), "core351-before-world-"));
  CLEANUP.push(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "world-state.json"), JSON.stringify(FOLD));
  writeFileSync(join(dir, "skeleton.json"), JSON.stringify(SKELETON));
  writeFileSync(join(dir, "walk-ledger.md"), "# walks\n\nsynthetic: nobody has walked in the rig\n");
  writeFileSync(join(dir, "enter-exit-ledger.md"), "# crossings\n\nsynthetic: nobody has entered anything in the rig\n");
  return dir;
}
async function bootRig(atlasPort) {
  const port = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], { cwd: ROOT,
    env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: "http://127.0.0.1:" + atlasPort, WORLD_DIR: syntheticWorld() }, stdio: ["ignore", "pipe", "pipe"] });
  CLEANUP.push(() => proc.kill());
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the rig did not announce itself in 30s")), 30_000);
    proc.stdout.on("data", (b) => { if (String(b).includes("localhost:" + port)) { clearTimeout(timer); resolve(); } });
    proc.on("exit", (code) => { clearTimeout(timer); reject(new Error("the rig exited " + code + " before serving")); });
  });
  return { port };
}

const atlas = await bootStubAtlas();
const [rig, office] = await Promise.all([bootRig(atlas.port), bootStubOffice()]);
const browser = await chromium.launch();
CLEANUP.push(() => browser.close());

async function openPage({ width, height }) {
  const page = await machinePage(browser, { viewport: { width, height } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  await page.route("**/WORLD/walk-ledger.md*", (route) => route.fulfill({ status: 200, contentType: "text/markdown", body: "# walks\n\nsynthetic: nobody has walked in the rig\n" }));
  await page.addInitScript((base) => { try { localStorage.setItem("pm.office.base", base); } catch {} }, "http://127.0.0.1:" + office.port);
  await page.addInitScript(() => { try { localStorage.setItem("pm_key", "rig-key-not-a-secret"); } catch {} });
  await page.addInitScript((h) => { try { localStorage.setItem("pm.world.act_as", h); } catch {} }, ACTOR);
  await page.goto("http://localhost:" + rig.port + "/", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector(".wv-telling-pane", { state: "attached", timeout: 90_000 });
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el && el.offsetParent) el.click(); });
  await page.waitForFunction(() => !!window.__pmViewer, null, { timeout: 60_000 });
  await page.waitForFunction((id) => !!document.querySelector(`circle.ov-pip[data-id="${id}"]`), KEPT, { timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(2500);   // the portfolio walk and the reads settle (both renderers ask the same doors)
  const tourShown = await page.evaluate(() => !!document.querySelector(".wv-tour-scrim, .wv-tour") && [...document.querySelectorAll(".wv-tour-scrim, .wv-tour")].some((e) => e.getClientRects().length && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden"));
  return { page, errors, tourShown };
}
async function columnFor(page, id, want) {
  await page.evaluate((x) => window.__pmViewer.select(x), id);   // the page's own selection instrument (not a map press)
  await page.waitForFunction((w) => { const col = document.querySelector(".wv-homecol"); return !!col && !col.hidden && col.textContent.includes(w); }, want, { timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(600);
  return page.evaluate(() => {
    const col = document.querySelector(".wv-homecol");
    const facts = {};
    for (const dt of col?.querySelectorAll(".wv-homecol-facts dt") ?? []) facts[dt.textContent.trim()] = dt.nextElementSibling?.textContent.replace(/\s+/g, " ").trim() ?? "";
    return { open: !!col && !col.hidden, kicker: col?.querySelector(".wv-homecol-kicker")?.textContent.trim() ?? "", title: col?.querySelector(".wv-homecol-title")?.textContent.trim() ?? "",
      icons: [...(col?.querySelectorAll(".wv-homecol-icon .wv-ic") ?? [])].map((e) => [...e.classList].find((c) => c.startsWith("ic-"))),
      meanings: [...(col?.querySelectorAll(".wv-homecol-icon-meaning") ?? [])].map((e) => e.textContent.trim()), facts };
  });
}
async function openTelling(page, mobile) {
  // a real click on the Telling's own toggle where the pane is folded (as a reader opens it); on a phone, the same toggle if it is shown
  const folded = await page.evaluate(() => !!document.querySelector(".wv-main")?.classList.contains("is-telling-collapsed"));
  const toggleShown = await page.evaluate(() => { const t = document.querySelector(".wv-telling-toggle"); return !!t && t.getClientRects().length > 0 && getComputedStyle(t).visibility !== "hidden"; });
  let how = "already open";
  if (folded && toggleShown) { await page.click(".wv-telling-toggle"); how = "opened with a real click on its toggle"; }
  else if (folded) how = `folded, toggle not shown${mobile ? " on this phone layout" : ""}`;
  await page.waitForTimeout(1500);
  // bring the end of the visible Telling into view (where the tallies, and the candidate's note, sit): a scroll, not a press
  const view = await page.evaluate((words) => {
    const pane = document.querySelector(".wv-telling-pane:not([hidden])");
    const tallies = [...(pane?.querySelectorAll(".wv-tallies") ?? [])];
    const noted = tallies.find((e) => e.textContent.includes(words));
    const target = noted ?? tallies.at(-1) ?? pane?.lastElementChild ?? null;
    target?.scrollIntoView({ block: "center" });
    const r = noted?.getBoundingClientRect();
    return { pane: !!pane, paneVisible: !!pane && pane.getClientRects().length > 0 && getComputedStyle(pane).visibility === "visible",
      noteInDom: !!noted, noteOnScreen: !!r && r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0,
      talliesText: tallies.map((e) => e.textContent.replace(/\s+/g, " ").trim()) };
  }, NOTE_WORDS);
  await page.waitForTimeout(400);
  return { how, ...view };
}

// ── the FIX round's frames ───────────────────────────────────────────────────
// ON SCREEN, as the candidate's test means it: laid out, not under [hidden], visible, inside the viewport, and topmost at its centre.
// Measured by words, so it reads the same at either pin (the base has no such words, and says so with found:false).
const onScreen = (page, selector, words) => page.evaluate(([sel, w]) => {
  const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.includes(w));
  if (!el) return { found: false };
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 10));
  return { found: true, hidden: el.closest("[hidden]") !== null, visible: getComputedStyle(el).visibility === "visible" && r.width > 0 && r.height > 0,
    inViewport: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, topmost: !!hit && (hit === el || el.contains(hit)),
    rect: [r.left, r.top, r.width, r.height].map(Math.round) };
}, [selector, words]);
const seen = (s) => !!(s.found && !s.hidden && s.visible && s.inViewport && s.topmost);
const anywhere = (page) => onScreen(page, "body *:not(script):not(style)", NOTE_WORDS);   // the note's words, in any element at all
const shelfIds = [RECEIVED, FAR, GIVEN, KEPT, BACKED, CUP, BOWL];

const manifest = { label: LABEL, root: ROOT, frames: [] };
const VPS = { desktop: { width: 1400, height: 900, mobile: false }, phone: { width: 390, height: 844, mobile: true } };
const push = async (page, file, vp, extra, errors, tourShown) => {
  await page.screenshot({ path: join(OUT, file) });
  manifest.frames.push({ file, viewport: `${vp.width}x${vp.height}`, tourShown, ...extra,
    iconsOf: await page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, window.__pmViewer.iconsOf(id)])), shelfIds), errors });
};

for (const [vpName, vp] of Object.entries(VPS)) {
  // THE IN-SIGHT OWNER CONFLICT: the cup's record prints rig-pica, the household's owned row serves rig-wren; the bowl prints none, served rig-moss
  if (FRAMES.has("conflict")) {
    ownerRecordUnread = false; ownedEmpty = false;
    const { page, errors, tourShown } = await openPage(vp);
    for (const [id, want, tag] of [[CUP, "green cup", "cup-previous-owner"], [BOWL, "clay bowl", "bowl-no-printed-owner"]]) {
      const column = await columnFor(page, id, want);
      await push(page, `${LABEL}-${vpName}-in-sight-${tag}.png`, vp, { case: `in sight, given since the settlement (${tag})`, selected: id,
        how: "window.__pmViewer.select (the page's own instrument, not a map press)", printed_owned_by: RECORDS[id].owned_by ?? null,
        served_owner: PORTFOLIO.owned.find((r) => r.id === id).owner, column }, errors, tourShown);
    }
    await page.close();
  }
  // THE UNREAD OWNER RECORD where the Telling cannot be seen: a phone (hidden below 720px), and a desk with its Telling folded
  const unreadCases = vp.mobile
    ? [["unread-phone", false, "owner-record-unread-map-line"], ["unread-phone-empty", true, "owner-record-unread-empty"]]
    : [["unread-desktop-folded", false, "owner-record-unread-folded"]];
  for (const [frame, empty, tag] of unreadCases) {
    if (!FRAMES.has(frame)) continue;
    ownerRecordUnread = true; ownedEmpty = empty;
    const { page, errors, tourShown } = await openPage(vp);
    const layout = await page.evaluate(() => ({ viewDisplay: getComputedStyle(document.querySelector(".wv-view")).display,
      tellingFolded: !!document.querySelector(".wv-main")?.classList.contains("is-telling-collapsed") }));
    await page.waitForFunction((w) => [...document.querySelectorAll(".wv-lens-note")].some((e) => !e.hidden && e.textContent.includes(w)), NOTE_WORDS, { timeout: 10_000 }).catch(() => {});
    const mapLine = await onScreen(page, ".wv-map .wv-lens-note", NOTE_WORDS);
    const any = await anywhere(page);
    await push(page, `${LABEL}-${vpName}-${tag}.png`, vp, { case: `owner record unread (owned_unavailable served${empty ? ", owned empty" : ""}), no selection, no press`,
      layout, mapLine: { ...mapLine, seen: seen(mapLine) }, noteWordsAnywhereOnScreen: { ...any, seen: seen(any) } }, errors, tourShown);
    if (frame === "unread-phone") {
      const column = await columnFor(page, RECEIVED, "blue jug");
      await page.evaluate(() => [...document.querySelectorAll(".wv-homecol-facts dt")].find((dt) => dt.textContent.trim() === "owner record")?.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(300);
      const fact = await onScreen(page, ".wv-homecol-facts dd", NOTE_WORDS);
      await push(page, `${LABEL}-${vpName}-owner-record-unread-column.png`, vp, { case: "owner record unread, the received jug's column open", selected: RECEIVED,
        how: "window.__pmViewer.select (the page's own instrument, not a map press)", column, columnFact: { ...fact, seen: seen(fact) } }, errors, tourShown);
    }
    await page.close();
    ownerRecordUnread = false; ownedEmpty = false;
  }
}
writeFileSync(join(OUT, `${LABEL}-manifest.json`), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify(manifest.frames.map((f) => ({ file: f.file, tour: f.tourShown, col: f.column ? { kicker: f.column.kicker, facts: f.column.facts } : undefined,
  mapLine: f.mapLine?.seen, anywhere: f.noteWordsAnywhereOnScreen?.seen, columnFact: f.columnFact?.seen, layout: f.layout, errors: f.errors.length })), null, 1));
cleanup();
process.exit(0);
