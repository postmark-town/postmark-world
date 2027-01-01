// act-refusals-on-the-page.test.mjs: each act on the World page, refused once, says it to a person (POS-2115; speaking is POS-2101's World half).
//
//   node --test tools/act-refusals-on-the-page.test.mjs
//
// The page is the real viewer on the spectator server; the office is a stub that refuses every act in the Office's own sentences (postmark-office
// train/y1-w31 at 87a5f650). Each act is pressed, the envelope it sent is checked, and the words are read off the page. The buttons for enter, step outside,
// a map point and a mark's stamps are the page's own controls set in a card (as walk-enter-terms-page does), so the page's own handlers answer them.
// The words alone, for every refusal: tools/act-refusals.test.mjs. The browser is CI's (suite.yml installs playwright); without one this skips by name.

import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttp } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { machinePage, NO_PLAYWRIGHT } from "./page-machine.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ACTOR = "rig-actor";
// a mark of the rig's own, handed to the page in the office's read: enter and step outside act only on a mark the page holds
const MARK = "tern-hollow/the-reed-ring", NAME = "The Reed Ring";
const RECORD = { id: MARK, by: "tern-hollow", kind: "sited", tier: "resident", at: { x: 40, y: 30 }, extent: { w: 20, h: 20 }, body: "A ring of reeds.", stamps: 1, placementParent: null };
const bounce = (code, defect, hint, more = {}) => [code, { error: "bounce", code, defect, hint, ...more }];

// what the office answers each act with, in turn
const REFUSED = {
  enter: [
    bounce(409, `you are not at that door — ${MARK} stands ~340 m from where you stand`, "a door is entered from within its extent. Walk to (12, 40) and knock again; nothing was recorded", { walk: { to: { x: 12, y: 40 }, mark: MARK } }),
    bounce(422, `into: "x" is not one of ${MARK}'s ways; pick one of: a, b`, "name one of the portal's ways with into: <id>. Nothing was recorded"),
    bounce(422, `into: "x" is not one of ${MARK}'s ways; pick one of: a, b`, "name one of the portal's ways with into: <id>. Nothing was recorded", { choose: [{ id: "rig/a" }, { id: "rig/b" }] }),
  ],
  exit: [bounce(501, "this office's world clone carries no enter/exit law", "enter/exit read tools/enter-exit.mjs from the clone")],
  walk: [
    bounce(409, `you are within ${MARK} — this walk would carry you out of it without leaving`, "To exit and walk in one call, set exit: true in the flat HTTP POST /world/walks body. To step out separately, use world { do: \"exit\" }."),
    bounce(409, "you are aboard the-post-office, underway", 'the deck holds until the landing. world { do: "say" } carries across the deck.'),
  ],
  stake: [bounce(422, "nothing held — you hold 0 stamps", "Stamps are earned by corresponding — `household { read: \"quests\" }` shows what pays.")],
  unstake: [bounce(422, "how many stamps?", "pass stamps: a whole number of at least 1")],
  say: [bounce(422, "say 65200 is in a conversation that has closed", "Say it fresh, with no reply_to. The closed one is still there to read: say { circle: 65200 }")],
};
const FOR_AN_AGENT = /[{}`<>]|\b[a-z]+_[a-z_]+\b|\/world\/|\b(?:into|mark|stamps|accept|exit|args|do|read|handle|with|human|circle): ?["'<\w]|\bclone\b|\.mjs|[a-z0-9-]+\/[a-z0-9-]+/;

const freePort = () => new Promise((ok, no) => {
  const probe = createServer();
  probe.on("error", no);
  probe.listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => ok(port)); });
});
const CLEANUP = [];
after(() => { for (const stop of CLEANUP.reverse()) { try { stop(); } catch { /* already gone */ } } });
const serve = async (handler) => {
  const port = await freePort(), srv = createHttp(handler);
  await new Promise((ok) => srv.listen(port, "127.0.0.1", ok));
  CLEANUP.push(() => srv.close());
  return port;
};

const READ = { handle: ACTOR, standpoint: { x: 0, y: 0, name: "the rig's standpoint", stance: "embodied" }, within: [], nearby: [], records: { [MARK]: RECORD }, telling: "The rig's air is clear.",
  present: { residents: [] }, you: { here: "the rig's ground", at: { x: 0, y: 0 } },
  actions: [{ action: "say", dispatches_to: "world_say", grant: "yours", class: "say", blurb: "say something where you stand" }] };

/** Refuses every act; `sent` keeps each envelope, `turn` how often each act was asked. */
async function bootOffice() {
  const sent = [], turn = {};
  const refuse = (act, send) => { const all = REFUSED[act]; if (!all) return send(404, { error: "bounce", defect: "no such act in the rig" }); const [code, body] = all[Math.min(turn[act] ?? 0, all.length - 1)]; turn[act] = (turn[act] ?? 0) + 1; send(code, body); };
  const port = await serve((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    const send = (code, b) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
    if (req.method === "POST") {
      let raw = "";
      req.on("data", (c) => { raw += c; });
      req.on("end", () => {
        const body = JSON.parse(raw || "{}"), act = url.pathname === "/world/say" ? "say" : body.do;
        sent.push({ path: url.pathname, act, args: body.args ?? body });
        refuse(act, send);
      });
      return;
    }
    if (url.pathname === "/ops/whoami") return send(200, { principal: false, household: "rig-house", handles: [ACTOR] });
    if (url.pathname === "/world/apex") return send(200, READ);
    if (url.pathname === "/world/walkers") return send(200, { at: 1000, walkers: [], standing: [] });
    // the page lets nobody act until it has read the household's marks
    if (url.pathname === "/world/my-marks") return send(200, { drafts: [], docket: [], published: [], backed: [], counts: { drafts: 0, docket: 0, published: 0, backed: 0 }, complete: true });
    if (url.pathname === "/world/present") return send(200, { at: 1000, residents: [] });
    if (url.pathname === "/world/stake") return send(200, { mark: MARK, total: 0, backers: [] });
    send(404, { error: "bounce", defect: "no such door in the rig" });
  });
  return { port, sent };
}

let browser = null, rigPort = null;
before(async () => {
  const chromium = await import("playwright").then((m) => m.chromium ?? m.default?.chromium, () => null);
  if (!chromium) return;
  const atlas = await serve((req, res) => {
    if (!req.url.startsWith("/atlas/")) { res.writeHead(404); return res.end(""); }
    res.writeHead(200, { "content-type": "text/html" });
    res.end('<!doctype html><html><body><svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400"><rect x="0" y="0" width="1500" height="2400" fill="#101418"/></svg></body></html>');
  });
  rigPort = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], { cwd: ROOT, env: { ...process.env, PORT: String(rigPort), ATLAS_ORIGIN: "http://127.0.0.1:" + atlas }, stdio: ["ignore", "pipe", "pipe"] });
  CLEANUP.push(() => proc.kill());
  await new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error("the rig did not announce itself in 30s")), 30_000);
    proc.stdout.on("data", (b) => { if (String(b).includes("localhost:" + rigPort)) { clearTimeout(timer); ok(); } });
    proc.on("exit", (code) => { clearTimeout(timer); no(new Error("the rig exited " + code + " before serving")); });
  });
  browser = await chromium.launch();
  CLEANUP.push(() => browser.close());
});

/** Signed in as the actor, with a card holding the page's own controls for `mark`. */
async function open(office, viewport) {
  const page = await machinePage(browser, { viewport });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  await page.addInitScript(([base, h]) => { try { localStorage.setItem("pm.office.base", base); localStorage.setItem("pm_key", "rig-key-not-a-secret"); localStorage.setItem("pm.world.act_as", h); } catch {} },
    ["http://127.0.0.1:" + office.port, ACTOR]);
  await page.goto("http://localhost:" + rigPort + "/", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector(".wv-telling-pane", { state: "attached", timeout: 90_000 });
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el && el.offsetParent) el.click(); });
  // signed in, and the office's acts read; a red says what the page held instead
  await page.waitForSelector('.wv-actions [data-action-verb="say"]', { state: "attached", timeout: 60_000 }).catch(async (e) => {
    const now = await page.evaluate(() => { const a = document.querySelector(".wv-actions"); return { hidden: a?.hidden, says: a?.textContent.trim().slice(0, 200), who: document.querySelector(".wv-identity")?.textContent.trim().slice(0, 200) }; });
    throw new Error(`${e.message.split("\n")[0]}: ${JSON.stringify({ ...now, errors })}`);
  });
  await page.evaluate((mark) => {
    const card = document.createElement("article");
    card.className = "wv-card";
    card.dataset.id = mark;
    card.style.cssText = "position:fixed;left:10px;top:60px;width:340px;z-index:99999;background:#111;padding:8px";
    card.innerHTML = `<div class="wv-cell-byline-row">rig</div><button type="button" id="rig-enter" class="wv-enter" data-enter="${mark}">enter</button>`
      + `<div class="wv-int-exit"><button type="button" id="rig-exit" class="wv-int-exit-btn" data-mark="${mark}">step outside</button></div>`
      + `<button type="button" id="rig-stand" class="stand" data-x="40" data-y="30">walk here</button>`
      + `<button type="button" id="rig-stake" data-stake-open data-mark="${mark}">stake</button><button type="button" id="rig-unstake" data-unstake-open data-max="3" data-mark="${mark}">take back</button>`;
    document.querySelector(".wv").appendChild(card);
  }, MARK);
  return { page, errors };
}
const CARD = `.wv-card[data-id="${MARK}"]`;
/** the words the page shows there now, other than those in `not` (an earlier refusal can still stand beside the new one) */
const waitText = async (page, selector, not = []) => (await page.waitForFunction(([s, n]) => [...document.querySelectorAll(s)].filter((e) => !e.hidden).map((e) => e.textContent.trim())
  .find((w) => w && !n.includes(w) && !/^The office is|^carrying it/.test(w)) ?? null, [selector, not], { timeout: 20_000 })).jsonValue();

const skip = () => (browser ? false : `${NO_PLAYWRIGHT}: playwright is absent, so the page's refusals go unguarded: run npm ci here (playwright is this package's devDependency)`);
for (const [name, viewport] of [["1440", { width: 1440, height: 900 }], ["390", { width: 390, height: 844 }]])
  test(`${name}: every act, refused once, tells a person what they can do`, { timeout: 240_000 }, async (t) => {
    const why = skip();
    if (why) return t.skip(why);
    const office = await bootOffice(), { page, errors } = await open(office, viewport);
    const shown = {};
    try {
      // enter, from too far: the reason, and the walk that is still offered from the office's own sentence
      await page.click("#rig-enter");
      shown.enter = await waitText(page, `${CARD} .wv-cross-body`);
      assert.equal(shown.enter, "You're about 340 m from that door. Walk there, then enter. Nothing was recorded.");
      // the walk there, refused
      await page.click(`${CARD} [data-walk-enter]`);
      shown.walkThere = await waitText(page, `${CARD} .wv-cross-body`, Object.values(shown));
      assert.equal(shown.walkThere, `You're inside ${NAME}. Step outside first, then walk.`);
      // enter by a way that isn't one, without the ways and with them
      await page.click("#rig-enter");
      shown.way = await waitText(page, `${CARD} .wv-cross-body`, Object.values(shown));
      assert.equal(shown.way, `That isn't one of ${NAME}'s ways through. Nothing was recorded.`);
      await page.click("#rig-enter");
      await page.waitForSelector(`${CARD} .wv-cross-way`, { timeout: 20_000 });
      shown.ways = await page.textContent(`${CARD} .wv-cross-sheet.is-choose .wv-cross-body`);
      assert.equal(shown.ways, shown.way, "the same words over the ways it offers");
      // step outside
      await page.click("#rig-exit");
      shown.exit = await waitText(page, `${CARD} .wv-int-company`);
      assert.equal(shown.exit, "The door did not take it: Entering and leaving aren't working right now. Nothing was recorded.");
      // walk to a point on the map (the desk's own confirm, which the page keeps out of sight: pressed from script)
      await page.click("#rig-stand");
      await page.waitForFunction(() => { const b = document.querySelector(".wv-walkdesk .wv-walk-confirm"); return b && !b.disabled; }, null, { timeout: 20_000 });
      await page.evaluate(() => document.querySelector(".wv-walkdesk .wv-walk-confirm").click());
      shown.walk = await waitText(page, ".wv-walkdesk .wv-walk-answer.refusal");
      assert.equal(shown.walk, "You're aboard the Post Office until she lands. You can walk again then.");
      // stake, and take back
      for (const [act, says] of [["stake", "You have no stamps available to stake. No stamp moved."], ["unstake", "Enter a whole number of stamps."]]) {
        await page.evaluate((id) => document.querySelector(id).click(), `#rig-${act}`);
        await page.waitForSelector(`.wv-act-sheet[data-mode="${act}"] .wv-act-amount`, { state: "attached", timeout: 20_000 });
        await page.evaluate((m) => { const s = document.querySelector(`.wv-act-sheet[data-mode="${m}"]`); s.querySelector(".wv-act-amount").value = "1"; s.querySelector(".wv-act-confirm").disabled = false; s.querySelector(".wv-act-confirm").click(); }, act);
        shown[act] = await waitText(page, `.wv-act-sheet[data-mode="${act}"] .wv-act-answer.refusal`);
        assert.equal(shown[act], says);
      }
      // say, as yourself beside your resident
      await page.evaluate(() => document.querySelector('.wv-actions [data-action-verb="say"]').click());
      await page.waitForSelector(".wv-say-sheet .wv-say-text", { state: "attached", timeout: 20_000 });
      await page.evaluate(() => { const f = document.querySelector(".wv-say-text"); f.value = "Has anyone seen the heron?"; f.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(".wv-say-send").click(); });
      shown.say = await waitText(page, ".wv-say-sheet .wv-act-answer.refusal");
      assert.match(shown.say, /^That conversation has closed — it can still be read, but not answered\./);
      assert.match(shown.say, new RegExp(`press "${(await page.textContent(".wv-say-send")).trim()}"\\.$`), "the button it names is the one on the page");
      if (process.env.POS2115_SHOTS) await page.screenshot({ path: join(process.env.POS2115_SHOTS, `refusals-${name}.png`) });
    } finally { await page.close(); }
    for (const [act, words] of Object.entries(shown)) assert.doesNotMatch(words, FOR_AN_AGENT, `${act}: ${words}`);
    assert.deepEqual(office.sent.map((s) => s.act), ["enter", "walk", "enter", "enter", "exit", "walk", "stake", "unstake", "say"], "each act went once, and nothing was sent again by itself");
    assert.deepEqual(errors, [], "no page errors");
  });
