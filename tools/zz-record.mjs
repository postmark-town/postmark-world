// THROWAWAY, never to merge (POS-2099): records the page while a resident aboard the Post Office is chosen. Invented people only.
import { spawn } from "node:child_process"; import { existsSync, statSync } from "node:fs"; import { extname } from "node:path"; import { createServer } from "node:net"; import { createServer as createHttp } from "node:http"; import { readFileSync } from "node:fs";
import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url"; import { chromium } from "playwright"; import { townRegionMarks } from "../spectator/viewer.mjs"; import { formatEnterExit } from "./enter-exit.mjs";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), STATE = readFileSync(join(ROOT, "WORLD/world-state.json"), "utf8"), SERVED = JSON.parse(STATE), SKELETON = readFileSync(join(ROOT, "WORLD/skeleton.json"), "utf8");
const freePort = () => new Promise((ok, no) => { const p = createServer(); p.on("error", no); p.listen(0, "127.0.0.1", () => { const { port } = p.address(); p.close(() => ok(port)); }); });
const SHIP = "the-town/the-post-office", HOLD = "the-town/the-mail-hold", ME = "rig-actor", OTHERS = Array.from({ length: 14 }, (_, i) => `rig-rider-${i + 1}`);
const byId = new Map(SERVED.marks.map((m) => [m.id, m])); const SLOW = Number(process.env.SLOW ?? 6), LIMIT = Number(process.env.LIMIT ?? 240_000);
const QUAY = { x: -9, y: 39.5 }, SEA = { x: -9980, y: -9940 };
const CASES = { "the town's page, at sea": { at: SEA, moving: true }, "the town's page, at sea, a mouse moving": { at: SEA, moving: true, mouse: true }, "the town's page, at sea, the ledger unread, a mouse moving": { at: SEA, moving: true, noLedger: true, mouse: true },
  "the town's page, at sea, the office failing": { at: SEA, moving: true, noLedger: true, failing: true, mouse: true }, "the town's page, at sea, the office slow": { at: SEA, moving: true, slow: 12000, mouse: true }, "the town's page, at the quay, a mouse moving": { at: QUAY, mouse: true } };
for (const mend of [false, true]) { const w = mend ? ", mended" : ", as it is"; CASES["at the quay, the office slow" + w] = { at: QUAY, slow: 15000, hold: 22000, mend, short: true }; CASES["at sea, the town's houses in view first, the office slow" + w] = { at: SEA, moving: true, slow: 15000, hold: 22000, zoom: 14, mend, short: true };
  CASES["at sea, a household with three houses, nothing zoomed, the office slow" + w] = { at: SEA, moving: true, slow: 15000, hold: 22000, own: 3, mend, short: true }; CASES["at sea, a household with three houses, nothing zoomed, the office failing" + w] = { at: SEA, moving: true, noLedger: true, failing: true, hold: 40000, own: 3, mend, short: true };
  CASES["A outdoors at the quay, the office slow" + w] = { at: QUAY, land: true, slow: 15000, hold: 22000, mend, short: true };
  CASES["B aboard, near the town, the ledger unread, the office slow" + w] = { at: { x: -900, y: -900 }, moving: true, noLedger: true, slow: 15000, hold: 22000, mend, short: true };
  CASES["C the office failing from the start, so the page knows only the resident's home" + w] = { at: SEA, moving: true, noLedger: true, failing: true, early: true, hold: 30000, own: 3, home: true, mend, short: true }; }
const OWN = SERVED.marks.filter((m) => m.kind === "parcel" && m.at && Math.abs(m.at.x) < 1500 && Math.abs(m.at.y) < 1500);
const HOMED = (() => { const w = JSON.parse(STATE), ids = new Set(OWN.slice(0, 3).map((m) => m.id)); for (const l of [w.marks, w.parcels ?? []]) for (const m of l) if (ids.has(m.id)) { m.household = ME; if (m.by) m.by = ME; } return JSON.stringify(w); })();
async function office(c) {
  const port = await freePort(), crossing = (Date.now() - Date.parse("2026-06-12T00:00:00Z")) / 43200000, iso = new Date(Date.now() - 7200_000).toISOString();
  const ledger = "# enter-exit ledger\n\n" + (c.land ? [] : [ME, ...OTHERS]).flatMap((h) => [SHIP, HOLD].map((m, i) => formatEnterExit({ handle: h, act: "enters", mark: m, at: crossing - 0.2 + i * 0.001, iso, word: "neutral" }))).join("\n") + "\n";
  const records = Object.fromEntries([...townRegionMarks(SERVED.marks), byId.get(SHIP), byId.get(HOLD)].filter(Boolean).map((m) => [m.id, m]));
  const rider = (h, i) => c.land ? ({ handle: h, x: c.at.x + i * 3, y: c.at.y, standing: true, moving: false }) : ({ handle: h, x: c.at.x, y: c.at.y, moving: false, standing: false, arrived: true, aboard: true, frame: SHIP, provenance: c.moving ? "carried" : "aboard", mark_id: SHIP });
  const walkerRows = [...[ME, ...OTHERS].map(rider), { handle: "the-post-office", x: c.at.x, y: c.at.y, source: "timetable", moving: !!c.moving, toward: null, remaining_m: 0, eta_crossings: 0, mark_id: null },
    ...Array.from({ length: 120 }, (_, i) => ({ handle: `rig-townie-${i}`, x: (i % 12) * 60 - 300, y: Math.floor(i / 12) * 60, standing: !(c.walking && i < 6), moving: !!(c.walking && i < 6), ...(c.walking && i < 6 ? { toward: { x: 2000, y: 1500 }, remaining_m: 1500, eta_crossings: 0.2 } : {}) }))];
  const read = { handle: ME, crossing: { n: Math.floor(crossing) }, standpoint: { ...c.at, name: ME, stance: "embodied", source: "vehicle", aboard: SHIP }, within: c.land ? [] : [byId.get(SHIP), byId.get(HOLD)].filter(Boolean).map((m) => ({ id: m.id })), nearby: [], records, telling: "You are aboard.", present: { residents: OTHERS.map((h) => ({ handle: h, at: c.at, standing: true, aboard: true })) } };
  const asked = {};
  const srv = createHttp((q, r) => { const u = new URL(q.url, "http://x"); r.setHeader("Access-Control-Allow-Origin", "*"); r.setHeader("Access-Control-Allow-Headers", "*"); r.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS"); if (q.method === "OPTIONS") { r.writeHead(204); return r.end(); }
    asked[u.pathname] = (asked[u.pathname] ?? 0) + 1; u.pathname = u.pathname.replace(/^\/api(?=\/)/, ""); const send = (b) => { r.writeHead(200, { "content-type": "application/json" }); r.end(typeof b === "string" ? b : JSON.stringify(b)); };
    if (u.pathname === "/ops/whoami") return send({ principal: false, household: "rig-house", handles: [ME] });
    if (u.pathname === "/world/my-marks") { const own = OWN.slice(0, c.own ?? 0); return send({ drafts: [], docket: [], published: own, backed: [], counts: { drafts: 0, docket: 0, published: own.length, backed: 0 }, complete: true }); }
    if (u.pathname === "/world/state") return send(c.home ? HOMED : STATE); if (u.pathname === "/world/skeleton") return send(SKELETON);
    if (c.failing && (asked.__armed || c.early) && /apex|present|walkers|conversations|lights|homes|stamps/.test(u.pathname)) { r.writeHead(502, { "content-type": "text/html" }); return r.end("bad gateway"); }
    if (u.pathname === "/world/conversations") return send({ now: [{ id: 1, at: c.at, aboard: true, where: "aboard the Post Office", mark: HOLD, voices: OTHERS.slice(0, 6).map((h, i) => ({ id: 10 + i, handle: h, text: "A line.", at: c.at, x: c.at.x, y: c.at.y, iso: new Date(Date.now() - i * 60_000).toISOString() })), last_iso: new Date().toISOString() }], conversations: [], threads: [] });
    if (u.pathname === "/world/apex" && c.slow && !u.searchParams.has("find")) return setTimeout(() => send(read), c.slow);
    if (u.pathname === "/world/apex") return send(read); if (u.pathname === "/world/present") return send({ at: crossing, residents: read.present.residents });
    if (u.pathname === "/world/walkers") return send({ at: crossing, walkers: walkerRows, standing: [] });
    if (u.pathname === "/world/enter-exit-ledger" && !c.noLedger) return send({ ledger });
    r.writeHead(404, { "content-type": "application/json" }); r.end('{"error":"bounce","defect":"no such door in the rig"}'); });
  await new Promise((ok) => srv.listen(port, "127.0.0.1", ok)); return { port, asked, stop: () => srv.close() };
}
async function rig() {
  const atlasPort = await freePort(), SHEET = '<!doctype html><html><body><svg id="map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 2400"><rect x="0" y="0" width="1500" height="2400" fill="#101418"/></svg></body></html>';
  createHttp((q, r) => { if (q.url.startsWith("/atlas/")) { r.writeHead(200, { "content-type": "text/html" }); return r.end(SHEET); } r.writeHead(404); r.end(""); }).listen(atlasPort, "127.0.0.1").unref();
  const port = await freePort(), p = spawn(process.execPath, [join(ROOT, "spectator", "server.mjs")], { cwd: ROOT, env: { ...process.env, PORT: String(port), ATLAS_ORIGIN: `http://127.0.0.1:${atlasPort}` }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((ok) => p.stdout.on("data", (b) => { if (String(b).includes("localhost:" + port)) ok(); })); return { port, stop: () => p.kill() };
}
const name = (f) => `${f.functionName || "?"}@${f.url.split("/").slice(-2).join("/")}:${f.lineNumber + 1}`;
function report(profile, what) {
  const by = new Map(profile.nodes.map((n) => [n.id, n])), par = new Map(); for (const n of profile.nodes) for (const k of n.children ?? []) par.set(k, n.id);
  const S = new Map(), T = new Map(); profile.samples.forEach((id, i) => { const ms = (profile.timeDeltas[i] ?? 0) / 1000; const top = by.get(id); const nm = name(top.callFrame); S.set(nm, (S.get(nm) ?? 0) + ms); const seen = new Set(); for (let k = id; k; k = par.get(k)) { const m = name(by.get(k).callFrame); if (!seen.has(m)) { seen.add(m); T.set(m, (T.get(m) ?? 0) + ms); } } });
  const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([n, ms]) => `      ${(ms / 1000).toFixed(2).padStart(7)} s  ${n}`).join("\n");
  console.log(`    ${what}: itself\n${top(S, 12)}\n    with what it calls\n${top(T, 34)}`);
}
const DIST = process.env.DIST; const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".md": "text/plain" };
async function town() { const port = await freePort(); createHttp((q, r) => { let p = decodeURIComponent(new URL(q.url, "http://x").pathname); let f = join(DIST, p); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html"); if (!existsSync(f)) { r.writeHead(404); return r.end("no"); } r.writeHead(200, { "content-type": TYPES[extname(f)] ?? "application/octet-stream" }); r.end(readFileSync(f)); }).listen(port, "127.0.0.1"); return { port }; }
const { port } = DIST ? await town() : await rig(), browser = await chromium.launch();
for (const [n, c] of Object.entries(CASES)) {
  if (process.env.ONLY && !process.env.ONLY.split("|").includes(n)) continue;
  const o = await office(c), ctx = await browser.newContext({ viewport: { width: 1500, height: 900 } }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page); const errors = []; page.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
  await page.addInitScript(([base, folded]) => { try { if (!base.endsWith("#town")) localStorage.setItem("pm.office.base", base); localStorage.setItem("pm_key", "rig-key-not-a-secret"); localStorage.setItem("pm.world.act_as", "__spectator__"); localStorage.setItem("pm_world_painting_only", folded ? "1" : "0"); } catch {}
    window.__gaps = []; let last = performance.now(); setInterval(() => { const t = performance.now(); if (t - last > 400) window.__gaps.push([Math.round(last), Math.round(t - last)]); last = t; }, 50); }, [`http://127.0.0.1:${o.port}${DIST ? "#town" : ""}`, !!c.folded]);
  if (DIST) await page.route((u) => u.hostname !== "localhost", async (route) => { const u = new URL(route.request().url()); // nothing leaves this machine
    if (!/(^|\.)postmark\.town$/.test(u.hostname) || !u.pathname.startsWith("/api/")) return route.abort();
    try { const a = await fetch(`http://127.0.0.1:${o.port}${u.pathname.replace(/^\/api/, "")}${u.search}`); await route.fulfill({ status: a.status, contentType: a.headers.get("content-type") ?? "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: Buffer.from(await a.arrayBuffer()) }); } catch { route.abort().catch(() => {}); } });
  if (c.home) await page.route(/world-state\.json/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: HOMED }));
  let swapped = 0; if (c.mend) await page.route(/\/viewer\.mjs(\?|$)/, (route) => { swapped++; route.fulfill({ status: 200, contentType: "text/javascript", body: readFileSync(join(ROOT, "spectator/viewer-mended.mjs")) }); });
  const seen = () => page.evaluate(() => ({ tier: document.querySelector("[data-tier]")?.dataset.tier, cards: document.querySelectorAll(".ov-home").length, beads: document.querySelectorAll("[data-tier] [class*=glyph]").length, on: document.querySelector("[data-act-as].on")?.dataset.actAs }));
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOW }); await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 2000 });
  console.log(`\n== ${n} (processor ${SLOW} times slower)`);
  const t0 = Date.now(); await page.goto(`http://localhost:${port}/${DIST ? "world/" : ""}`, { waitUntil: "domcontentloaded", timeout: 120_000 }); await page.waitForSelector(`[data-act-as="${ME}"]`, { state: "attached", timeout: 180_000 }); console.log(`  the button for the resident is there after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await page.evaluate(() => { const el = document.querySelector(".wv-tour-skip"); if (el) el.click(); });
  let mouse = null; if (c.mouse) { let k = 0; mouse = setInterval(() => { k++; cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 500 + Math.round(200 * Math.sin(k / 9)), y: 450 + Math.round(150 * Math.cos(k / 7)) }).catch(() => {}); }, 60); }
  if (c.failing) o.asked.__armed = 1;
  console.log("  viewer swapped", swapped, "; drawn at first", JSON.stringify(await seen()));
  if (c.zoom) { const box = await page.evaluate(() => { const e = document.querySelector(".wv-map svg") ?? document.querySelector(".wv-map"); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + Math.min(r.height, 800) / 2]; }); for (let i = 0; i < c.zoom; i++) { const v = await seen(); if (v.cards >= 20) break; await cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: box[0], y: box[1], deltaX: 0, deltaY: -240 }); await page.waitForTimeout(900); } console.log("  drawn after zooming in", JSON.stringify(await seen())); }
  const click = async (who, label) => {
    await cdp.send("Profiler.start"); const from = await page.evaluate(() => performance.now()); const t = Date.now();
    page.evaluate((w) => { setTimeout(() => document.querySelector(`[data-act-as="${w}"]`)?.click(), 0); }, who).catch(() => {});
    await page.waitForTimeout(100); let quiet = 0, answered = null; // settled: five answers in a row within a second each
    while (Date.now() - t < LIMIT && (quiet < 5 || Date.now() - t < (c.hold ?? 0))) { const a = Date.now(); await Promise.race([page.evaluate(() => 1), new Promise((ok) => setTimeout(ok, LIMIT - (Date.now() - t)))]); const ms = Date.now() - a; answered ??= ms; quiet = ms < 1000 ? quiet + 1 : 0; await page.waitForTimeout(300); }
    const s = (Date.now() - t) / 1000; const { profile } = await Promise.race([cdp.send("Profiler.stop"), new Promise((ok) => setTimeout(() => ok({}), 60_000))]);
    const got = await Promise.race([page.evaluate((f) => ({ gaps: window.__gaps.filter((g) => g[0] + g[1] >= f).map((g) => g[1]), on: document.querySelector("[data-act-as].on")?.dataset.actAs, room: !!document.querySelector(".is-scene-mark") }), from), new Promise((ok) => setTimeout(() => ok({ gaps: ["still not answering"] }), 20_000))]);
    console.log(`  ${label}: first answer after ${(answered / 1000).toFixed(1)} s, steady after ${s.toFixed(1)} s; standing still for ${got.gaps.map((g) => (typeof g === "number" ? (g / 1000).toFixed(1) : g)).join(", ") || "never over 0.4"} s; chosen ${got.on}, a room on screen ${got.room}`);
    console.log("    drawn now", JSON.stringify(await Promise.race([seen(), new Promise((ok) => setTimeout(() => ok("no answer"), 20_000))])));
    if (profile && (s > 6 || process.env.ALWAYS)) report(profile, label);
  };
  await click(ME, "the resident, straight after loading"); if (!c.short) { await click("__spectator__", "Spectator"); await click(ME, "the resident again"); await page.waitForTimeout(4000); await click("__spectator__", "Spectator again"); await click(ME, "the resident, a third time"); }
  console.log("  asked of the office:", JSON.stringify(o.asked)); if (errors.length) console.log("  page errors:", [...new Set(errors)].slice(0, 5)); clearInterval(mouse); await Promise.race([ctx.close(), new Promise((ok) => setTimeout(ok, 15_000))]); o.stop();
}
process.exit(0);
