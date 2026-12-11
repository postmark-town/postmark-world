// look-fogskip.mjs — does skipping the sight line for a mark the fog already hides change an answer?
// (Scale campaign, POS-1523.) Needs a SCRATCH, UNCOMMITTED edit in the engine's fieldOfView that
// answers { visible: true } without walking the line when fogHidden is true and LOS_FOGSKIP=1.
// Compares each look with the skip off and on, in one process.
//   LOS_MEMO=0 node measure/look-fogskip.mjs <path to my postmark-world clone> [looks, default 24]
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
const repo = resolve(process.argv[2] ?? ".");
const N = Number(process.argv[3] ?? 24);
const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8", maxBuffer: 64 << 20 });
const { assembleWorld } = await import(pathToFileURL(join(repo, "tools", "world-build.mjs")));
const verbs = await import(pathToFileURL(join(repo, "tools", "world-verbs.mjs")));
const today = JSON.parse(git("show", "origin/main:WORLD/world-state.json"));
const skeleton = JSON.parse(git("show", "origin/main:WORLD/skeleton.json"));
const world = assembleWorld({ worldState: today, skeleton });
const sited = today.marks.filter((m) => m.kind === "sited" && m.at).sort((a, b) => (a.id < b.id ? -1 : 1));
const standpoints = Array.from({ length: N }, (_, i) => sited[Math.floor((i * sited.length) / N)].at);
const q = (xs, p) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))];
const look = (at, skip) => {
  process.env.LOS_FOGSKIP = skip ? "1" : "0";
  const t = performance.now(); const r = verbs.openYourEyes({ x: at.x, y: at.y }, world, { crossing: 363 }); const ms = performance.now() - t;
  const telling = r.tell();
  return { ms, radial: JSON.stringify(r.radial), telling, counts: r.fov.counts, told: (r.fov.carried ?? []).map((c) => c.id).sort().join("|"),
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
console.log(`${N} looks at today's world (${today.marks.length} marks), crossing 363`);
console.log(`same 12 marks told: ${sameTold}/${N}   same radial: ${sameRadial}/${N}   same telling, word for word: ${sameTelling}/${N}`);
console.log(`a look, skip off: median ${q(off, 0.5).toFixed(0)} ms   skip on: median ${q(on, 0.5).toFixed(0)} ms`);
