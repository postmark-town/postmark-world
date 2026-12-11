// look-fogskip.mjs — does skipping the sight line for a mark the fog already hides change an answer? (POS-1523)
// A trial that was NOT built.
//
// It does: see BENCH.md § Why the fog skip is not answer-identical. This is the script that showed it. It needs a
// SCRATCH, UNCOMMITTED edit in the engine's fieldOfView that answers { visible: true } without walking the line when
// `fogHidden` is true and `globalThis.LOS_FOGSKIP` is set (the exact line is in BENCH.md). It compares each look
// with the skip off and on, in one process, with nothing kept and the early stop asked (the engine's `__sightSeam`).
//
//   node PERF/look/look-fogskip.mjs [repo root, default this one] [looks, default 24]
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";

const repo = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..", ".."));
const N = Number(process.argv[3] ?? 24);
const { assembleWorld } = await import(pathToFileURL(join(repo, "tools", "world-build.mjs")));
const verbs = await import(pathToFileURL(join(repo, "tools", "world-verbs.mjs")));
const engine = await import(pathToFileURL(join(repo, "tools", "world-engine.mjs")));
const today = JSON.parse(readFileSync(join(repo, "WORLD", "world-state.json"), "utf8"));
const skeleton = JSON.parse(readFileSync(join(repo, "WORLD", "skeleton.json"), "utf8"));
const world = assembleWorld({ worldState: today, skeleton });
engine.__sightSeam({ keep: false, firstBlock: true });   // nothing kept, so the skip's saving is not hidden behind kept lines
const sited = today.marks.filter((m) => m.kind === "sited" && m.at).sort((a, b) => (a.id < b.id ? -1 : 1));
const standpoints = Array.from({ length: N }, (_, i) => sited[Math.floor((i * sited.length) / N)].at);
const q = (xs, p) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))];
const look = (at, skip) => {
  globalThis.LOS_FOGSKIP = skip;
  const t = performance.now(); const r = verbs.openYourEyes({ x: at.x, y: at.y }, world, { crossing: 363 }); const ms = performance.now() - t;
  const telling = r.tell();
  return { ms, radial: JSON.stringify(r.radial), telling, counts: r.fov.counts, told: (r.fov.carried ?? []).map((c) => c.id).join("|"),
    line: telling.split("\n").find((l) => l.includes("behind the ground")) ?? "" };
};
look(standpoints[0], false);
let sameTold = 0, sameTelling = 0, sameRadial = 0, shown = 0; const off = [], on = [];
for (const at of standpoints) {
  const a = look(at, false), b = look(at, true); off.push(a.ms); on.push(b.ms);
  if (a.told === b.told) sameTold += 1;
  if (a.radial === b.radial) sameRadial += 1;
  if (a.telling === b.telling) sameTelling += 1;
  else if (shown < 3) { shown += 1; console.log(`a look that differs:\n   skip off: ${a.line.trim()}\n   skip on:  ${b.line.trim()}\n   counts off ${JSON.stringify({ occluded: a.counts.occluded, fogHidden: a.counts.fogHidden })}  on ${JSON.stringify({ occluded: b.counts.occluded, fogHidden: b.counts.fogHidden })}`); }
}
console.log(`${N} looks at the published world (${today.marks.length} marks), crossing 363`);
console.log(`same marks told, in order: ${sameTold}/${N}   same radial: ${sameRadial}/${N}   same telling, word for word: ${sameTelling}/${N}`);
console.log(`a look, skip off: median ${q(off, 0.5).toFixed(0)} ms   skip on: median ${q(on, 0.5).toFixed(0)} ms`);
if (sameTelling === N) console.log("(every telling is the same: is the scratch edit in fieldOfView? See BENCH.md.)");
