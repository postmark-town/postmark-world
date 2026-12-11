// look-bench.mjs — how long one look takes as the world grows (POS-1523).
//
// Takes the published world (WORLD/world-state.json and WORLD/skeleton.json) and rebuilds it as it stood on earlier
// dates by keeping only the marks dated on or before each date. The engine and the skeleton are today's in every row,
// so only the number of marks changes. From the same standpoints in every row it times orient, then openYourEyes three
// ways: the whole walk (nothing kept, no stop asked, through the engine's `__sightSeam`), a first look with the build,
// and a repeat look with the build. No Office, no store, no network; nothing is written but stdout.
//
//   node PERF/look/look-bench.mjs [repo root, default this one] [looks per row, default 24]
//
// (The world's own history can't be replayed directly: today's engine refuses the skeletons from before 1 December.)
// The milliseconds are this machine's: read them as ratios between rows and between columns.
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";

const repo = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..", ".."));
const LOOKS = Number(process.argv[3] ?? 24);
const { assembleWorld } = await import(pathToFileURL(join(repo, "tools", "world-build.mjs")));
const verbs = await import(pathToFileURL(join(repo, "tools", "world-verbs.mjs")));
const engine = await import(pathToFileURL(join(repo, "tools", "world-engine.mjs")));

const DATES = ["2026-08-15", "2026-09-15", "2026-10-15", "2026-11-01", "2026-11-15", "2026-12-01", "2026-12-10"];
const q = (xs, p) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))];
const f = (x, w) => x.toFixed(0).padStart(w);
const WHOLE = { keep: false, firstBlock: false }, BUILT = { keep: true, firstBlock: true };
const timed = (seam, fn) => { const was = engine.__sightSeam(seam); try { const t = performance.now(); fn(); return performance.now() - t; } finally { engine.__sightSeam(was); } };

const today = JSON.parse(readFileSync(join(repo, "WORLD", "world-state.json"), "utf8"));
const skeleton = JSON.parse(readFileSync(join(repo, "WORLD", "skeleton.json"), "utf8"));
const undated = today.marks.filter((m) => !m.date).length;

// Standpoints: sited marks that already stood on the earliest date, so every row can look from all of them.
const early = today.marks.filter((m) => m.kind === "sited" && m.at && m.date && m.date.slice(0, 10) <= DATES[0])
  .sort((a, b) => (a.id < b.id ? -1 : 1));
const standpoints = Array.from({ length: LOOKS }, (_, i) => early[Math.floor((i * early.length) / LOOKS)].at);

console.log(`the published world: ${today.marks.length} marks (${undated} undated, kept in every row); ${LOOKS} looks per row from ${early.length} early sited marks; medians, ms`);
console.log("marks dated <=  marks  assemble  orient  eyes: the whole walk (9 in 10 under)  a first look, the build  a repeat look, the build");
for (const d of DATES) {
  const marks = today.marks.filter((m) => !m.date || m.date.slice(0, 10) <= d);
  const have = new Set(marks.map((m) => m.id));
  const kept = marks.filter((m) => !m.parent || have.has(m.parent)); // no orphaned predicates
  const t = performance.now();
  let world;
  try { world = assembleWorld({ worldState: { ...today, marks: kept }, skeleton }); }
  catch (e) { console.log(`${d}  ${kept.length}  could not assemble: ${String(e.message).slice(0, 100)}`); continue; }
  const assembleMs = performance.now() - t;
  const o = [], whole = [], first = [], again = [];
  timed(WHOLE, () => verbs.openYourEyes({ ...standpoints[0] }, world, { crossing: 363 })); // warm the JIT and the heightfield's own indexes; nothing is kept
  for (const at of standpoints) {
    const state = { x: at.x, y: at.y };
    o.push(timed(WHOLE, () => verbs.orient(state, world, { crossing: 363 })));
    whole.push(timed(WHOLE, () => verbs.openYourEyes(state, world, { crossing: 363 })));
    first.push(timed(BUILT, () => verbs.openYourEyes(state, world, { crossing: 363 })));
    again.push(timed(BUILT, () => verbs.openYourEyes(state, world, { crossing: 363 })));
  }
  console.log(`${d}      ${String(kept.length).padStart(5)}  ${f(assembleMs, 8)}  ${f(q(o, 0.5), 6)}  ${f(q(whole, 0.5), 20)} (${f(q(whole, 0.9), 5)})${"".padEnd(8)}${f(q(first, 0.5), 23)}  ${f(q(again, 0.5), 24)}`);
}
