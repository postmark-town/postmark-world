// look-bench.mjs — how long one look takes as the world grows (Scale campaign, POS-1523).
//
// Takes TODAY's published world (WORLD/world-state.json and WORLD/skeleton.json at the
// world repo's origin/main) and rebuilds it as it stood on earlier dates by keeping only
// the marks dated on or before each date. Engine and skeleton are today's in every row,
// so only the number of marks changes. Times orient + openYourEyes from the same
// standpoints in every row. Nothing is written but stdout. No Office, no store, no network.
//
//   node measure/look-bench.mjs <path to my postmark-world clone> [looks per row]
//
// (The world's own history can't be replayed directly: today's engine refuses the
// skeletons from before 1 December.)
//
// The numbers are this desktop's, not the box's: read them as ratios between rows.

import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";

const repo = resolve(process.argv[2] ?? ".");
const LOOKS = Number(process.argv[3] ?? 24);
const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8", maxBuffer: 64 << 20 });
const { assembleWorld } = await import(pathToFileURL(join(repo, "tools", "world-build.mjs")));
const verbs = await import(pathToFileURL(join(repo, "tools", "world-verbs.mjs")));
const engine = await import(pathToFileURL(join(repo, "tools", "world-engine.mjs")));

const DATES = ["2026-08-15", "2026-09-15", "2026-10-15", "2026-11-01", "2026-11-15", "2026-12-01", "2026-12-10"];
const q = (xs, p) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))];
const f = (x) => x.toFixed(0);

const today = JSON.parse(git("show", "origin/main:WORLD/world-state.json"));
const skeleton = JSON.parse(git("show", "origin/main:WORLD/skeleton.json"));
const undated = today.marks.filter((m) => !m.date).length;

// Standpoints: sited marks that already stood on the earliest date, so every row can look from all of them.
const early = today.marks.filter((m) => m.kind === "sited" && m.at && m.date && m.date.slice(0, 10) <= DATES[0])
  .sort((a, b) => (a.id < b.id ? -1 : 1));
const standpoints = Array.from({ length: LOOKS }, (_, i) => early[Math.floor((i * early.length) / LOOKS)].at);

console.log(`today's world: ${today.marks.length} marks (${undated} undated, kept in every row); ${LOOKS} looks per row from ${early.length} early sited marks`);
console.log("marks dated <=  marks  assemble_ms  orient_ms p50  eyes_ms p50  p90   max   of which fieldOfView p50");
for (const d of DATES) {
  const marks = today.marks.filter((m) => !m.date || m.date.slice(0, 10) <= d);
  const have = new Set(marks.map((m) => m.id));
  const kept = marks.filter((m) => !m.parent || have.has(m.parent)); // no orphaned predicates
  let t = performance.now();
  let world;
  try { world = assembleWorld({ worldState: { ...today, marks: kept }, skeleton }); }
  catch (e) { console.log(`${d}  ${kept.length}  could not assemble: ${String(e.message).slice(0, 100)}`); continue; }
  const assembleMs = performance.now() - t;
  const o = [], e = [], v = [];
  verbs.openYourEyes({ ...standpoints[0] }, world, { crossing: 363 }); // warm the JIT and the engine's own caches
  for (const at of standpoints) {
    const state = { x: at.x, y: at.y };
    let t0 = performance.now();
    verbs.orient(state, world, { crossing: 363 });
    o.push(performance.now() - t0);
    t0 = performance.now();
    verbs.openYourEyes(state, world, { crossing: 363 });
    e.push(performance.now() - t0);
    t0 = performance.now();
    engine.fieldOfView(state, world, { crossing: 363 });
    v.push(performance.now() - t0);
  }
  console.log(`${d}      ${String(kept.length).padStart(5)}  ${f(assembleMs).padStart(11)}  ${f(q(o, 0.5)).padStart(13)}  ${f(q(e, 0.5)).padStart(11)}  ${f(q(e, 0.9)).padStart(4)}  ${f(q(e, 1)).padStart(4)}  ${f(q(v, 0.5)).padStart(8)}`);
}
