// hidden-walkers-poll.test.mjs — POS-2173: a World page nobody is looking at stops asking, and asks once when it is looked at again.
// suite-file-timeout: 240000
//
// Found on 31 December 2026 (POS-2164): an open World page, signed in with a resident chosen, asked `GET /world/apex?read=take` from
// its walkers timer whether or not its tab was hidden, the largest single job of the Office's read workers that evening. The issue's
// done line: "A hidden World page sends no `read=take`, and sends one when it is shown again. A test holds both." Alance (31 December,
// on the issue): the timer path is `pollWalkers` (`/world/walkers`, `/world/present`, `loadHands`' read=take), and "something an agent
// gave or took still shows soon after its person looks at the page again."
//
// THE RIG is part2-on-the-page.test.mjs's: the real page (spectator/server.mjs serves the same spectator/viewer.mjs the town's site
// stages at /world-engine/), a signed-in resident chosen (pm_key + act_as), and a stub office answering in the office's own shapes,
// which counts every request it is asked. Real time, because the walkers timer is armed at mount, before any test clock could be.
//
//   1. visible, the timer polls (the resident path's /world/present and /world/walkers)
//   2. hidden for longer than a tick, the timer path asks nothing: no walkers, no present, no read=take, no read=walk
//   3. shown again, it asks once: one read=take, though the last one was under HANDS_MS ago (a throttle never stands in for it),
//      and the two candies an agent gave while it was hidden show in the resident's column without a reload
//
// THE CAN-FAIL FLIPS: the timer's hidden check removed → 2 reds; the visibilitychange listener's ask removed → 3 reds (no read=take);
// its `fresh: true` removed → 3 reds (the throttle eats the ask, the column keeps 3 candies).
//
// The browser is CI's (suite.yml installs playwright); the box skips by name.

import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { townRegionMarks } from "../spectator/viewer.mjs";
import { machinePage } from "./page-machine.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SERVED = JSON.parse(readFileSync(join(ROOT, "WORLD/world-state.json"), "utf8"));
const TICK_MS = 15000;   // mountWalkers' interval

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

// the rig's own household, invented
const ACTOR = "rig-ash";
const HERE = { x: 221, y: 95.5 };   // in the Town Centre, where the record's own rings are
const BAG = "rig-ash/a-cloth-bag-one";
const RECORDS = {
  [BAG]: { id: BAG, by: ACTOR, household: ACTOR, kind: "thing", holder: true, capacity: 3, tier: "market", held_by: ACTOR, body: "A cloth bag." },
};
const READ = {
  handle: ACTOR,
  standpoint: { x: HERE.x, y: HERE.y, name: "the rig's yard", stance: "embodied", handle: ACTOR },
  within: [], nearby: [],
  records: { ...Object.fromEntries(townRegionMarks(SERVED.marks).map((m) => [m.id, m])), ...RECORDS },
  present: { radius_m: 120, residents: [] },
  actions: [{ action: "say", blurb: "Speak where you stand.", from: "the-town/resident", class: "resident", grant: "yours",
    fields: { text: "string" }, dispatches_to: "world_say" }],
  telling: "The rig's yard is quiet.",
};
/** world-hold.mjs § world_holdings and the ground in reach, as read: "take" answers; `candies` is what an agent has given */
const takeFor = (candies) => ({
  read: "take",
  holdings: { handle: ACTOR, count: 1, shown: 1, limit: 20, offset: 0, complete: true, holding: [{ thing: BAG, made_by: ACTOR }],
    kinds: { holder: ACTOR, count: candies, class: "candy", shows: `${candies} candies`, kinds: [{ kind: "candy", count: candies, shows: `${candies} candies` }] } },
  ground: { at: { ...HERE }, reach_m: 60, count: 1, things: [
    { thing: BAG, made_by: ACTOR, stands_at: { ...HERE }, place_from: "holder", distance_m: 0, holder: ACTOR, takeable: false }] },
});
const INVESTIGATED = { kind: "resident", handle: ACTOR, holds: [{ id: BAG, name: "A Cloth Bag", body: "A cloth bag." }] };
const CONVERSATIONS = { now: "2026-10-18T03:00:00.000Z", earshot_m: 45, fade_minutes: 20, hearable_since: "2026-10-17T22:00:00.000Z",
  close_minutes: 30, live: [], closed: [] };

async function bootStubOffice() {
  const port = await freePort();
  const asked = [];   // { at, path }
  const office = { port, asked, candies: 3 };
  const srv = createHttp((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1:" + port);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    asked.push({ at: Date.now(), path: url.pathname + url.search });
    const send = (b) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
    const q = url.searchParams;
    if (url.pathname === "/ops/whoami") return send({ principal: false, household: "rig-house", handles: [ACTOR] });
    if (url.pathname === "/world/apex") {
      if (q.get("investigate")) return send({ ...READ, investigated: INVESTIGATED });
      if (q.get("read") === "take") return send(takeFor(office.candies));
      if (q.get("read") === "walk") return send({ read: "walk", walkers: { walkers: [] } });
      if (q.get("explain") || q.get("mark")) return send({ error: "bounce", defect: "not in the rig" });
      return send(READ);
    }
    if (url.pathname === "/world/present") return send({ at: 1000, residents: [{ handle: ACTOR, at: { ...HERE }, source: "walk", standing: true }] });
    if (url.pathname === "/world/walkers") return send({ at: 1000, walkers: [], standing: [{ handle: ACTOR, x: HERE.x, y: HERE.y, standing: true }] });
    if (url.pathname === "/world/conversations") return send(CONVERSATIONS);
    if (url.pathname === "/world/my-marks") return send({ handle: ACTOR, drafts: [], docket: [], published: [], backed: [], complete: true,
      counts: { drafts: 0, docket: 0, published: 0, backed: 0 } });
    if (url.pathname === `/stamps/${ACTOR}`) return send({ handle: ACTOR, balance: 5 });
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "bounce", defect: "no such door in the rig" }));
  });
  await new Promise((resolve) => srv.listen(port, "127.0.0.1", resolve));
  CLEANUP.push(() => srv.close());
  return office;
}

async function bootRig() {
  const port = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: "http://127.0.0.1:1" }, stdio: ["ignore", "pipe", "pipe"],
  });
  CLEANUP.push(() => proc.kill());
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the rig did not announce itself in 30s")), 30_000);
    proc.stdout.on("data", (b) => { if (String(b).includes("localhost:" + port)) { clearTimeout(timer); resolve(); } });
    proc.on("exit", (code) => { clearTimeout(timer); reject(new Error("the rig exited " + code + " before serving")); });
  });
  return { port };
}

// the walkers timer's path, and only it: the town's bodies, earshot, the reader's walk, and the hands
const TIMER_PATH = [(p) => p.startsWith("/world/walkers"), (p) => p.startsWith("/world/present"),
  (p) => p.startsWith("/world/apex") && /[?&]read=(take|walk)\b/.test(p), (p) => p.startsWith("/world/holdings")];
const onTimerPath = (p) => TIMER_PATH.some((f) => f(p));
const since = (t, pred) => office.asked.filter((a) => a.at >= t && pred(a.path)).map((a) => a.path);
const isTake = (p) => p.startsWith("/world/apex") && /[?&]read=take\b/.test(p);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms, what) {
  const until = Date.now() + ms;
  while (Date.now() < until) { if (fn()) return; await sleep(200); }
  throw new Error(`waited ${ms} ms for ${what}; asked ${JSON.stringify(office.asked.slice(-30).map((a) => a.path))}`);
}
/** the tab hidden or shown as a browser does it: `document.hidden`, `visibilityState`, and the event */
const setHidden = (hidden) => page.evaluate((h) => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
  document.dispatchEvent(new Event("visibilitychange"));
}, hidden);
/** the resident's own column, as a click opens it: what the page says is in their hands, by kind */
async function byKind(want = null) {
  await page.evaluate((id) => window.__pmViewer.select(id), `walker:${ACTOR}`);
  await page.waitForFunction((w) => {
    const col = document.querySelector(".wv-homecol");
    return !!col && !col.hidden && (!w || col.textContent.includes(w));
  }, want, { timeout: 8_000 }).catch(() => {});
  return page.evaluate(() => {
    const col = document.querySelector(".wv-homecol");
    const dt = [...(col?.querySelectorAll(".wv-homecol-facts dt") ?? [])].find((d) => d.textContent.trim() === "by kind");
    return dt?.nextElementSibling?.textContent.replace(/\s+/g, " ").trim() ?? null;
  });
}

let chromium = null, rig = null, browser = null, office = null, page = null;
const errors = [];
before(async () => {
  chromium = await loadChromium();
  if (!chromium) return;
  [rig, office] = await Promise.all([bootRig(), bootStubOffice()]);
  browser = await chromium.launch();
  CLEANUP.push(() => browser.close());
  page = await machinePage(browser, { viewport: { width: 1400, height: 900 } });
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  await page.addInitScript((base) => { try { localStorage.setItem("pm.office.base", base); } catch {} }, "http://127.0.0.1:" + office.port);
  await page.addInitScript(() => { try { localStorage.setItem("pm_key", "rig-key-not-a-secret"); } catch {} });
  await page.addInitScript((h) => { try { localStorage.setItem("pm.world.act_as", h); } catch {} }, ACTOR);
  await page.route("**/viewer.mjs*", async (route) => { const r = await route.fetch(), t = await r.text(); const a = "      if (typeof document !== \"undefined\" && document.hidden) return;\n      pollWalkers();"; if (t.split(a).length !== 2) throw new Error("PROOF: the place in viewer.mjs was not found once"); await route.fulfill({ response: r, body: t.replace(a, () => "      pollWalkers();") }); });   // PROOF
  await page.goto("http://localhost:" + rig.port + "/", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector(".wv-telling-pane", { state: "attached", timeout: 90_000 });
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el && el.offsetParent) el.click(); });
  await page.waitForFunction(() => !!window.__pmViewer, null, { timeout: 60_000 });
  // the resident is chosen and settled: their read, then their hands, asked of the office
  await waitFor(() => office.asked.some((a) => isTake(a.path)), 60_000, "the resident's first read=take");
  await sleep(1500);
});

const skipReason = "playwright is absent, so the hidden-tab poll goes unguarded: run npm ci here (playwright is this package's devDependency)";

test("PROOF 6-new-asks-while-hidden-expect-red · visible, the walkers timer polls; hidden, its whole path asks nothing; shown again, it asks once, fresh, and the hands are today's", async (t) => {
  if (!chromium) return t.skip(skipReason);
  assert.equal(await byKind("3 candies"), "3 candies", "the premise: the resident's column says what is in their hands");

  // 1 · visible: the timer's own poll arrives within a tick (the resident path: earshot and the town's bodies)
  const visibleFrom = Date.now();
  // the page sends the two side by side, so either may arrive first, or have arrived just before the counting began: both are waited for (POS-2221)
  await waitFor(() => ["/world/present", "/world/walkers"].every((door) => since(visibleFrom, (p) => p.startsWith(door)).length > 0), TICK_MS + 5000,
    "a visible tick's /world/present and /world/walkers: the timer is live on this page");

  // the hands asked just now, so HANDS_MS (30 s) has not passed when the tab comes back: only a fresh ask can answer then
  const askedAt = Date.now();
  await page.evaluate(() => window.__pmViewer.handsAgain());
  await waitFor(() => since(askedAt, isTake).length > 0, 10_000, "the fresh read=take");
  // when the office was asked: the page's own HANDS_MS clock starts later (when the answer lands), so this is its floor
  const handsAt = office.asked.find((a) => a.at >= askedAt && isTake(a.path)).at;
  await sleep(500);

  // 2 · hidden for longer than a tick: an agent gives two candies meanwhile, and the timer's path asks nothing
  office.candies = 5;
  await setHidden(true);
  const hiddenFrom = Date.now();
  await sleep(TICK_MS + 2000);
  assert.deepEqual(since(hiddenFrom, onTimerPath), [],
    "POS-2173: \"A hidden World page sends no `read=take`\", nor the rest of the walkers timer's path (walkers, present, read=walk)");

  // 3 · shown again: one ask, fresh, though the last read=take was under HANDS_MS ago
  assert.ok(Date.now() - handsAt < 30_000, "the rig's own timing: the return is inside HANDS_MS of the last ask");
  const shownFrom = Date.now();
  await setHidden(false);
  await waitFor(() => since(shownFrom, isTake).length > 0, 10_000, "the read=take on being shown again");
  await sleep(2500);
  assert.equal(since(shownFrom, isTake).length, 1, "POS-2173: \"… and sends one when it is shown again\": one, not two");
  // sent beside the read=take, so it may arrive after it; the wait ends well before the timer's own next tick, which could not stand in for it
  await waitFor(() => since(shownFrom, (p) => p.startsWith("/world/present")).length >= 1, 2500, "the walkers poll, which runs once on return too");
  assert.equal(await byKind("5 candies"), "5 candies", "what an agent gave while it was hidden shows without a reload");
  assert.deepEqual(errors, [], "no page errors");
});
