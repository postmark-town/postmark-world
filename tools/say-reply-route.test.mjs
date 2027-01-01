// say-reply-route.test.mjs — POS-1602: the World page's real Reply route, and who the SAY sheet says spoke (the real viewer in a browser, an invented office).
//
// CrimsonLace, week 52 H6: the resident beside a human was named by raw handle, and so was a resident's own line, and "no Reply was found". Her pictures
// are the rail's SAY sheet and its heard list: receipts of what was just said, which have no Reply and are given none here. The Reply route is the
// conversation column: a press on a conversation's badge opens its reader (createCircleReader, canReply: canAct(), onReply: setReplyTarget), and a Reply
// there moves the ONE SAY sheet under that line (holdUnder). Every handle, name, place and word below is invented; nothing is a resident's.
//
//   1. desktop (1500 px): the badge, pressed with the pointer, opens the conversation; Reply on a line moves the same sheet from the rail to under it with
//      its draft and shoulder kept, and names the resident replied to by their name; Reply on another line moves it again; Clear sends it home to the rail;
//      a reply whose line is no longer drawn (another circle opened) sends it home; the draft is kept throughout; a line with no say id has no Reply
//   2. phone (390 px, touch): the same route by taps, with the voice kept; Clear stops replying and leaves the box in view where it is (the rail is not
//      shown on a phone); a line no longer drawn hands it back home, as on a desktop
//   3. a Spectator, and a reader signed out, are offered no Reply and no sheet
//   4. one human say ("yourself") from under a line goes through the flat say door (`human: true`, `with`, that line's id: the Site's Conversations box's
//      body; POS-1602's corrected route, the apex granting no human say), and the heard lines name a resident author and the companion a human's line
//      recorded by their names, a human by the name the office served, a resident the page has no name for by handle
//   5. the resident's own voice goes through the apex, unchanged; a human say the office refuses is drawn as refused and is never retried elsewhere
//   6. either door's answer is handled once, as the apex's always was: the creatures it served shown, the held reads asked again once; a refusal moves
//      nothing. The SAY receipt names who heard it as the heard lines do (4, 5)
//   10. a typed line stays when its sheet is taken away: Spectator and back, another resident, with the reply it answers; closed by its ×, said while the
//      sheet was away, or typed by somebody else who has signed out since, it does not come back (POS-2100)
//   12. the voice and the companion stay with a kept line, so that sent again it is the same say; an answer that came meanwhile is told
//
// The browser is CI's (suite.yml installs playwright); a box without it skips by name. POS1602_SHOTS=<folder> saves the pictures.

import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { townRegionMarks } from "../spectator/viewer.mjs";
import { machineContext, NO_PLAYWRIGHT } from "./page-machine.mjs";
import { TABLE, roomFind, circle50101, fullRoomPage } from "./circle-reader-fixtures.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = process.env.POS1602_SHOTS ?? null;   // a folder for the local pictures, never a prod page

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
const ACTOR = "rig-actor", MATE = "rig-mate";
// the Act As stands on a placed parcel the record chose, as tools/act-as-town-bodies.test.mjs stands its reader (derived, never pinned)
const SERVED = JSON.parse(readFileSync(join(ROOT, "WORLD/world-state.json"), "utf8"));
const HOUSE = SERVED.marks.filter((m) => m?.kind === "parcel" && m.at && Number.isFinite(m.at.x))
  .find((m) => m.at.x > -1500 && m.at.x < 4000 && m.at.y > -2800 && m.at.y < 7000) ?? null;
const STAND = { x: HOUSE?.at?.x ?? 0, y: HOUSE?.at?.y ?? 0 };
const ROOM = roomFind().find.room;
// the residents' record the page reads (residents-meta): the fixtures' speakers and the household, by invented names; "noe" has none
const META = {
  generated: "2026-12-14T00:00:00Z",
  residents: {
    [ACTOR]: { name: "Rig Actor", color: "#d65f3f", household: "Rig House" },
    [MATE]: { name: "Rig Mate", color: "#3fa7d6", household: "Rig House" },
    pica: { name: "Pica Marlowe", color: "#a05fd6" },
    seth: { name: "Seth Arden", color: "#5fd68a" },
    liv: { name: "Liv Tamsin", color: "#d6c25f" },
  },
};
const READ = {
  handle: ACTOR,
  standpoint: { ...STAND, name: "the rig's standpoint", stance: "embodied" },
  within: [], nearby: [], records: Object.fromEntries(townRegionMarks(SERVED.marks).map((m) => [m.id, m])),
  telling: "The rig's air is clear.",
  present: { residents: [] },
  // the law grants `say` here, so the rail offers it (actionPalette: served, and this viewer has its door)
  actions: [{ action: "say", dispatches_to: "world_say", grant: "yours", class: "say", blurb: "say something where you stand" }],
  // the bare read beside a resident (shoulderReadRequest): where they stand, in the office's place words
  you: { here: "Cave Interior", at: { ...STAND } },
};
// the room as the map's list holds it, at the standpoint, so its badge is on the opening view
const THREAD = {
  id: ROOM.id, place: ROOM.place, at: { x: STAND.x + 40, y: STAND.y + 20 }, extent: { x0: STAND.x + 30, y0: STAND.y + 10, x1: STAND.x + 50, y1: STAND.y + 30 },
  aboard: false, live: true, voice_count: 14, participants: ROOM.participants, started: ROOM.started, latest: ROOM.latest,
  voices: TABLE.slice(-3).map((l) => ({ handle: l.handle, said: l.said, at: l.at })),
};
// the room read: the fixture's three top circles, and one served line the office gave no say id (a stub with nothing to reply to)
const roomBody = () => {
  const r = roomFind();
  r.find.circles.elsewhere.push({ circle: "not-an-id", handle: "noe", opener: "a line the office kept without a say id", says: 1, people: 1, started: ROOM.latest, latest: ROOM.latest, read: null });
  return r;
};
// circle 50107 whole, so opening it leaves a reply held on 50101 with no line to stand under
const circle50107 = () => ({
  find: {
    circle: 50107, history: "complete", source: "record", room: ROOM,
    circle_read: {
      circle: 50107, path: [50107], says: 3, people: 2,
      lines: [{ ...TABLE[6], depth: 0 }, { ...TABLE[7], depth: 1 }, { ...TABLE[8], depth: 2 }],
      next: null, complete: true, budget: { bytes: 8192, used: 1200 },
    },
    sparks: null,
  },
});
// what the say verb answers (the flat door's whole body; the apex's `result`, which apexAct flattens): a resident's own line, a human's line beside a
// resident, a resident the page has no name for. `last` is the line just said, by whoever said it.
const SAY_ID = 70001;
// A say whose words name the moth is answered by it, as the Office's perceived wrapper answers any act a creature's ring holds (act-watch.mjs §
// perceived; `say` is a ring verb): its `creatures` on the say verb's own body, so the flat door's answer carries them bare and the apex's inside `result`.
// The moth has no token on this page, so the existing off-page note is what shows it.
const MOTH_LINE = "The Borrowed-Hand Moth turns its paper glove toward the voice.";
const creaturesFor = (text) => (/moth/i.test(String(text ?? "")) ? { creatures: [{ id: "rig-moth", kind: "moth", line: MOTH_LINE }] } : {});
const sayResult = ({ text = "", replyTo, last }) => ({
  ...creaturesFor(text),
  spoke: true, where: { place: "Cave Interior", x: STAND.x, y: STAND.y }, listeners: [MATE],
  said: { id: SAY_ID, ...(replyTo !== undefined ? { reply_to: replyTo } : {}) },
  voices: [
    { handle: MATE, standing: "resident", said: "The lamp is lit.", distance: "4 m", ago: "1 min ago" },
    { handle: "noe", standing: "resident", said: "Evening.", distance: "9 m", ago: "1 min ago" },
    { ...last, said: text, distance: "beside you", ago: "just now" },   // the office's own word within ten metres (src/voices.mjs § distanceWords)
  ],
});
const HUMAN_LINE = (beside) => ({ handle: "rig-person", standing: "human", speaker: "the human of Rig House", pronouns: "they/them", beside });
// THE OFFICE'S TWO DOORS, as Office 70a078fe keeps them (Rivet's read on POS-1602): the apex grants a resident's say and no human's; the flat say door
// takes a signed-in human's say beside one of the household's residents (`human: true`, `with`). A flat say whose words are REFUSE is refused (422),
// to see that a refusal is shown and never retried through the other door.
const HUMAN_REFUSED_AT_APEX = { error: "bounce", defect: "`say` isn't yours here: no class mark in reach grants it to the human", hint: "nothing was said" };
const answerSay = (door, body, authorized) => {
  if (!authorized) return [401, { error: "bounce", defect: "a voice needs a key" }];
  if (door === "/world/apex") {
    if (body?.do !== "say") return [422, { error: "bounce", defect: "not a say" }];
    if (body.as === "human") return [403, HUMAN_REFUSED_AT_APEX];
    if (![ACTOR, MATE].includes(body.handle)) return [403, { error: "bounce", defect: "not one of your residents" }];
    return [200, { did: "say", result: sayResult({ text: body.args?.text, replyTo: body.args?.reply_to, last: { handle: body.handle, standing: "resident" } }) }];
  }
  if (body?.human !== true || ![ACTOR, MATE].includes(body.with)) return [422, { error: "bounce", defect: "a human speaks beside one of the household's residents (with)" }];
  if (body.text === "REFUSE") return [422, { error: "bounce", defect: "the office refused this say", hint: "nothing was said" }];
  return [200, sayResult({ text: body.text, replyTo: body.reply_to, last: HUMAN_LINE(body.with) })];
};

// `keys`: each say's retry key (viewer sayKeeper), kept apart so a test compares the say itself; `landed`: the words on the record; `lose`: the office takes
// the say, writes it, and its answer never gets back ("drop" the connection, "page" a gateway's 504, "trip" the office's own 500; `{ raw }`, a 200 whose
// JSON says nothing about the say); `hold`: by the say's words, a promise that keeps its answer until the test lets it go; `turns`: what becomes
// of each say in the order they come, { end, gate }: "said", "refused", "lost" (it lands, its answer doesn't), "never" (dropped before the office has it),
// or "early" (refused before the office reads the key: a sign-in refused as 401, office src/server.mjs, so a spent key says nothing of it)
const OFFICE = { says: [], takes: 0, full: false, roomReads: [], keys: [], spent: new Set(), landed: [], lose: null, hold: {}, turns: [], shoulderFor: {}, v2: {} };   // takes: the held-read refresh an answered act asks for (loadHands, fresh), counted
// postmark#5395: with `full`, the room is a FULL one the office pages: 40 conversations, 10 named a page, the rest named by `elsewhere_next`
const fullRoomBody = (after) => {
  const r = fullRoomPage({ total: 40, size: 10, after });
  r.find.room = { ...ROOM };
  if (r.find.circles.elsewhere_next) r.find.circles.elsewhere_next.room = ROOM.id;
  return r;
};
async function bootStubOffice() {
  const port = await freePort();
  const srv = createHttp((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1:" + port);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    const send = (b, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
    if ((url.pathname === "/world/apex" || url.pathname === "/world/say") && req.method === "POST") {
      let raw = "";
      req.on("data", (c) => { raw += c; });
      req.on("end", () => {
        let body = null;
        try { body = JSON.parse(raw); } catch { /* recorded as null */ }
        const authorized = /^Bearer \S+/.test(String(req.headers.authorization ?? ""));
        const holder = url.pathname === "/world/apex" ? body?.args : body, key = holder?.nonce;
        if (holder) delete holder.nonce;
        OFFICE.keys.push(key);
        OFFICE.says.push({ door: url.pathname, body, authorized });
        const [code, answer] = answerSay(url.pathname, body, authorized), lose = OFFICE.lose, gate = OFFICE.hold[holder?.text];
        const late = (go) => (gate ? gate.then(go) : go());
        const turn = OFFICE.turns.shift();
        if (turn) {
          // as the office does, a spent key is read before anything else; a second receipt can be lost like a first one
          if (turn.end === "early") return turn.gate.then(() => send({ error: "bounce", code: 401, defect: "that key is not a house's: sign in again" }, 401));
          // the office's pacing answers before it reads the key too, in its own word (office src/bouncer.mjs: `error: "rate"`, not "bounce")
          if (turn.end === "rate") return turn.gate.then(() => send({ error: "rate", defect: "this key's write budget is 40 calls per minute; try again in 12 seconds", retry_after_s: 12 }, 429));
          const spent = OFFICE.spent.has(key), again = { ...(answer.result ?? answer), duplicate: true, nonce: key };
          if (!spent && (turn.end === "said" || turn.end === "lost")) { OFFICE.spent.add(key); OFFICE.landed.push(holder.text); }
          return turn.gate.then(() => {
            if (turn.end === "lost" || turn.end === "never") { res.writeHead(504, { "content-type": "text/html" }); return res.end("<html>504 Gateway Time-out</html>"); }
            if (spent) return send(answer.result ? { ...answer, result: again } : again);
            return turn.end === "refused" ? send({ error: "bounce", defect: "the reed ring is quiet" }, 422) : send(answer);
          });
        }
        if (code === 200 && key) {
          // (a browser may send a POST again by itself when a kept connection drops, so while it is dropping, every try of this say is dropped)
          if (OFFICE.lose === "drop") { if (!OFFICE.spent.has(key)) { OFFICE.spent.add(key); OFFICE.landed.push(holder.text); } return late(() => req.socket.destroy()); }
          // THE OFFICE'S RETRY KEY (postmark-office src/voices.mjs § THE RETRY KEY): a spent key answers with the first say's receipt, and says nothing
          if (OFFICE.spent.has(key)) { const again = { ...(answer.result ?? answer), duplicate: true, nonce: key }; return send(answer.result ? { ...answer, result: again } : again); }
          OFFICE.spent.add(key); OFFICE.landed.push(holder.text);
          if (OFFICE.lose === "once") { OFFICE.lose = null; return req.socket.destroy(); }
          if (OFFICE.lose === "page") { res.writeHead(504, { "content-type": "text/html" }); return res.end("<html>504 Gateway Time-out</html>"); }
          if (lose?.raw !== undefined) { res.writeHead(200, { "content-type": "application/json" }); return res.end(lose.raw); }
          if (OFFICE.lose === "trip") return send({ error: "bounce", code: 500, defect: "the world door tripped" }, 500);
        }
        late(() => send(answer, code));
      });
      return;
    }
    if (url.pathname === "/ops/whoami") return send({ principal: false, household: "rig-house", handles: [ACTOR, MATE] });
    if (url.pathname === "/world/my-marks") return send({ drafts: [], docket: [], published: [], backed: [], counts: { drafts: 0, docket: 0, published: 0, backed: 0 }, complete: true });
    if (url.pathname === "/world/apex") {
      if (url.searchParams.get("read") === "take") OFFICE.takes += 1;
      // POS-2152: the bare read beside a resident, held back or refused for one resident only (the Act-As resident's own reads are never touched)
      if (url.searchParams.get("read_shape") === "v2") { const h = url.searchParams.get("handle") ?? ""; OFFICE.v2[h] = (OFFICE.v2[h] ?? 0) + 1; }   // reads beside each resident, counted
      const late = url.searchParams.get("read_shape") === "v2" ? OFFICE.shoulderFor[url.searchParams.get("handle")] : null;
      if (late?.refuse) return setTimeout(() => send({ error: "bounce", defect: late.refuse }, 403), late.delay ?? 0);
      if (late?.delay) return setTimeout(() => send(READ), late.delay);
      return send(READ);
    }
    if (url.pathname === "/world/present") return send({ at: 187.5, residents: [] });
    if (url.pathname === "/world/walkers") return send({ at: 187.5, walkers: [], standing: [{ handle: ACTOR, x: STAND.x, y: STAND.y, standing: true }] });
    if (url.pathname === "/world/conversations") {
      if (url.searchParams.get("room") === ROOM.id) {
        OFFICE.roomReads.push(url.searchParams.get("after"));
        if (OFFICE.full) return send(fullRoomBody(url.searchParams.get("after")));
        return send(roomBody());
      }
      if (url.searchParams.get("circle") === "50101") return send(circle50101());
      if (url.searchParams.get("circle") === "50107") return send(circle50107());
      if (url.searchParams.has("room") || url.searchParams.has("circle")) return send({ error: "bounce", defect: "no such conversation in the rig" }, 422);
      return send({ now: ROOM.latest, earshot_m: 45, fade_minutes: 20, hearable_since: "2026-11-14T00:00:00.000Z", close_minutes: null, live: [THREAD], closed: [] });
    }
    send({ error: "bounce", defect: "no such door in the rig" }, 404);
  });
  await new Promise((resolve) => srv.listen(port, "127.0.0.1", resolve));
  CLEANUP.push(() => srv.close());
  return { port };
}
// the atlas the map's sheet is read from, as tools/act-as-town-bodies.test.mjs stubs it: one dark sheet
async function bootStubAtlas() {
  const port = await freePort();
  const SHEET = '<!doctype html><html><body><svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400"><rect x="0" y="0" width="1500" height="2400" fill="#101418"/></svg></body></html>';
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
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], { cwd: ROOT, env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: "http://127.0.0.1:" + atlasPort }, stdio: ["ignore", "pipe", "pipe"] });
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
const skipReason = `${NO_PLAYWRIGHT}: playwright is absent, so the World page's Reply route goes unguarded: run npm ci here (playwright is this package's devDependency)`;

const DESKTOP = { viewport: { width: 1500, height: 950 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
/** a fresh page on the real viewer; actAs: a resident, "__spectator__", or null (signed out) */
async function openViewer({ device = DESKTOP, actAs = ACTOR, meta = META, blockFonts = false } = {}) {
  const ctx = await machineContext(browser, device);
  const page = await ctx.newPage();
  page.once("close", () => { ctx.close().catch(() => {}); });
  page.__errors = [];
  page.on("pageerror", (e) => page.__errors.push(e.message.slice(0, 200)));
  await page.route("**/world-engine/residents-meta.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(meta) }));
  if (blockFonts) await page.route(/\.(woff2?|ttf|otf)(\?|$)/, (route) => route.abort());   // the fallback faces draw the page (POS-1612)
  await page.addInitScript((base) => { try { localStorage.setItem("pm.office.base", base); } catch {} }, "http://127.0.0.1:" + office.port);
  if (actAs) {
    await page.addInitScript(() => { try { localStorage.setItem("pm_key", "rig-key-not-a-secret"); } catch {} });
    await page.addInitScript((h) => { try { localStorage.setItem("pm.world.act_as", h); } catch {} }, actAs);
  }
  await page.goto("http://localhost:" + rig.port + "/", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector(".wv-telling-pane", { state: "attached", timeout: 90_000 });
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el && el.offsetParent) el.click(); });
  await page.waitForFunction(() => !!window.__pmViewer, null, { timeout: 60_000 });
  await waitOr(page, (id) => !!document.querySelector(`[data-convo="${id}"] .wv-convo-disc`), ROOM.id, 30_000);
  if (actAs && actAs !== "__spectator__") await page.waitForFunction(() => !!document.querySelector('.wv-actions:not([hidden]) [data-action-verb="say"]') || window.matchMedia("(max-width:720px)").matches, null, { timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(1000);
  return page;
}
/** what the page shows when a wait times out, so a red says why */
const pageNow = (page) => page.evaluate(() => ({
  badges: [...document.querySelectorAll("[data-convo]")].map((g) => g.getAttribute("data-convo")),
  layer: (() => { const l = document.querySelector("#wv-convo-layer"); return l ? { display: l.style.display, kids: l.childElementCount } : null; })(),
  map: !!document.querySelector(".wv-minimap > svg"), tier: document.querySelector("#wv-overlay")?.getAttribute("data-tier") ?? null,
  column: (() => { const c = document.querySelector(".wv-homecol"); return c ? { hidden: c.hidden, text: c.textContent.slice(0, 300), reader: c.querySelector("[data-circle-reader]")?.getAttribute("data-state") ?? null } : null; })(),
  actions: (() => { const a = document.querySelector(".wv-actions"); return a ? { hidden: a.hidden, verbs: [...a.querySelectorAll("[data-action-verb]")].map((b) => b.dataset.actionVerb), note: a.querySelector(".wv-actions-note")?.textContent ?? "" } : null; })(),
  choose: [...document.querySelectorAll("[data-choose]")].map((b) => b.getAttribute("data-choose")),
})).catch((e) => ({ unreadable: e.message }));
const waitOr = async (page, fn, arg, timeout) => {
  try { await page.waitForFunction(fn, arg, { timeout }); }
  catch (e) { throw new Error(`${e.message.split("\n")[0]} — the page: ${JSON.stringify(await pageNow(page))} — errors: ${JSON.stringify(page.__errors)}`); }
};
const shot = async (page, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, name + ".png") }); } };

/** a real press where the element is on screen: the pointer on a desktop, a tap on a phone (never a dispatched event) */
async function press(page, selector, { phone = false } = {}) {
  const el = page.locator(selector).first();
  await el.scrollIntoViewIfNeeded();
  const box = await el.boundingBox();
  assert.ok(box, `${selector} is on the page to press`);
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (phone) await page.touchscreen.tap(x, y);
  else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); }
}
/** the badge's own disc, pressed: the conversation opens in the column, its reader drawing the room's circles */
async function openConversation(page, { phone = false } = {}) {
  const disc = await page.evaluate((id) => { const r = document.querySelector(`[data-convo="${id}"] .wv-convo-disc`)?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, inView: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth } : null; }, ROOM.id);
  assert.ok(disc?.inView, "the conversation's badge is on the opening view: " + JSON.stringify(disc));
  if (phone) await page.touchscreen.tap(disc.x, disc.y);
  else { await page.mouse.move(disc.x, disc.y); await page.mouse.down(); await page.mouse.up(); }
  // a contested point (a body or a mark under the badge) offers the existing chooser first, as for any mark; its row is the same route
  // (tools/conversation-pages.test.mjs test 7)
  await page.waitForFunction((id) => !!document.querySelector(".wv-homecol:not([hidden]) [data-circle-reader]") || !!document.querySelector(`[data-choose="convo:${id}"]`), ROOM.id, { timeout: 10_000 }).catch(() => {});
  if (await page.$(`[data-choose="convo:${ROOM.id}"]`)) await press(page, `[data-choose="convo:${ROOM.id}"]`, { phone });
  await waitOr(page, () => !!document.querySelector('.wv-homecol:not([hidden]) [data-circle-reader] [data-circle-stub]'), null, 20_000);
}
/** where the one SAY sheet is, and what it holds */
const sheetState = (page) => page.evaluate(() => {
  const sheets = [...document.querySelectorAll(".wv-say-sheet")];
  const s = sheets[0] ?? null;
  if (!s) return { count: 0 };
  const r = s.getBoundingClientRect();
  const reply = s.querySelector(".wv-say-reply");
  return {
    count: sheets.length,
    same: !!window.__pos1602Sheet && s === window.__pos1602Sheet,
    home: !!s.parentElement?.matches(".wv-actions-host"),
    under: s.closest("[data-circle-reader] [data-say]")?.getAttribute("data-say") ?? null,
    inColumn: !!s.closest(".wv-homecol"),
    shown: typeof s.checkVisibility === "function" ? s.checkVisibility() : !!s.offsetParent,
    onScreen: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
    draft: s.querySelector(".wv-say-text")?.value ?? null,
    voice: s.querySelector('.wv-say-who-opt[aria-pressed="true"]')?.dataset.sayVoice ?? null,
    beside: s.querySelector(".wv-say-shoulder-pick")?.value ?? null,
    replying: reply && !reply.hidden ? reply.querySelector(".wv-say-reply-text")?.textContent ?? "" : null,
  };
});
const markSheet = (page) => page.evaluate(() => { window.__pos1602Sheet = document.querySelector(".wv-say-sheet"); return !!window.__pos1602Sheet; });
const replyButtons = (page) => page.evaluate(() => [...document.querySelectorAll(".wv-homecol [data-circle-reader] .cr-reply")].map((b) => b.getAttribute("data-reply")));
const linesWithoutId = (page) => page.evaluate(() => [...document.querySelectorAll('.wv-homecol [data-circle-reader] li[data-say=""], .wv-homecol [data-circle-reader] li[data-say-plain]')]
  .map((li) => ({ said: li.querySelector(".cr-said")?.textContent ?? "", reply: !!li.querySelector(":scope > .cr-reply") })));

test("1. desktop: the badge opens the conversation; Reply moves the one sheet under the line with its draft and shoulder; Clear and a lost line send it home", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const page = await openViewer();
  // the sheet as the rail opens it, with a draft and a companion who is not the Act As
  await press(page, '.wv-actions [data-action-verb="say"]');
  await page.waitForSelector(".wv-say-sheet .wv-say-text", { timeout: 10_000 });
  assert.ok(await markSheet(page));
  await page.locator(".wv-say-sheet .wv-say-text").click();
  await page.keyboard.type("a draft that travels");
  await page.locator(".wv-say-sheet .wv-say-shoulder-pick").selectOption(MATE);
  let s = await sheetState(page);
  assert.deepEqual([s.home, s.draft, s.voice, s.beside, s.replying], [true, "a draft that travels", "human", MATE, null], "the sheet starts at home, in the rail: " + JSON.stringify(s));
  await shot(page, "desktop-1-rail-sheet");

  await openConversation(page);
  assert.deepEqual((await replyButtons(page)).sort(), ["50101", "50107", "50114"], "every served top statement with a say id has a Reply, and only those");
  const plain = await linesWithoutId(page);
  assert.ok(plain.some((l) => /without a say id/.test(l.said)), "the stub with no say id is drawn: " + JSON.stringify(plain));
  assert.ok(plain.every((l) => !l.reply), "and has no Reply");
  await shot(page, "desktop-2-column-open");

  await press(page, '.wv-homecol .cr-reply[data-reply="50101"]');
  await page.waitForFunction(() => document.querySelector(".wv-say-sheet")?.closest("[data-circle-reader] [data-say]")?.getAttribute("data-say") === "50101", null, { timeout: 10_000 }).catch(() => {});
  s = await sheetState(page);
  assert.equal(s.count, 1, "one sheet, never a second");
  assert.ok(s.same, "the SAME sheet node moved: " + JSON.stringify(s));
  assert.deepEqual([s.under, s.inColumn, s.home], ["50101", true, false], "under the pressed line, in the column");
  assert.ok(s.shown && s.onScreen, "and in view there");
  assert.deepEqual([s.draft, s.voice, s.beside], ["a draft that travels", "human", MATE], "the draft, the voice and the companion came with it");
  assert.equal(s.replying, "replying to Pica Marlowe: Welcome, everyone! Sorbet's on the counter…", "the resident replied to, by their name");
  await shot(page, "desktop-3-reply-under-line");

  await press(page, '.wv-homecol .cr-reply[data-reply="50107"]');
  await page.waitForFunction(() => document.querySelector(".wv-say-sheet")?.closest("[data-circle-reader] [data-say]")?.getAttribute("data-say") === "50107", null, { timeout: 10_000 }).catch(() => {});
  s = await sheetState(page);
  assert.deepEqual([s.count, s.same, s.under, s.draft, s.beside], [1, true, "50107", "a draft that travels", MATE], "Reply on another line moves it again: " + JSON.stringify(s));
  assert.match(s.replying ?? "", /^replying to noe: Anyone heading/, "a resident the page holds no name for, by handle");

  await press(page, ".wv-say-sheet .wv-say-reply-clear");
  await page.waitForFunction(() => !!document.querySelector(".wv-say-sheet")?.parentElement?.matches(".wv-actions-host"), null, { timeout: 10_000 }).catch(() => {});
  s = await sheetState(page);
  assert.deepEqual([s.count, s.same, s.home, s.under, s.replying], [1, true, true, null, null], "Clear: the same sheet is home in the rail, replying to nobody: " + JSON.stringify(s));
  assert.deepEqual([s.draft, s.beside], ["a draft that travels", MATE], "with its draft and companion");
  await shot(page, "desktop-4-clear-home");

  await press(page, '.wv-homecol .cr-reply[data-reply="50101"]');
  await page.waitForFunction(() => document.querySelector(".wv-say-sheet")?.closest("[data-circle-reader] [data-say]")?.getAttribute("data-say") === "50101", null, { timeout: 10_000 }).catch(() => {});
  assert.equal((await sheetState(page)).under, "50101");
  await press(page, '.wv-homecol [data-circle-open="50107"]');
  await waitOr(page, () => !!document.querySelector('.wv-homecol [data-circle-reader][data-state="circle"] li[data-say="50107"]'), null, 10_000);
  await page.waitForFunction(() => !!document.querySelector(".wv-say-sheet")?.parentElement?.matches(".wv-actions-host"), null, { timeout: 10_000 }).catch(() => {});
  s = await sheetState(page);
  assert.deepEqual([s.count, s.same, s.home, s.under], [1, true, true, null], "its line no longer drawn, the same sheet went home: " + JSON.stringify(s));
  assert.deepEqual([s.draft, s.beside], ["a draft that travels", MATE], "with its draft and companion");
  assert.ok(!(await replyButtons(page)).includes("50101") && (await replyButtons(page)).includes("50107"), "the circle opened is 50107's, with its own Reply");
  await shot(page, "desktop-5-lost-line-home");
  assert.deepEqual(page.__errors, [], "no page errors");
  await page.close();
});

test("2. phone: the badge, tapped, opens the conversation; Reply moves the one sheet under the line with its voice and draft; Clear leaves it in view; a lost line sends it home", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const page = await openViewer({ device: PHONE });
  assert.equal((await sheetState(page)).count, 0, "no sheet open yet (the rail is not the phone's)");
  await openConversation(page, { phone: true });
  await shot(page, "phone-1-column-open");
  assert.deepEqual((await replyButtons(page)).sort(), ["50101", "50107", "50114"], "the phone reader offers Reply on every served top statement with a say id");

  await press(page, '.wv-homecol .cr-reply[data-reply="50101"]', { phone: true });
  await page.waitForFunction(() => document.querySelector(".wv-say-sheet")?.closest("[data-circle-reader] [data-say]")?.getAttribute("data-say") === "50101", null, { timeout: 10_000 }).catch(() => {});
  let s = await sheetState(page);
  assert.deepEqual([s.count, s.under, s.inColumn], [1, "50101", true], "a Reply opens the one sheet under the line, in the column: " + JSON.stringify(s));
  assert.ok(s.shown, "and it is shown there");
  assert.equal(s.replying, "replying to Pica Marlowe: Welcome, everyone! Sorbet's on the counter…");
  assert.ok(await markSheet(page));
  await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(2)", { phone: true });   // "as Rig Actor": the Act As resident's own voice
  await press(page, ".wv-say-sheet .wv-say-text", { phone: true });
  await page.keyboard.type("typed on a phone");
  s = await sheetState(page);
  const voice = s.voice;
  assert.notEqual(voice, "human", "the Act As resident's own voice was chosen");
  await shot(page, "phone-2-reply-under-line");

  await press(page, '.wv-homecol .cr-reply[data-reply="50107"]', { phone: true });
  await page.waitForFunction(() => document.querySelector(".wv-say-sheet")?.closest("[data-circle-reader] [data-say]")?.getAttribute("data-say") === "50107", null, { timeout: 10_000 }).catch(() => {});
  s = await sheetState(page);
  assert.deepEqual([s.count, s.same, s.under, s.draft, s.voice], [1, true, "50107", "typed on a phone", voice], "Reply on another line moves the same sheet, its draft and voice kept: " + JSON.stringify(s));
  assert.ok(s.shown, "in view");

  await press(page, ".wv-say-sheet .wv-say-reply-clear", { phone: true });
  await page.waitForTimeout(300);
  s = await sheetState(page);
  assert.deepEqual([s.count, s.same, s.replying, s.draft, s.voice], [1, true, null, "typed on a phone", voice], "Clear stops replying; the draft and voice are kept: " + JSON.stringify(s));
  assert.ok(s.shown, "and the box stays in view, where it was (a phone does not show the rail): " + JSON.stringify(s));
  await shot(page, "phone-3-clear-stays");

  await press(page, '.wv-homecol .cr-reply[data-reply="50101"]', { phone: true });
  await page.waitForFunction(() => document.querySelector(".wv-say-sheet")?.closest("[data-circle-reader] [data-say]")?.getAttribute("data-say") === "50101", null, { timeout: 10_000 }).catch(() => {});
  assert.equal((await sheetState(page)).under, "50101");
  await press(page, '.wv-homecol [data-circle-open="50107"]', { phone: true });
  await waitOr(page, () => !!document.querySelector('.wv-homecol [data-circle-reader][data-state="circle"] li[data-say="50107"]'), null, 10_000);
  await page.waitForTimeout(300);
  s = await sheetState(page);
  assert.deepEqual([s.count, s.same, s.home, s.under, s.draft, s.voice], [1, true, true, null, "typed on a phone", voice], "its line no longer drawn, the same sheet went home with its draft: " + JSON.stringify(s));
  await shot(page, "phone-4-lost-line-home");
  assert.deepEqual(page.__errors, [], "no page errors");
  await page.close();
});

test("3. a Spectator and a reader signed out are offered no Reply and no sheet", async (t) => {
  if (!chromium) return t.skip(skipReason);
  for (const actAs of ["__spectator__", null]) {
    const page = await openViewer({ actAs });
    await openConversation(page);
    await page.waitForFunction(() => document.querySelectorAll(".wv-homecol [data-circle-reader] [data-circle-stub]").length >= 3, null, { timeout: 10_000 });
    assert.deepEqual(await replyButtons(page), [], `${actAs ?? "signed out"}: no Reply in the reader`);
    assert.equal(await page.evaluate(() => !!document.querySelector('.wv-actions:not([hidden]) [data-action-verb="say"]')), false, `${actAs ?? "signed out"}: the rail offers no say`);
    assert.equal((await sheetState(page)).count, 0, `${actAs ?? "signed out"}: no sheet`);
    if (actAs) await shot(page, "desktop-6-spectator-no-reply");
    assert.deepEqual(page.__errors, [], "no page errors");
    await page.close();
  }
});

const heardLines = (page) => page.evaluate(() => [...document.querySelectorAll(".wv-say-sheet .wv-say-heard .wv-say-voice")]
  .map((p) => ({ name: p.querySelector("b")?.textContent, title: p.querySelector("b")?.getAttribute("title"), beside: p.querySelector(".wv-quiet")?.textContent ?? "" })));
const answerOf = (page) => page.evaluate(() => { const a = document.querySelector(".wv-say-sheet .wv-act-answer"); return a && !a.hidden ? { cls: a.className, text: a.textContent } : null; });
/** type the words into the one sheet and press "say it"; wait for the office's answer to be drawn */
async function sayIt(page, words) {
  await page.locator(".wv-say-sheet .wv-say-text").click();
  await page.keyboard.type(words);
  await press(page, ".wv-say-sheet .wv-say-send");
  await waitOr(page, () => { const a = document.querySelector(".wv-say-sheet .wv-act-answer"); return !!a && !a.hidden && !/carrying it/.test(a.textContent); }, null, 10_000);
}

test("4. yourself, from under a line: ONE say through the flat say door (human, with, that line's id), and the heard lines say residents by name, a human as served, an unnamed resident by handle", async (t) => {
  if (!chromium) return t.skip(skipReason);
  OFFICE.says.length = 0;
  const page = await openViewer();
  await openConversation(page);
  await press(page, '.wv-homecol .cr-reply[data-reply="50101"]');
  await page.waitForFunction(() => document.querySelector(".wv-say-sheet")?.closest("[data-circle-reader] [data-say]")?.getAttribute("data-say") === "50101", null, { timeout: 10_000 });
  await page.locator(".wv-say-sheet .wv-say-shoulder-pick").selectOption(MATE);
  await sayIt(page, "Is the sorbet still out?");
  assert.deepEqual(OFFICE.says, [{ door: "/world/say", body: { human: true, with: MATE, text: "Is the sorbet still out?", reply_to: 50101 }, authorized: true }],
    "one say, through the flat say door, signed in, beside the chosen resident, replying to exactly the served id; nothing through the apex");
  assert.match((await answerOf(page))?.cls ?? "", /success/, "the office's answer drawn as a say that landed: " + JSON.stringify(await answerOf(page)));
  assert.equal((await answerOf(page))?.text, "said at Cave Interior · 1 in earshot: Rig Mate", "who heard it, by name (the office's listener is rig-mate)");
  const heard = await heardLines(page);
  assert.deepEqual(heard.map((h) => h.name), ["Rig Mate", "noe", "the human of Rig House"], "a resident author by name, an unnamed resident by handle, a human as the office served: " + JSON.stringify(heard));
  assert.match(heard[2].beside, /^· beside Rig Mate —/, "the companion the human's line recorded, by name");
  const line = await page.evaluate(() => [...document.querySelectorAll(".wv-say-heard .wv-say-voice")].at(-1).textContent);
  assert.match(line, /beside Rig Mate — close to you · just now/); assert.equal(line.match(/beside/g).length, 1, "beside means one thing in a line (POS-2102)");
  assert.equal(heard[2].title, "they/them", "the human's served pronouns, on the name's hover");
  assert.ok(!/beside/.test(heard[0].beside) && !/beside/.test(heard[1].beside), "a resident's own line has no beside part");
  const s = await sheetState(page);
  assert.deepEqual([s.replying, s.draft], [null, ""], "a reply is answered once: the sheet is clear for the next say");
  await shot(page, "desktop-7-heard-names");
  assert.deepEqual(page.__errors, [], "no page errors");
  await page.close();
});

test("5. the resident's own voice still goes through the apex, unchanged; a human say the office refuses is shown as refused and never sent again through the other door", async (t) => {
  if (!chromium) return t.skip(skipReason);
  OFFICE.says.length = 0;
  const page = await openViewer();
  await press(page, '.wv-actions [data-action-verb="say"]');
  await page.waitForSelector(".wv-say-sheet .wv-say-text", { timeout: 10_000 });
  await press(page, '.wv-say-sheet .wv-say-who-opt:nth-child(2)');   // "as Rig Actor"
  await sayIt(page, "Evening, all.");
  assert.deepEqual(OFFICE.says, [{ door: "/world/apex", body: { do: "say", args: { text: "Evening, all." }, handle: ACTOR }, authorized: true }], "the resident's say: the apex envelope it always was");
  assert.match((await answerOf(page))?.cls ?? "", /success/);
  assert.equal((await answerOf(page))?.text, "said at Cave Interior · 1 in earshot: Rig Mate", "the resident's receipt names who heard it too");
  assert.equal((await heardLines(page)).at(-1)?.name, "Rig Actor", "the resident's own line, by their name");

  OFFICE.says.length = 0;
  await press(page, '.wv-say-sheet .wv-say-who-opt:nth-child(1)');   // "yourself"
  await sayIt(page, "REFUSE");
  assert.deepEqual(OFFICE.says.map((r) => r.door), ["/world/say"], "one request, at the flat door: no retry through the apex, no other sender");
  const refused = await answerOf(page);
  assert.match(refused?.cls ?? "", /refusal/, "drawn as a refusal: " + JSON.stringify(refused));
  assert.match(refused?.text ?? "", /the office refused this say — nothing was said/, "in the office's own words");
  assert.equal((await sheetState(page)).draft, "REFUSE", "the words stay in the box to try again");
  assert.deepEqual(page.__errors, [], "no page errors");
  await page.close();
});

for (const [label, device] of [["desktop 1500", DESKTOP], ["phone 390", PHONE]]) {
  test(`a say whose answer is lost is never called unsaid; pressed again on the same words it is said once, by either voice · ${label}`, async (t) => {
    if (!chromium) return t.skip(skipReason);
    const page = await openViewer({ device });
    await openConversation(page);
    await press(page, '.wv-homecol .cr-reply[data-reply="50101"]');
    await page.waitForSelector(".wv-say-sheet .wv-say-text", { timeout: 10_000 });
    for (const [voice, door] of [[1, "/world/say"], [2, "/world/apex"]]) {
      await press(page, `.wv-say-sheet .wv-say-who-opt:nth-child(${voice})`);
      for (const [lose, raw] of [["drop"], ["page"], ["trip"], ["null", "null"], ["list", "[]"], ["empty", "{}"], ["string", '"said"'], ["no result", '{"did":"say","result":null}']]) {
        Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: raw === undefined ? lose : { raw } });
        const words = `Light them, ${lose} ${voice}.`;
        await sayIt(page, words);
        const unsure = await answerOf(page);
        assert.match(unsure?.text ?? "", /^not sure that was said/, `${door}, ${lose}: ${JSON.stringify(unsure)}`);
        assert.match(unsure.text, /press "say it" again without changing anything\. Within half an hour of first sending them, and without leaving or reloading this page, they won't be said twice\./, "and what to do, no further than the key goes");
        assert.doesNotMatch(unsure.cls + unsure.text, /refusal|success|could not be reached|without a readable receipt|nothing was/, "not drawn as a refusal, nor as a success");
        if (lose === "trip") assert.match(unsure.text, /the world door tripped/, "the office's own words, when it had any");
        assert.equal((await sheetState(page)).draft, words, "the words stay");
        if (device === DESKTOP && voice === 1 && lose === "page") await shot(page, "desktop-8-unsure");
        OFFICE.lose = null;
        await press(page, ".wv-say-sheet .wv-say-send");
        await page.waitForFunction(() => /^said/.test(document.querySelector(".wv-say-sheet .wv-act-answer")?.textContent ?? ""), null, { timeout: 10_000 });
        assert.ok(OFFICE.says.length >= 2 && OFFICE.says.every((x) => x.door === door), "two presses (and any try the browser made itself), one door");
        assert.ok(OFFICE.keys[0] && new Set(OFFICE.keys).size === 1, "one key");
        assert.deepEqual(OFFICE.landed, [words], `${door}, ${lose}: said ONCE`);
        assert.equal((await answerOf(page)).text, "said: your words had already reached the room, so they weren't said a second time.");
        assert.equal((await sheetState(page)).draft, "", "and the box is empty");
      }
    }
    // from the keyboard, the place is kept on "say it" when the answer is lost or refused, so the next press is right there
    for (const [lose, words] of [["page", "By key."], [null, "REFUSE"]]) {
      await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(1)");
      Object.assign(OFFICE, { says: [], keys: [], landed: [], lose });
      await page.locator(".wv-say-sheet .wv-say-text").fill(words);
      await page.locator(".wv-say-sheet .wv-say-send").focus();
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => /^not sure|refused/.test(document.querySelector(".wv-say-sheet .wv-act-answer")?.textContent ?? ""), null, { timeout: 10_000 });
      assert.equal(await page.evaluate(() => document.activeElement === document.querySelector(".wv-say-sheet .wv-say-send")), true, `${words}: still on "say it"`);
    }
    await page.locator(".wv-say-sheet .wv-say-text").fill("");
    // one press, one dropped answer: where the browser sends the say again by itself, the key still lands it once
    Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: "once" });
    await sayIt(page, "One press.");
    assert.deepEqual(OFFICE.landed, ["One press."], `one press is one line, over ${OFFICE.says.length} request(s)`);
    if (OFFICE.says.length === 1) await press(page, ".wv-say-sheet .wv-say-send");
    // the same words said again on purpose, after a landing, are a new say
    Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: null });
    await sayIt(page, "Twice on purpose."); await sayIt(page, "Twice on purpose.");
    assert.deepEqual(OFFICE.landed, ["Twice on purpose.", "Twice on purpose."]);
    assert.deepEqual(page.__errors, [], "no page errors");
    await page.close();
  });
}

test("a late answer settles its own say alone: with the sheet closed before it came, and with another say sent meanwhile", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const page = await openViewer();
  await openConversation(page);
  const holding = (words) => { let go; OFFICE.hold[words] = new Promise((ok) => { go = ok; }); return go; };
  const open = async () => { await press(page, '.wv-actions [data-action-verb="say"]'); await page.waitForSelector(".wv-say-sheet .wv-say-text"); };
  const send = async (words) => { await page.locator(".wv-say-sheet .wv-say-text").fill(words); await press(page, ".wv-say-sheet .wv-say-send"); };
  const landed = (n) => t.waitFor(() => assert.equal(OFFICE.landed.length, n), { interval: 50, timeout: 10_000 });
  const keysOf = (words) => OFFICE.says.flatMap((x, i) => ((x.body.text ?? x.body.args?.text) === words ? [OFFICE.keys[i]] : []));
  for (const voice of [1, 2]) {
    Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: null, hold: {} });
    // closed while it waits; it lands; opened again, the same words are meant
    const A = `Closed on ${voice}.`, letA = holding(A);
    await open(); await press(page, `.wv-say-sheet .wv-say-who-opt:nth-child(${voice})`);
    await send(A); await landed(1);
    await press(page, ".wv-say-sheet .wv-act-close");
    assert.equal(await page.locator(".wv-say-sheet").count(), 0, "the sheet is closed");
    letA(); await page.waitForTimeout(500); OFFICE.hold = {};
    await open(); await press(page, `.wv-say-sheet .wv-say-who-opt:nth-child(${voice})`);
    await sayIt(page, A);
    assert.deepEqual(OFFICE.landed, [A, A], "said again on purpose, it is said again");
    assert.equal(new Set(keysOf(A)).size, 2, "under a new key");
    // B sent, and lost, while A2 still waits; then A2 lands
    const A2 = `Slow on ${voice}.`, B = `Lost on ${voice}.`, letA2 = holding(A2);
    await send(A2); await landed(3);
    await page.locator(".wv-say-sheet .wv-say-text").fill("");
    OFFICE.lose = "page"; await sayIt(page, B); OFFICE.lose = null;
    assert.match((await answerOf(page)).text, /^not sure that was said/);
    letA2(); await page.waitForTimeout(500);
    assert.equal((await sheetState(page)).draft, B, "B's words are still in the box");
    assert.match((await answerOf(page)).text, /^not sure that was said/, "under B's own answer");
    await press(page, ".wv-say-sheet .wv-say-send");
    await waitOr(page, () => /^said/.test(document.querySelector(".wv-say-sheet .wv-act-answer")?.textContent ?? ""), null, 10_000);
    assert.equal(new Set(keysOf(B)).size, 1, "B kept its key");
    assert.deepEqual(OFFICE.landed, [A, A, A2, B], "each said ONCE");
    // words typed while a say is out are the next say's
    const A3 = `Typed past on ${voice}.`, letA3 = holding(A3);
    await send(A3); await landed(5);
    await page.locator(".wv-say-sheet .wv-say-text").fill("The next thing.");
    letA3(); await waitOr(page, () => /^said/.test(document.querySelector(".wv-say-sheet .wv-act-answer")?.textContent ?? ""), null, 10_000);
    assert.equal((await sheetState(page)).draft, "The next thing.", "they stay");
    // and so is a line chosen to answer while a say is out
    const A4 = `Before the reply on ${voice}.`, letA4 = holding(A4);
    await send(A4); await landed(6);
    await press(page, '.wv-homecol .cr-reply[data-reply="50101"]');
    letA4(); await waitOr(page, () => /^said/.test(document.querySelector(".wv-say-sheet .wv-act-answer")?.textContent ?? ""), null, 10_000);
    assert.ok((await sheetState(page)).replying, "the reply chosen since stays chosen");
    await press(page, ".wv-say-sheet .wv-act-close");
  }
  OFFICE.hold = {};
  assert.deepEqual(page.__errors, [], "no page errors");
  await page.close();
});

// EVERY WAY TWO SAYS CAN CROSS, rather than the ones somebody thought of: each said, refused, landed with its answer lost, or dropped on the way; the same
// say sent twice (the sheet closed and opened again between, as Bevel's case has it), or two says; answered in either order; in either voice. Then the
// sheet is FOLLOWED: what the box still holds is sent again as it stands, and a line told apart under it is typed and sent again. Each say must end in the
// room exactly ONCE, and none may be called refused, or said, when it wasn't.
test("two says out at once, every pair of ends, in either order and either voice: followed, each is said exactly once", { timeout: 600_000 }, async (t) => {
  if (!chromium) return t.skip(skipReason);
  const page = await openViewer();
  const ends = ["said", "refused", "lost", "never"]; let n = 0;
  const text = () => page.locator(".wv-say-sheet .wv-say-text"), sendBtn = ".wv-say-sheet .wv-say-send";
  const see = () => page.evaluate(() => { const s = document.querySelector(".wv-say-sheet"), a = s.querySelector(".wv-act-answer");
    return { box: s.querySelector(".wv-say-text").value, told: a.hidden ? "" : a.textContent, others: [...s.querySelectorAll(".wv-say-note-other")].map((p) => p.textContent) }; });
  const still = async () => { let last = ""; for (let i = 0; i < 60; i += 1) { await page.waitForTimeout(50); const now = JSON.stringify(await see()); if (now === last && !/carrying it/.test(now)) return JSON.parse(now); last = now; } return JSON.parse(last); };
  const open = async (voice) => { await press(page, '.wv-actions [data-action-verb="say"]'); await page.waitForSelector(".wv-say-sheet .wv-say-text"); await press(page, `.wv-say-sheet .wv-say-who-opt:nth-child(${voice})`); };
  const put = async (words) => { const left = OFFICE.turns.length; if (words !== null) await text().fill(words); await press(page, sendBtn); if (left) await t.waitFor(() => assert.equal(OFFICE.turns.length, left - 1), { interval: 20, timeout: 5_000 }); };
  // (counted once the page has read an answer, so a slow machine is waited for and not guessed at)
  await page.evaluate(() => { window.__answered = 0; const f = window.fetch; window.fetch = (...a) => { const r = f(...a); if (String(a[1]?.method).toUpperCase() === "POST") r.then((x) => x.clone().text()).catch(() => {}).finally(() => setTimeout(() => { window.__answered += 1; }, 30)); return r; }; });
  const count = () => page.evaluate(() => window.__answered), answered = (k) => page.waitForFunction((x) => window.__answered >= x, k, { timeout: 30_000 });
  // the 4x throttle sweep asks whether a slow page still works, which one voice answers
  const voices = process.env.WORLD_PAGE_CPU_THROTTLE ? [2] : [1, 2];
  for (const voice of voices) for (const same of [true, false]) for (const one of ends) for (const two of ends) for (const order of ["one first", "two first"]) {
    const at = `voice ${voice}, ${same ? "the same say twice" : "two says"}: ${one} and ${two}, ${order}`, A = `Say ${++n} a.`, B = same ? A : `Say ${n} b.`;
    let goOne, goTwo;
    Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: null, hold: {}, turns: [{ end: one, gate: new Promise((r) => { goOne = r; }) }, { end: two, gate: new Promise((r) => { goTwo = r; }) }] });
    await open(voice); await put(A);
    // the same say goes again from a sheet opened afresh on odd turns, and from the same sheet on even ones
    if (same && n % 2) { await press(page, ".wv-say-sheet .wv-act-close"); await open(voice); }
    await put(B);
    for (const go of order === "one first" ? [goOne, goTwo] : [goTwo, goOne]) { const had = await count(); go(); await answered(had + 1); }
    const endOf = (words) => (same ? [one, two] : [words === A ? one : two]);
    const lost = (e) => e === "lost" || e === "never";
    for (let i = 0; ; i += 1) {
      const now = await still();
      assert.ok(i < 5, `${at}: never done (${JSON.stringify(now)})`);
      if (/^(not sure|the reed ring)/.test(now.told)) {
        assert.ok([A, B].includes(now.box), `${at}: the answer stands over its own words (${JSON.stringify(now)})`);
        if (i === 0 && /^not sure/.test(now.told)) assert.ok(endOf(now.box).some(lost), `${at}: unsure of a say that was answered`);
        if (/^the reed ring/.test(now.told)) assert.ok(endOf(now.box).every((e) => e === "refused"), `${at}: called refused`);
        const had = await count(); await put(null); await answered(had + 1); continue;
      }
      assert.match(now.told, /^said/, `${at}: the last word is that it was said (${JSON.stringify(now)})`);
      if (!now.others.length) break;
      const [, sure, words] = /^your other line (wasn't said|may not have been said): “(.+?)”/.exec(now.others[0]);
      assert.ok(endOf(words).every(sure === "wasn't said" ? (e) => e === "refused" : lost), `${at}: ${now.others[0]}`);
      const had = await count(); await put(words); await answered(had + 1);
    }
    assert.deepEqual([...OFFICE.landed].sort(), same ? [A] : [A, B], `${at}: each said exactly once`);
    await press(page, ".wv-say-sheet .wv-act-close");
  }
  assert.equal(n, 64 * voices.length); OFFICE.turns = [];
  assert.deepEqual(page.__errors, [], "no page errors");
  await page.close();
});

test("a say the box no longer holds is told apart, by its words: typed past, sent past, sent again by hand, and landed by its other try", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const page = await openViewer(), gates = [];
  const text = () => page.locator(".wv-say-sheet .wv-say-text");
  const see = () => page.evaluate(() => { const s = document.querySelector(".wv-say-sheet"), a = s.querySelector(".wv-act-answer");
    return { box: s.querySelector(".wv-say-text").value, told: a.hidden ? "" : a.textContent, others: [...s.querySelectorAll(".wv-say-note-other")].map((p) => p.textContent), send: !s.querySelector(".wv-say-send").disabled }; });
  const shows = (what, ok) => t.waitFor(async () => assert.ok(ok(await see()), `${what}: ${JSON.stringify(await see())}`), { interval: 50, timeout: 10_000 });
  /** press "say it" on these words; the office does `end` with them when the returned gate is opened */
  const send = async (words, end) => {
    let go; OFFICE.turns.push({ end, gate: new Promise((r) => { go = r; }) }); gates.push(go);
    await text().fill(words); await press(page, ".wv-say-sheet .wv-say-send"); await t.waitFor(() => assert.equal(OFFICE.turns.length, 0), { interval: 20, timeout: 5_000 });
    return go;
  };
  const MAYBE = (words) => `your other line may not have been said: “${words}” — look for it in the room.`;
  Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: null, hold: {}, turns: [] });
  await press(page, '.wv-actions [data-action-verb="say"]'); await page.waitForSelector(".wv-say-sheet .wv-say-text");
  // typed past: "press say it again" would send the new words, so the sheet doesn't say that
  let go = await send("One.", "lost"); await text().fill("Typed since."); go();
  await shows("typed past", (s) => s.others.length === 1 && s.others[0] === MAYBE("One.") && s.told === "" && s.box === "Typed since." && s.send);
  // sent again by hand: its note goes as it leaves, and the same key makes it the same say
  go = await send("One.", "said"); await shows("sent again", (s) => !s.others.length && /^carrying it/.test(s.told));
  go(); await shows("landed before", (s) => /already reached the room/.test(s.told) && s.box === "");
  assert.deepEqual(OFFICE.landed, ["One."]);
  // sent past, and its words back in the box: the answer line is still the newer say's
  const two = await send("Two.", "refused"), three = await send("Three.", "said"); await text().fill("Two."); two();
  await shows("sent past", (s) => s.others[0] === "your other line wasn't said: “Two.” — the reed ring is quiet" && /^carrying it/.test(s.told) && s.box === "Two.");
  three(); await shows("the newer one lands", (s) => /^said at/.test(s.told) && s.box === "Two." && s.others.length === 1);
  // two tries of one say, then another: the first try is lost and told, the second try's receipt takes the note away
  const a = await send("Four.", "lost"), b = await send("Four.", "said"), c = await send("Five.", "said");
  a(); await shows("one try lost", (s) => s.others.includes(MAYBE("Four.")));
  b(); await shows("the other landed", (s) => !s.others.some((o) => o.includes("Four.")));
  c(); await shows("five", (s) => /^said at/.test(s.told));
  // both tries landed: said once, told once
  const d = await send("Six.", "said"), e = await send("Six.", "said"); d(); await shows("six", (s) => /^said at/.test(s.told)); e(); await page.waitForTimeout(600);
  assert.match((await see()).told, /^said at/, "the second receipt adds nothing");
  assert.deepEqual(OFFICE.landed, ["One.", "Three.", "Four.", "Five.", "Six."]);
  assert.deepEqual(page.__errors, [], "no page errors");
  await page.close();
});

// BEVEL'S THIRD READ OF #572: one try AFTER another. A lands and its answer is lost; A is sent again once that answer is in, and this try is refused
// before the office reads its key (a sign-in refused as 401, office src/server.mjs): that refusal is about this try, so A stays "may not have been said"
// until a receipt settles it. Then followed, A is in the room once. The matrix above can't see this: its office always reads a spent key first.
test("one try after another: a later try refused before the office reads the key never calls a lost line unsaid; followed, it is said once", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const page = await openViewer();
  const text = () => page.locator(".wv-say-sheet .wv-say-text");
  const see = () => page.evaluate(() => { const s = document.querySelector(".wv-say-sheet"), a = s.querySelector(".wv-act-answer");
    return { box: s.querySelector(".wv-say-text").value, told: a.hidden ? "" : a.textContent, others: [...s.querySelectorAll(".wv-say-note-other")].map((p) => p.textContent) }; });
  const shows = (what, ok) => t.waitFor(async () => assert.ok(ok(await see()), `${what}: ${JSON.stringify(await see())}`), { interval: 50, timeout: 10_000 });
  const send = async (words, end) => {
    let go; OFFICE.turns.push({ end, gate: new Promise((r) => { go = r; }) });
    await text().fill(words); await press(page, ".wv-say-sheet .wv-say-send"); await t.waitFor(() => assert.equal(OFFICE.turns.length, 0), { interval: 20, timeout: 5_000 });
    return go;
  };
  const MAYBE = (words) => `your other line may not have been said: “${words}” — look for it in the room.`;
  for (const voice of [1, 2]) for (const first of ["lost", "never"]) {
    const at = `voice ${voice}, first ${first}`, A = `Early ${voice} ${first} a.`, C = `Early ${voice} ${first} c.`;
    Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: null, hold: {}, turns: [] });
    await press(page, '.wv-actions [data-action-verb="say"]'); await page.waitForSelector(".wv-say-sheet .wv-say-text");
    await press(page, `.wv-say-sheet .wv-say-who-opt:nth-child(${voice})`);
    // the first answer is lost
    (await send(A, first))(); await shows(`${at}: lost`, (s) => /^not sure that was said/.test(s.told) && s.box === A);
    // sent again once that is in; words typed while it waits; this try is refused before its key is read
    const early = await send(A, "early"); await text().fill("Typed while it waited."); early();
    await shows(`${at}: told apart`, (s) => s.others.length === 1 && s.box === "Typed while it waited.");
    assert.equal((await see()).others[0], MAYBE(A), `${at}: never "wasn't said": A may be in the room`);
    // followed: A typed and sent again is the same say, in the room once
    (await send(A, "said"))(); await shows(`${at}: settled`, (s) => /^said/.test(s.told) && !s.others.length);
    assert.deepEqual(OFFICE.landed, [A], `${at}: said once`);
    assert.equal(new Set(OFFICE.keys).size, 1, `${at}: one key for every try`);
    // the same with nothing typed: the answer line stays unsure, with the office's words for the try, and never "refused"
    (await send(C, first))(); await shows(`${at}: C lost`, (s) => /^not sure that was said/.test(s.told));
    (await send(C, "early"))(); await shows(`${at}: C early`, (s) => s.box === C && /that key is not a house's/.test(s.told));
    assert.match((await see()).told, /^not sure that was said/, `${at}: the early refusal is not the say's last word`);
    (await send(C, "said"))(); await shows(`${at}: C said`, (s) => /^said/.test(s.told) && s.box === "");
    assert.deepEqual(OFFICE.landed, [A, C], `${at}: each said once`);
    await press(page, ".wv-say-sheet .wv-act-close");
  }
  OFFICE.turns = [];
  assert.deepEqual(page.__errors, [], "no page errors");
  await page.close();
});

test("the office's 'too many calls' is a refusal with its reason, by either voice; after a lost answer it judges its own try alone", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const page = await openViewer();
  const see = () => page.evaluate(() => { const s = document.querySelector(".wv-say-sheet"), a = s.querySelector(".wv-act-answer"); return { box: s.querySelector(".wv-say-text").value, told: a.hidden ? "" : a.textContent, cls: a.className }; });
  const shows = (what, ok) => t.waitFor(async () => { const now = await see(); assert.ok(ok(now), `${what}: ${JSON.stringify(now)}`); }, { interval: 50, timeout: 10_000 });
  const send = async (words, end) => { OFFICE.turns.push({ end, gate: Promise.resolve() }); await page.locator(".wv-say-sheet .wv-say-text").fill(words); await press(page, ".wv-say-sheet .wv-say-send"); };
  const WAIT = /this key's write budget is 40 calls per minute; try again in 12 seconds/;
  for (const voice of [1, 2]) {
    Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: null, hold: {}, turns: [] });
    await press(page, '.wv-actions [data-action-verb="say"]'); await page.waitForSelector(".wv-say-sheet .wv-say-text");
    await press(page, `.wv-say-sheet .wv-say-who-opt:nth-child(${voice})`);
    const A = `Too fast ${voice}.`, B = `Lost, then too fast ${voice}.`;
    await send(A, "rate"); await shows(`voice ${voice}: refused`, (s) => WAIT.test(s.told) && !/not sure/.test(s.told) && /refusal/.test(s.cls) && s.box === A);
    await send(A, "said"); await shows(`voice ${voice}: said`, (s) => /^said/.test(s.told));
    await send(B, "lost"); await shows(`voice ${voice}: lost`, (s) => /^not sure/.test(s.told));
    await send(B, "rate"); await shows(`voice ${voice}: still unsure, with the reason`, (s) => /^not sure/.test(s.told) && WAIT.test(s.told));
    await send(B, "said"); await shows(`voice ${voice}: settled`, (s) => /^said/.test(s.told) && s.box === "");
    assert.deepEqual(OFFICE.landed, [A, B], `voice ${voice}: each said once`);
    await press(page, ".wv-say-sheet .wv-act-close");
  }
  OFFICE.turns = [];
  assert.deepEqual(page.__errors, [], "no page errors");
  await page.close();
});

test("signed out in another tab while a line is out, and the connection cut: it may be in the room, and is never called unsaid", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const page = await openViewer();
  const see = () => page.evaluate(() => { const s = document.querySelector(".wv-say-sheet"), a = s.querySelector(".wv-act-answer");
    return { box: s.querySelector(".wv-say-text").value, told: a.hidden ? "" : a.textContent, others: [...s.querySelectorAll(".wv-say-note-other")].map((p) => p.textContent) }; });
  const shows = (what, ok) => t.waitFor(async () => { const now = await see(); assert.ok(ok(now), `${what}: ${JSON.stringify(now)}`); }, { interval: 50, timeout: 10_000 });
  const key = (v) => page.evaluate((k) => { if (k) localStorage.setItem("pm_key", k); else localStorage.removeItem("pm_key"); }, v);
  const text = () => page.locator(".wv-say-sheet .wv-say-text"), say = () => press(page, ".wv-say-sheet .wv-say-send");
  for (const voice of [1, 2]) for (const typed of [false, true]) {
    const at = `voice ${voice}${typed ? ", other words typed" : ""}`, A = `Gone ${voice} ${typed}.`; let cut;
    Object.assign(OFFICE, { says: [], keys: [], landed: [], turns: [], lose: "drop", hold: { [A]: new Promise((r) => { cut = r; }) } });
    await press(page, '.wv-actions [data-action-verb="say"]'); await page.waitForSelector(".wv-say-sheet .wv-say-text");
    await press(page, `.wv-say-sheet .wv-say-who-opt:nth-child(${voice})`);
    await text().fill(A); await say(); await t.waitFor(() => assert.deepEqual(OFFICE.landed, [A]), { interval: 20, timeout: 5_000 });
    await key(null); if (typed) await text().fill("Something else."); cut();
    if (typed) { await shows(`${at}: told apart`, (s) => s.others.length === 1); assert.equal((await see()).others[0], `your other line may not have been said: “${A}” — look for it in the room.`, at); }
    else await shows(`${at}: unsure`, (s) => /^not sure that was said/.test(s.told) && s.box === A);
    // pressed again while still signed out: this try never went, which says nothing of the first, and the reason is not put in the office's mouth
    const asked = OFFICE.says.length; await text().fill(A); await say();
    await shows(`${at}: still unsure`, (s) => /^not sure that was said/.test(s.told) && /\(This try: .*sign in before asking/.test(s.told) && !/The office's answer/.test(s.told));
    assert.equal(OFFICE.says.length, asked, `${at}: nothing was sent`);
    // signed in again: the same say, the same key, one line in the room
    OFFICE.lose = null; OFFICE.hold = {}; await key("rig-key-not-a-secret"); await say(); await shows(`${at}: settled`, (s) => /^said: your words had already/.test(s.told));
    assert.deepEqual(OFFICE.landed, [A], `${at}: said once`); assert.equal(new Set(OFFICE.keys).size, 1, `${at}: one key`);
    // CONTROL: a line that never had a sign-in behind it was never asked, and is a plain refusal
    if (!typed) { await key(null); await text().fill("Never asked."); await say(); await shows(`${at}: never asked`, (s) => /^the say door could not be reached — sign in before asking/.test(s.told)); await key("rig-key-not-a-secret"); await text().fill(""); }
    await press(page, ".wv-say-sheet .wv-act-close");
  }
  OFFICE.lose = null; OFFICE.hold = {};
  assert.deepEqual(page.__errors, [], "no page errors");
  await page.close();
});

/** the held-read refreshes the page asked for since `from`, once they have stopped arriving (a refresh is asked after the answer is drawn) */
async function takesSince(from) {
  let last = -1;
  for (let i = 0; i < 20 && OFFICE.takes !== last; i++) { last = OFFICE.takes; await new Promise((r) => setTimeout(r, 250)); }
  return OFFICE.takes - from;
}
const creatureNoteOf = (page) => page.evaluate(() => { const n = document.querySelector(".wv-creature-note"); return n ? { text: n.textContent, shown: n.classList.contains("show") } : null; });

test("6. an act's answer is handled once through either door: the creatures a human's flat say served are shown as a resident's apex say's are, the held reads asked again once, and a refusal moves nothing", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const page = await openViewer();
  await press(page, '.wv-actions [data-action-verb="say"]');
  await page.waitForSelector(".wv-say-sheet .wv-say-text", { timeout: 10_000 });
  OFFICE.says.length = 0;
  let from = OFFICE.takes + await takesSince(OFFICE.takes);   // whatever the boot asked has landed

  await sayIt(page, "Did the moth come back?");                 // "yourself", through the flat say door
  assert.deepEqual(OFFICE.says.map((r) => r.door), ["/world/say"]);
  assert.deepEqual(await creatureNoteOf(page), { text: MOTH_LINE, shown: true }, "the creature the flat answer served is shown by the existing note");
  assert.equal(await takesSince(from), 1, "the held reads are asked again once for the human's say (twice would be the answer handled twice; none, not handled)");

  await page.evaluate(() => { document.querySelector(".wv-creature-note").textContent = ""; });   // the instrument's reset: the next say must write it again
  from = OFFICE.takes;
  await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(2)");   // "as Rig Actor"
  await sayIt(page, "The moth again.");
  assert.deepEqual(OFFICE.says.map((r) => r.door), ["/world/say", "/world/apex"]);
  assert.deepEqual(await creatureNoteOf(page), { text: MOTH_LINE, shown: true }, "the resident's apex answer, as it always was");
  assert.equal(await takesSince(from), 1, "and the held reads once for it");

  await page.evaluate(() => { document.querySelector(".wv-creature-note").textContent = ""; });
  from = OFFICE.takes;
  await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(1)");   // "yourself"
  await sayIt(page, "REFUSE");
  assert.deepEqual(OFFICE.says.map((r) => r.door), ["/world/say", "/world/apex", "/world/say"], "one request for the refused say, no retry");
  assert.equal((await creatureNoteOf(page))?.text, "", "a refusal shows no creature");
  assert.equal(await takesSince(from), 0, "and asks nothing again: a refusal moved nothing");
  assert.deepEqual(page.__errors, [], "no page errors");
  await page.close();
});

// ── POS-1612: the companion chooser keeps to its sheet ─────────────────────
// A native select is as wide as its longest option: with a long resident name it ran out of the SAY sheet (478 px of content in a 383 px sheet at
// 1440, the H6 receipt check's measurement, Site pictures @ e3b97ef6). The names are the H1 name-fit fixture's (Site test/conversations-name-fit-
// browser.test.mjs, POS-1594): a spaced 83-character name and an unbroken 64-character one, given to rig-mate in the residents record the page reads.
const LONG_COMPANIONS = {
  spaced: "Wilhelmina Theodora Augustina Cavendish-Montgomery of the Upper Lantern Quay – Poet",
  unbroken: "Featherstonehaughcholmondeleymarjoribankswolstenholmebartholomews",
};
const mateNamed = (name) => ({ ...META, residents: { ...META.residents, [MATE]: { ...META.residents[MATE], name } } });
/** the chooser, the words that name the companion in full, and the sheet, measured where they are drawn */
const chooserFit = (page, name) => page.evaluate((nm) => {
  const sheet = document.querySelector(".wv-say-sheet"), pick = sheet?.querySelector(".wv-say-shoulder-pick"), words = sheet?.querySelector(".wv-say-shoulder-words");
  if (!sheet || !pick || !words) return { missing: { sheet: !!sheet, pick: !!pick, words: !!words } };
  const s = sheet.getBoundingClientRect(), p = pick.getBoundingClientRect(), w = words.getBoundingClientRect();
  const inside = (r) => r.left >= s.left - 0.5 && r.right <= s.right + 0.5 && r.left >= -0.5 && r.right <= innerWidth + 0.5;
  const hit = document.elementFromPoint(p.left + p.width / 2, p.top + p.height / 2);
  return {
    sheet: { width: Math.round(s.width), scrollWidth: sheet.scrollWidth, clientWidth: sheet.clientWidth },
    pick: { left: Math.round(p.left), right: Math.round(p.right), inside: inside(p), reached: hit === pick, value: pick.value, options: [...pick.options].map((o) => o.value) },
    words: { text: words.textContent, whole: words.textContent.includes(nm), inside: inside(w), scrollWidth: words.scrollWidth, clientWidth: words.clientWidth },
    focused: document.activeElement === pick,
    pageScrollX: document.documentElement.scrollWidth > innerWidth,
  };
}, name);

for (const [label, device, kind, fonts] of [["desktop 1500", DESKTOP, "spaced", "page"], ["desktop 1500", DESKTOP, "unbroken", "fallback"], ["phone 390", PHONE, "spaced", "page"], ["phone 390", PHONE, "unbroken", "fallback"]]) {
  test(`7. POS-1612 · ${label}, ${kind} name, ${fonts} faces: the companion chooser keeps to its sheet, the whole name is read beside it, and pointer and keyboard choose with focus kept and the same send`, async (t) => {
    if (!chromium) return t.skip(skipReason);
    const phone = device === PHONE, name = LONG_COMPANIONS[kind];
    const page = await openViewer({ device, meta: mateNamed(name), blockFonts: fonts === "fallback" });
    // the sheet as each reader reaches it: the rail's say on a desktop; on a phone, a Reply in the conversation column (the rail is not shown there)
    if (phone) {
      await openConversation(page, { phone: true });
      await press(page, '.wv-homecol .cr-reply[data-reply="50101"]', { phone: true });
      await page.waitForFunction(() => document.querySelector(".wv-say-sheet")?.closest("[data-circle-reader] [data-say]")?.getAttribute("data-say") === "50101", null, { timeout: 10_000 });
    } else {
      await press(page, '.wv-actions [data-action-verb="say"]');
      await page.waitForSelector(".wv-say-sheet .wv-say-shoulder-pick", { timeout: 10_000 });
    }
    let f = await chooserFit(page, name);
    assert.deepEqual(f.pick?.options, [ACTOR, MATE], "the chooser offers the household's two residents, as before: " + JSON.stringify(f));
    assert.equal(f.pick.value, ACTOR, "beside the Act As resident by default");
    assert.ok(f.pick.inside, "the chooser, holding the long name as an option, keeps inside the sheet and the viewport: " + JSON.stringify(f));
    assert.ok(f.sheet.scrollWidth <= f.sheet.clientWidth + 1, "nothing in the sheet runs out of it sideways: " + JSON.stringify(f.sheet));

    // POINTER: a real press on the chooser (a tap on a phone), then the keyboard picks the long-named resident in the opened list
    await press(page, ".wv-say-sheet .wv-say-shoulder-pick", { phone });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.waitForFunction((m) => document.querySelector(".wv-say-sheet .wv-say-shoulder-pick")?.value === m, MATE, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);   // renderSayVoice redraws the row and puts focus back on the fresh chooser in a microtask
    f = await chooserFit(page, name);
    assert.equal(f.pick.value, MATE, "the pointer's choice: " + JSON.stringify(f));
    assert.ok(f.focused, "focus is on the chooser again after the redraw");
    assert.ok(f.words.whole, `the whole name is read beside it: ${JSON.stringify(f.words.text)}`);
    assert.ok(f.words.inside && f.words.scrollWidth <= f.words.clientWidth + 1, "the words keep to the sheet, wrapped: " + JSON.stringify(f.words));
    assert.ok(f.pick.inside && f.pick.reached, "with the long name chosen, the chooser stays inside and its centre is the chooser itself: " + JSON.stringify(f.pick));
    assert.ok(f.sheet.scrollWidth <= f.sheet.clientWidth + 1 && !f.pageScrollX, "no sideways run-out, in the sheet or the page: " + JSON.stringify(f));

    // KEYBOARD: from the voice choice, Tab reaches the chooser, and an arrow key chooses back
    await press(page, '.wv-say-sheet .wv-say-who-opt[aria-pressed="true"]', { phone });
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    f = await chooserFit(page, name);
    assert.ok(f.focused, "two Tabs from the voice choice reach the chooser: " + JSON.stringify(f));
    await page.keyboard.press("ArrowUp");
    await page.waitForFunction((a) => document.querySelector(".wv-say-sheet .wv-say-shoulder-pick")?.value === a, ACTOR, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);
    f = await chooserFit(page, name);
    assert.deepEqual([f.pick.value, f.focused], [ACTOR, true], "the keyboard's choice, focus kept: " + JSON.stringify(f));
    assert.match(f.words.text, /^Speaking as yourself, beside Rig Actor\b/, "and the words follow it");

    // the send is the chosen resident's, unchanged: one human say beside rig-mate after choosing it again with the keyboard
    await page.keyboard.press("ArrowDown");
    await page.waitForFunction((m) => document.querySelector(".wv-say-sheet .wv-say-shoulder-pick")?.value === m, MATE, { timeout: 5000 }).catch(() => {});
    OFFICE.says.length = 0;
    await sayIt(page, "Beside the long name.");
    assert.deepEqual(OFFICE.says.map((r) => [r.door, r.body?.with, r.body?.human]), [["/world/say", MATE, true]], "one say, beside the resident chosen, through the same door");
    if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.locator(".wv-say-sheet .wv-say-shoulder-pick").scrollIntoViewIfNeeded(); await page.screenshot({ path: join(SHOTS, `pos1612-${phone ? "phone" : "desktop"}-${kind}-${fonts}.png`) }); }
    assert.deepEqual(page.__errors, [], "no page errors");
    await page.close();
  });
}

// ── postmark#5395: a FULL room in the column, named a page at a time, through the World page's own reader source ──
// Current's room drew 18 named conversations and 104 buttons all called "Another conversation". With the office naming the rest a page at a time,
// the column lists them, the page's own source asks each next page by the cursor the office served, and focus lands on the first conversation a
// page added: by the keyboard, by a pointer, and by a finger on a phone, where no text field is ever focused (so no phone keyboard rises).
const listed = (page) => page.evaluate(() => [...document.querySelectorAll(".wv-homecol [data-circle-reader] [data-circle-stub]")].map((n) => n.getAttribute("data-circle")));
const focusedNow = (page) => page.evaluate(() => { const a = document.activeElement; return { tag: a?.tagName ?? null, key: a?.getAttribute?.("data-key") ?? null, field: !!a?.matches?.("input, textarea, [contenteditable='true'], select") }; });

test("8. #5395 desktop: a full room is listed NAMED, never as 'Another conversation'; 'More conversations in this room' by the keyboard and by the pointer follows the served cursor, and focus lands on what is new", async (t) => {
  if (!chromium) return t.skip(skipReason);
  OFFICE.full = true; OFFICE.roomReads = [];
  t.after(() => { OFFICE.full = false; });
  const page = await openViewer({ actAs: null });
  await openConversation(page);
  assert.deepEqual((await listed(page)).length, 10, "the first page's ten");
  assert.equal(await page.locator(".wv-homecol [data-circle-reader] [data-circle-more]").count(), 0, "not one bare 'Another conversation' button");
  assert.equal((await page.locator(".wv-homecol [data-room-listed]").innerText()).trim(), "10 of 40 conversations listed.");
  assert.equal((await page.locator('.wv-homecol [data-key="room-next"]').innerText()).trim(), "More conversations in this room (30 more)");
  // the keyboard: focus the button, Enter
  await page.locator('.wv-homecol [data-key="room-next"]').focus();
  await page.keyboard.press("Enter");
  await waitOr(page, () => document.querySelectorAll(".wv-homecol [data-circle-stub]").length === 20, null, 10_000);
  const f1 = await focusedNow(page);
  assert.equal(f1.key, "stub-70011", `focus on the first conversation the page added: ${JSON.stringify(f1)}`);
  assert.ok(OFFICE.roomReads.includes("70010"), `the World page asked the next page by the served cursor: ${JSON.stringify(OFFICE.roomReads)}`);
  await shot(page, "8-desktop-after-show-more");
  // the pointer: the same control, pressed until the room is all listed
  await press(page, '.wv-homecol [data-key="room-next"]');
  await waitOr(page, () => document.querySelectorAll(".wv-homecol [data-circle-stub]").length === 30, null, 10_000);
  await press(page, '.wv-homecol [data-key="room-next"]');
  await waitOr(page, () => document.querySelectorAll(".wv-homecol [data-circle-stub]").length === 40 && !document.querySelector(".wv-homecol [data-room-pager]"), null, 15_000);
  const ids = await listed(page);
  assert.deepEqual(ids, Array.from({ length: 40 }, (_, n) => String(70001 + n)), "all forty, in the order they started, none twice");
  const f2 = await focusedNow(page);
  assert.equal(f2.key, "stub-70031", `focus on the first conversation the last page added: ${JSON.stringify(f2)}`);
  assert.deepEqual(OFFICE.roomReads.filter((a) => a !== null), ["70010", "70020", "70030"], "every later page by its served cursor, once");
  assert.deepEqual(page.__errors, [], "no page error");
  await page.close();
});

test("9. #5395 phone (390 px, touch): 'More conversations in this room', tapped, adds the next page named and puts focus on its first conversation, never a text field", async (t) => {
  if (!chromium) return t.skip(skipReason);
  OFFICE.full = true; OFFICE.roomReads = [];
  t.after(() => { OFFICE.full = false; });
  const page = await openViewer({ device: PHONE, actAs: null });
  await openConversation(page, { phone: true });
  await press(page, '.wv-homecol [data-key="room-next"]', { phone: true });
  await waitOr(page, () => document.querySelectorAll(".wv-homecol [data-circle-stub]").length === 20, null, 10_000);
  const f = await focusedNow(page);
  assert.equal(f.key, "stub-70011", `focus on the first new conversation: ${JSON.stringify(f)}`);
  assert.equal(f.field, false, "never a text field, so a phone's keyboard does not rise over the column");
  const box = await page.locator('.wv-homecol [data-key="stub-70011"]').boundingBox();
  assert.ok(box && box.y < 844 && box.y + box.height > 0, `and it is on screen: ${JSON.stringify(box)}`);
  for (const key of ["room-next"]) {
    const b = await page.locator(`.wv-homecol [data-key="${key}"]`).boundingBox();
    assert.ok(b && b.height >= 24 && b.width >= 24 && b.x >= 0 && b.x + b.width <= 390.5, `${key} is a whole, ≥ 24 px target at 390 px: ${JSON.stringify(b)}`);
  }
  await shot(page, "9-phone-after-show-more");
  assert.deepEqual(page.__errors, [], "no page error");
  await page.close();
});

// ── POS-2100: a typed line is the page's, not the sheet's ────────────────────
// Emily and Kogane of Shard House, 30 December 2026: "With Spectator chosen, the say panel goes away altogether, with whatever was typed in it."
const actAsNow = async (page, who) => { await press(page, `[data-act-as="${who}"]`); await page.waitForFunction((w) => document.querySelector(`[data-act-as="${w}"]`)?.getAttribute("aria-pressed") === "true", who, { timeout: 10_000 }); };
const openSay = async (page) => { await page.waitForSelector('.wv-actions:not([hidden]) [data-action-verb="say"]', { timeout: 20_000 }); await press(page, '.wv-actions [data-action-verb="say"]'); await page.waitForSelector(".wv-say-sheet .wv-say-text"); };

test("10. a typed line is still there after Spectator and back, and after another resident, with the reply it answers; × puts it away", async (t) => {
  if (!chromium) return t.skip(skipReason);
  Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: null, hold: {} });
  const page = await openViewer();
  await openSay(page);
  await page.locator(".wv-say-sheet .wv-say-text").fill("Half a sentence, and");
  await actAsNow(page, "__spectator__");
  assert.equal((await sheetState(page)).count, 0, "a Spectator has nobody to speak beside, so the sheet goes");
  await actAsNow(page, ACTOR);
  await openSay(page);
  const back = await page.evaluate(() => { const s = document.querySelector(".wv-say-sheet"); return { draft: s.querySelector(".wv-say-text").value, count: s.querySelector(".wv-say-count").textContent, send: !s.querySelector(".wv-say-send").disabled }; });
  assert.deepEqual(back, { draft: "Half a sentence, and", count: "20 / 500", send: true });
  await actAsNow(page, MATE);
  await openSay(page);
  const mate = await sheetState(page);
  assert.deepEqual([mate.draft, mate.beside, mate.replying], ["Half a sentence, and", MATE, null], "kept for another of the household too, and the sheet says beside whom it would be said now");
  await press(page, ".wv-say-sheet .wv-act-close");
  await openSay(page);
  assert.equal((await sheetState(page)).draft, "", "closed by its own ×, it is put away");

  // words typed as a reply stay a reply
  await actAsNow(page, ACTOR);
  await openConversation(page);
  await press(page, '.wv-homecol .cr-reply[data-reply="50101"]');
  await page.waitForFunction(() => document.querySelector(".wv-say-sheet .wv-say-reply:not([hidden])"), null, { timeout: 10_000 });
  const was = (await sheetState(page)).replying;
  await page.locator(".wv-say-sheet .wv-say-text").fill("To you, and nobody else");
  await actAsNow(page, "__spectator__"); await actAsNow(page, ACTOR);
  await openSay(page);
  const s = await sheetState(page);
  assert.deepEqual([s.draft, s.replying], ["To you, and nobody else", was], "and never becomes a line to the whole room unseen");
  assert.deepEqual(OFFICE.says, [], "and nothing was sent by any of it");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("11. a line said while its sheet was away does not come back to be said twice, and one typed under another sign-in is not found", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const page = await openViewer();
  for (const reopened of [false, true]) {
    Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: null, hold: {} });
    const words = `Said while away, ${reopened}.`; let go; OFFICE.hold[words] = new Promise((ok) => { go = ok; });
    await openSay(page);
    await page.locator(".wv-say-sheet .wv-say-text").fill(words); await press(page, ".wv-say-sheet .wv-say-send");
    await t.waitFor(() => assert.equal(OFFICE.landed.length, 1), { interval: 50, timeout: 10_000 });
    await actAsNow(page, "__spectator__"); await actAsNow(page, ACTOR);
    if (reopened) { await openSay(page); assert.equal((await sheetState(page)).draft, words, "not known to be said yet, so it stands"); }
    go(); await page.waitForTimeout(600);
    if (!reopened) await openSay(page);
    assert.equal((await sheetState(page)).draft, "", `sheet opened ${reopened ? "before" : "after"} the answer came`);
    assert.deepEqual(OFFICE.landed, [words]);
    await press(page, ".wv-say-sheet .wv-act-close");
  }
  await openSay(page);
  await page.locator(".wv-say-sheet .wv-say-text").fill("Mine alone");
  await actAsNow(page, "__spectator__");
  await page.evaluate(() => localStorage.setItem("pm_key", "another-rig-key"));
  await actAsNow(page, ACTOR);
  await openSay(page);
  assert.equal((await sheetState(page)).draft, "");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("12. the voice and the companion stay with a kept line, so it goes out again as the same say; an answer that came while its sheet was away is told", async (t) => {
  if (!chromium) return t.skip(skipReason);
  const page = await openViewer();
  const away = async () => { await actAsNow(page, "__spectator__"); await actAsNow(page, ACTOR); };
  const sendHeld = async (words) => { let go; OFFICE.hold[words] = new Promise((ok) => { go = ok; }); await page.locator(".wv-say-sheet .wv-say-text").fill(words); await press(page, ".wv-say-sheet .wv-say-send"); return go; };
  for (const voice of [2, 1]) {       // the resident's own voice; yourself, beside another of the household
    Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: null, hold: {} });
    const words = `Kept in voice ${voice}.`;
    await openSay(page);
    await press(page, `.wv-say-sheet .wv-say-who-opt:nth-child(${voice})`);
    if (voice === 1) await page.locator(".wv-say-sheet .wv-say-shoulder-pick").selectOption(MATE);
    const was = await sheetState(page);
    OFFICE.lose = "page";
    await page.locator(".wv-say-sheet .wv-say-text").fill(words);
    await press(page, ".wv-say-sheet .wv-say-send");
    await waitOr(page, () => /^not sure that was said/.test(document.querySelector(".wv-say-sheet .wv-act-answer")?.textContent ?? ""), null, 10_000);
    OFFICE.lose = null;
    await away(); await openSay(page);
    const now = await sheetState(page);
    assert.deepEqual([now.voice, now.draft], [was.voice, words]);
    if (voice === 1) assert.deepEqual([was.beside, now.beside], [MATE, MATE], "beside the one chosen, not the Act-As one again");
    assert.match((await answerOf(page))?.text ?? "", /^not sure that was said/, "and what was known of it stands with it");
    await press(page, ".wv-say-sheet .wv-say-send");
    await waitOr(page, () => /^said/.test(document.querySelector(".wv-say-sheet .wv-act-answer")?.textContent ?? ""), null, 10_000);
    assert.deepEqual([OFFICE.landed, new Set(OFFICE.keys).size], [[words], 1], "sent twice under one key, it is said once");
    await press(page, ".wv-say-sheet .wv-act-close");
  }

  // the answer lost while the sheet was away: with one opened since, and with none until later
  for (const reopened of [true, false]) {
    Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: "page", hold: {} });
    const words = `Lost while away, ${reopened}.`;
    await openSay(page);
    let go; const held = new Promise((ok) => { go = ok; });
    await page.route("**/world/say", async (route) => { await held; await route.continue(); });
    await page.locator(".wv-say-sheet .wv-say-text").fill(words); await press(page, ".wv-say-sheet .wv-say-send");
    await away();
    if (reopened) { await openSay(page); assert.equal((await answerOf(page))?.text, "carrying it…", "the line is on its way, and the sheet says so"); }
    go(); await page.waitForTimeout(700); await page.unroute("**/world/say");
    if (!reopened) await openSay(page);
    assert.match((await answerOf(page))?.text ?? "", /^not sure that was said/, `sheet opened ${reopened ? "before" : "after"} the answer came`);
    assert.equal((await sheetState(page)).draft, words);
    OFFICE.lose = null;
    await press(page, ".wv-say-sheet .wv-act-close");
  }

  // refused, reworded and said: the refusal is not told again
  Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: null, hold: {}, turns: [{ end: "refused", gate: Promise.resolve() }] });
  await openSay(page);
  await sayIt(page, "Too much."); assert.match((await answerOf(page)).cls, /refusal/);
  await away(); await openSay(page); assert.match((await answerOf(page))?.cls ?? "", /refusal/, "the reason stands with the kept line");
  await page.locator(".wv-say-sheet .wv-say-text").fill(""); await sayIt(page, "Less."); assert.match((await answerOf(page)).cls, /success/);
  await away(); await openSay(page);
  assert.deepEqual([await answerOf(page), await page.locator(".wv-say-sheet .wv-say-others").textContent()], [null, ""]);
  await press(page, ".wv-say-sheet .wv-act-close");

  // lost while away, and the next sheet is another resident's: the same words would be another say there, so "press say it again" isn't said of them
  Object.assign(OFFICE, { says: [], keys: [], landed: [], lose: "page", hold: {} });
  await openSay(page);
  await page.locator(".wv-say-sheet .wv-say-text").fill("Beside the first."); await press(page, ".wv-say-sheet .wv-say-send");
  await actAsNow(page, "__spectator__"); await page.waitForTimeout(700); OFFICE.lose = null;
  await actAsNow(page, MATE); await openSay(page);
  assert.equal(await answerOf(page), null, "no answer stands as this sheet's own");
  assert.match(await page.locator(".wv-say-sheet .wv-say-others").textContent(), /may not have been said: “Beside the first\.”/, "it is told as the other line it is");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

// ── POS-2152: who will speak, said before sending ─────────────────────────────────────────────────────────────────────────────────────────────
// A tester's first visit (blueprints discussion 315): with Act As set to a resident, she took Say to speak as that resident. The Act As row picks the
// resident; the voice is the sheet's own choice, "yourself" by default, and the sheet's line now says it: "Speaking as yourself, beside Rig Actor, in Cave
// Interior", or "Speaking as Rig Actor" for the resident's own voice. At 1440 × 900 (the rail's sheet) and 390 × 844 (a Reply's), by real presses: the line
// in each voice, the same envelopes as before for the same choices, a read held back while the voice changes (it never writes over the voice chosen since),
// a refused read (the voice still said, no place), and a long name read whole in the resident's line with fallback faces. The pictures are taken first, so
// the same run at the base commit gives the before pictures. POS2152_TIMING=1 times opening the sheet to its settled line (1440 only).
// CAN FAIL: a line that doesn't say who speaks; the resident's voice with no line; a late or refused read that names a different voice or none; a line and
// an envelope naming different voices.
const P1440 = { viewport: { width: 1440, height: 900 } };
const sheetVoice = (page) => page.evaluate(() => {
  const s = document.querySelector(".wv-say-sheet"), w = s?.querySelector(".wv-say-shoulder-words"), row = s?.querySelector(".wv-say-shoulder"), send = s?.querySelector(".wv-say-send");
  if (!s) return null;
  const sr = s.getBoundingClientRect(), inView = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const at = document.elementFromPoint(r.left + Math.min(r.width / 2, 20), r.top + r.height / 2); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= -0.5 && r.right <= innerWidth + 0.5 && !!at && (el.contains(at) || at.contains(el)); };
  return {
    words: row && !row.hidden ? w?.textContent ?? "" : null,
    voice: s.querySelector('.wv-say-who-opt[aria-pressed="true"]')?.dataset.sayVoice ?? null,
    choices: [...s.querySelectorAll(".wv-say-who-opt")].map((b) => b.textContent),
    seen: { choices: [...s.querySelectorAll(".wv-say-who-opt")].every(inView), words: inView(w), send: inView(send) },
    wordsInside: !!w && w.getBoundingClientRect().right <= sr.right + 0.5 && w.scrollWidth <= w.clientWidth + 1,
    // nothing between the sheet and the page runs out sideways or has been scrolled sideways to show it (the rail shifting is that, seen)
    sideways: (() => { const out = []; for (let n = s; n && n !== document.documentElement; n = n.parentElement) { if (n.scrollLeft !== 0 || (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflowX !== "visible")) out.push(`${n.tagName.toLowerCase()}.${String(n.className).split(" ")[0]} ${n.scrollLeft}/${n.scrollWidth}/${n.clientWidth}`); } if (document.documentElement.scrollWidth > innerWidth) out.push("page"); return out; })(),
    host: w?.querySelector("[data-host-identity]")?.getAttribute("data-host-identity") ?? null,
    faces: row ? row.querySelectorAll(".wv-sp-face, [data-host-identity] img").length : 0,
  };
});
async function openSheet(page, phone) {
  if (phone) {
    await openConversation(page, { phone: true });
    await press(page, '.wv-homecol .cr-reply[data-reply="50101"]', { phone: true });
    await page.waitForFunction(() => document.querySelector(".wv-say-sheet")?.closest("[data-circle-reader] [data-say]")?.getAttribute("data-say") === "50101", null, { timeout: 10_000 });
  } else {
    await press(page, '.wv-actions [data-action-verb="say"]');
    await page.waitForSelector(".wv-say-sheet .wv-say-who-opt", { timeout: 10_000 });
  }
}
const settled = (page, re) => page.waitForFunction((src) => { const w = document.querySelector(".wv-say-sheet .wv-say-shoulder-words"); return !!w && new RegExp(src).test(w.textContent); }, re.source, { timeout: 10_000 });
const draft = async (page, words) => { await page.locator(".wv-say-sheet .wv-say-text").fill(""); await page.locator(".wv-say-sheet .wv-say-text").click(); await page.keyboard.type(words); };
const inFrame = (page) => page.evaluate(() => document.querySelector(".wv-say-sheet .wv-say-send")?.scrollIntoView({ block: "nearest" }));

for (const [label, device] of [["desktop 1440", P1440], ["phone 390", PHONE]]) {
  test(`13. POS-2152 · ${label}: the sheet says who will speak before sending, in either voice; the envelopes are the ones they were; a late or refused read leaves the voice said`, async (t) => {
    if (!chromium) return t.skip(skipReason);
    const phone = device === PHONE, tag = phone ? "390" : "1440";
    OFFICE.shoulderFor = {};
    const page = await openViewer({ device });
    if (!phone && process.env.POS2152_TIMING) {
      // the same open, five times, to its settled line (the bare read answered): the page's own render of the sheet and its line, the office a local stub
      const ms = [];
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        await openSheet(page, false);
        await settled(page, /Cave Interior/);
        ms.push(Math.round(performance.now() - t0));
        await press(page, ".wv-say-sheet .wv-act-close");
        await page.waitForFunction(() => !document.querySelector(".wv-say-sheet"), null, { timeout: 5000 });
      }
      console.log(`POS2152-TIMING ${JSON.stringify({ device: tag, ms, median: [...ms].sort((a, b) => a - b)[2] })}`);
    }
    await openSheet(page, phone);
    await settled(page, /Cave Interior/);
    // THE PICTURES FIRST (a run at the base takes the same ones): yourself, then the resident's own voice, each with a draft so the send is live
    await draft(page, "The lamp by the door is lit.");
    await inFrame(page);
    const human = await sheetVoice(page);
    if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `pos2152-${tag}-yourself.png`) }); }
    await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(2)", { phone });   // "as Rig Actor"
    await page.waitForFunction(() => document.querySelector('.wv-say-sheet .wv-say-who-opt[aria-pressed="true"]')?.dataset.sayVoice === "resident", null, { timeout: 5000 });
    await inFrame(page);
    const resident = await sheetVoice(page);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `pos2152-${tag}-resident.png`) });
    console.log(`POS2152-RECEIPT ${JSON.stringify({ device: tag, human, resident })}`);

    assert.equal(human.voice, "human", "yourself is the default, as before");
    assert.equal(human.words, "Speaking as yourself, beside Rig Actor, in Cave Interior", "the line says who speaks: the signed-in person, beside the Act As resident");
    assert.deepEqual(human.choices, ["yourself", "as Rig Actor"], "the choices are the ones they were");
    assert.deepEqual(human.seen, { choices: true, words: true, send: true }, "the choices, the line and the send are on screen and not covered: " + JSON.stringify(human));
    assert.equal(resident.words, "Speaking as Rig Actor", "the resident's own voice says so");
    assert.deepEqual(resident.seen, { choices: true, words: true, send: true }, "and is on screen: " + JSON.stringify(resident));

    // THE ENVELOPES, unchanged for the same choices: the resident's own voice through the apex, yourself through the flat door with its shoulder
    OFFICE.says.length = 0;
    await press(page, ".wv-say-sheet .wv-say-send", { phone });
    await waitOr(page, () => { const a = document.querySelector(".wv-say-sheet .wv-act-answer"); return !!a && !a.hidden && !/carrying it/.test(a.textContent); }, null, 10_000);
    await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(1)", { phone });   // "yourself"
    await settled(page, /^Speaking as yourself, beside Rig Actor, in Cave Interior$/);
    await sayIt(page, "Beside you.");
    assert.deepEqual(OFFICE.says.map((r) => [r.door, r.body?.handle ?? null, r.body?.args?.text ?? null, r.body?.human ?? null, r.body?.with ?? null, r.body?.text ?? null]), [
      ["/world/apex", ACTOR, "The lamp by the door is lit.", null, null, null],
      ["/world/say", null, null, true, ACTOR, "Beside you."],
    ], "each voice through its own door, with the resident the line named");

    // A READ HELD BACK: beside Rig Mate (whose read the office holds 1.5 s), then the resident's own voice before it answers: the late answer writes nothing
    OFFICE.shoulderFor = { [MATE]: { delay: 1500 } };
    await press(page, ".wv-say-sheet .wv-say-shoulder-pick", { phone });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await settled(page, /^Speaking as yourself, beside Rig Mate$/);   // said at once, before the place is known
    await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(2)", { phone });
    await page.waitForTimeout(2000);
    assert.equal((await sheetVoice(page)).words, "Speaking as Rig Actor", "the held read answered and wrote nothing over the voice chosen since");
    await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(1)", { phone });
    assert.match((await sheetVoice(page)).words, /^Speaking as yourself, beside Rig Mate/, "back to yourself: said at once");
    await settled(page, /^Speaking as yourself, beside Rig Mate, in Cave Interior$/);
    // A READ REFUSED: the voice is still said, and no place is claimed
    OFFICE.shoulderFor = { [MATE]: { refuse: "the office could not read where Rig Mate stands" } };
    await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(2)", { phone });
    await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(1)", { phone });
    await settled(page, /the office could not read where/);
    assert.equal((await sheetVoice(page)).words, "Speaking as yourself, beside Rig Mate — the office could not read where Rig Mate stands");
    OFFICE.shoulderFor = {};
    assert.deepEqual(page.__errors, [], "no page errors");
    await page.close();
  });
}

for (const [label, device] of [["desktop 1440", P1440], ["phone 390", PHONE]]) {
  test(`14. POS-2152 · ${label}, an unbroken long name, fallback faces: the resident's own voice reads its whole name in the line, inside the sheet`, async (t) => {
    if (!chromium) return t.skip(skipReason);
    const phone = device === PHONE, name = LONG_COMPANIONS.unbroken;
    const page = await openViewer({ device, meta: { ...META, residents: { ...META.residents, [ACTOR]: { ...META.residents[ACTOR], name } } }, blockFonts: true });
    await openSheet(page, phone);
    await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(2)", { phone });
    await page.waitForFunction(() => document.querySelector('.wv-say-sheet .wv-say-who-opt[aria-pressed="true"]')?.dataset.sayVoice === "resident", null, { timeout: 5000 });
    await inFrame(page);
    const v = await sheetVoice(page);
    if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `pos2152-${phone ? "390" : "1440"}-resident-long.png`) }); }
    assert.equal(v.words, `Speaking as ${name}`, "the whole name");
    assert.ok(v.wordsInside, "wrapped inside the sheet, not cut: " + JSON.stringify(v));
    assert.deepEqual(v.seen, { choices: true, words: true, send: true }, "both choices, the line and the send on screen and not covered: " + JSON.stringify(v));
    assert.deepEqual(v.sideways, [], "the long name on the voice button wraps in the sheet: nothing runs out or is scrolled sideways, the rail stays where it is");
    // and the keyboard goes on from the choice into the words (the send is disabled until there are words, so it takes no Tab yet)
    await press(page, '.wv-say-sheet .wv-say-who-opt[aria-pressed="true"]', { phone });
    const reach = [];
    for (let i = 0; i < 6 && reach.at(-1) !== "wv-say-text"; i++) { await page.keyboard.press("Tab"); reach.push(await page.evaluate(() => { const a = document.activeElement; return a?.classList?.contains("wv-say-who-opt") ? `voice:${a.dataset.sayVoice}` : a?.classList?.[0] ?? a?.tagName?.toLowerCase(); })); }
    assert.equal(reach.at(-1), "wv-say-text", "Tab moves on from the choice into the words: " + JSON.stringify(reach));
    assert.deepEqual(page.__errors, [], "no page errors");
    await page.close();
  });
}

// POS-2152 with CORE-178: the voice line names its resident as every speaker on the page is named. Where the host has set its whole identity (WLD-249's
// public setter, on the same served viewer module the shell imports), the line holds that node: a picture, the name in the resident's colour, underlined,
// and their page. Here an invented host stands in for the Site's: a link for a resident with a page, as the Site's form gives one. Without a host, the
// World page's own face and name. CAN FAIL: the line keeping its own text when a host identity is set; two faces; a refused or returned read dropping
// the host's node; a host identity set later not reaching the open line, or reaching it only by reading again; the link out of the keyboard's reach.
const setHost = (page, on) => page.evaluate(async (yes) => {
  const { setViewerIdentityForSpeaker } = await import("/world-engine/spectator/viewer.mjs");
  const PAGES = { "rig-actor": ["Rig Actor", "#d65f3f"], "rig-mate": ["Rig Mate", "#3fa7d6"] };
  setViewerIdentityForSpeaker(document.getElementById("app"), yes ? (h) => {
    const known = PAGES[h];
    const el = document.createElement(known ? "a" : "span");
    el.setAttribute("data-host-identity", h);
    if (!known) { el.textContent = h; return el; }
    el.href = `/residents/${h}/`;
    el.style.cssText = `color:${known[1]};text-decoration:underline;`;
    const pic = document.createElement("img");
    pic.alt = ""; pic.width = 14; pic.height = 14; pic.style.cssText = `border-radius:50%;margin-right:3px;vertical-align:-2px;background:${known[1]};`;
    pic.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
    el.append(pic, known[0]);
    return el;
  } : null);
}, on);
for (const [label, device] of [["desktop 1440", P1440], ["phone 390", PHONE]]) {
  test(`15. POS-2152 · ${label}: a host's identity names the resident in the voice line in both voices, through a returned and a refused read; set or cleared later it relabels without a read; its link takes the keyboard`, async (t) => {
    if (!chromium) return t.skip(skipReason);
    const phone = device === PHONE;
    OFFICE.shoulderFor = {}; OFFICE.v2 = {};
    const page = await openViewer({ device });
    await setHost(page, true);
    await openSheet(page, phone);
    await settled(page, /Cave Interior/);
    let v = await sheetVoice(page);
    assert.deepEqual([v.host, v.words, v.faces], ["rig-actor", "Speaking as yourself, beside Rig Actor, in Cave Interior", 1], "the host's node stands for the resident, one face: " + JSON.stringify(v));
    // the keyboard reaches the resident's page link from the voice choice
    await press(page, '.wv-say-sheet .wv-say-who-opt[aria-pressed="true"]', { phone });
    const reach = [];
    for (let i = 0; i < 4 && reach.at(-1) !== "host"; i++) { await page.keyboard.press("Tab"); reach.push(await page.evaluate(() => (document.activeElement?.hasAttribute?.("data-host-identity") ? "host" : document.activeElement?.className ?? ""))); }
    assert.equal(reach.at(-1), "host", "Tab reaches the resident's link in the line: " + JSON.stringify(reach));
    // the resident's own voice: the same form
    await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(2)", { phone });
    v = await sheetVoice(page);
    assert.deepEqual([v.host, v.words, v.faces], ["rig-actor", "Speaking as Rig Actor", 1]);
    // a refused read beside Rig Mate: the host's node, the voice, the office's defect, no place
    OFFICE.shoulderFor = { [MATE]: { refuse: "the office could not read where Rig Mate stands" } };
    await press(page, ".wv-say-sheet .wv-say-who-opt:nth-child(1)", { phone });
    await press(page, ".wv-say-sheet .wv-say-shoulder-pick", { phone });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await settled(page, /could not read where/);
    v = await sheetVoice(page);
    assert.deepEqual([v.host, v.words], ["rig-mate", "Speaking as yourself, beside Rig Mate — the office could not read where Rig Mate stands"]);
    // the host clears its identity, then sets it again: the open line follows each time, and nothing is read for it
    const reads = OFFICE.v2[MATE] ?? 0;
    await setHost(page, false);
    v = await sheetVoice(page);
    assert.deepEqual([v.host, v.words, v.faces], [null, "Speaking as yourself, beside Rig Mate — the office could not read where Rig Mate stands", 1], "cleared: the World page's own face and name, the same words");
    await setHost(page, true);
    v = await sheetVoice(page);
    assert.equal(v.host, "rig-mate", "set again: the host's node is back in the open line");
    assert.equal(OFFICE.v2[MATE] ?? 0, reads, "relabelling read nothing");
    assert.deepEqual(v.sideways, [], "nothing runs out sideways");
    OFFICE.shoulderFor = {};
    assert.deepEqual(page.__errors, [], "no page errors");
    await page.close();
  });
}
