// look-memo.mjs — the kept sight line and the early stop, measured against the whole walk (POS-1523).
//
// One process, the published world (WORLD/world-state.json and WORLD/skeleton.json), the engine alone: openYourEyes
// called directly. Four ways of looking, switched with the engine's own test seam (`__sightSeam`), and taken in turn
// at every standpoint so a busy machine slows all four alike:
//   the whole walk        nothing kept, no stop asked (the engine as it stood)
//   the early stop alone  nothing kept
//   the kept line alone   no stop asked
//   both                  the build
// From each standpoint: a first look, a second look from the same place, and the same place at the next crossing
// (the fog and the light differ, the land does not). Each way that keeps lines has a world of its own, so its first
// look is a first look. Every radial and telling is hashed: four equal hashes are identical answers.
//
//   node PERF/look/look-memo.mjs [repo root, default this one] [standpoints, default 24]
//
// Writes nothing but stdout. The milliseconds are this machine's: read them as ratios between the rows.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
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
const fresh = () => assembleWorld({ worldState: today, skeleton });

const unkept = fresh();
const WAYS = [
  { name: "the whole walk", seam: { keep: false, firstBlock: false }, world: unkept },
  { name: "the early stop alone", seam: { keep: false, firstBlock: true }, world: unkept },
  { name: "the kept line alone", seam: { keep: true, firstBlock: false }, world: fresh() },
  { name: "both (the build)", seam: { keep: true, firstBlock: true }, world: fresh() },
].map((w) => ({ ...w, first: [], again: [], later: [], hash: createHash("sha256") }));

const sited = today.marks.filter((m) => m.kind === "sited" && m.at).sort((a, b) => (a.id < b.id ? -1 : 1));
const standpoints = Array.from({ length: N }, (_, i) => sited[Math.floor((i * sited.length) / N)].at);
const q = (xs, p) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))];

function look(way, at, crossing) {
  const was = engine.__sightSeam(way.seam);
  try {
    const t = performance.now();
    const r = verbs.openYourEyes({ x: at.x, y: at.y }, way.world, { crossing });
    const ms = performance.now() - t;
    way.hash.update(JSON.stringify(r.radial) + r.tell());
    return ms;
  } finally { engine.__sightSeam(was); }
}

// warm the JIT and each world's own indexes from the last standpoint, which is not measured
for (const way of WAYS) { look(way, standpoints[N - 1], 363); way.hash = createHash("sha256"); }

standpoints.slice(0, N - 1).forEach((at, i) => {
  // each standpoint starts with a different way, so no way is always first
  for (let k = 0; k < WAYS.length; k += 1) {
    const way = WAYS[(i + k) % WAYS.length];
    way.first.push(look(way, at, 363));
    way.again.push(look(way, at, 363));
    way.later.push(look(way, at, 364));
  }
});

const f = (xs) => `${q(xs, 0.5).toFixed(0).padStart(5)} ms (9 in 10 under ${q(xs, 0.9).toFixed(0).padStart(4)})`;
console.log(`${today.marks.length} marks, ${N - 1} standpoints, crossings 363 and 364; ${engine.SIGHT_LINES_KEPT} lines kept at most; medians`);
console.log(`${"".padEnd(22)}${"a first look".padEnd(30)}${"a second, same place".padEnd(30)}${"same place, next crossing".padEnd(30)}answers`);
const digests = [];
for (const way of WAYS) {
  digests.push(way.hash.digest("hex").slice(0, 16));   // each way hashed its own looks, in standpoint order
  console.log(`${way.name.padEnd(22)}${f(way.first).padEnd(30)}${f(way.again).padEnd(30)}${f(way.later).padEnd(30)}${digests.at(-1)}`);
}
console.log(`answers identical across the four: ${new Set(digests).size === 1 ? "yes" : "NO"}   heap ${(process.memoryUsage().heapUsed / 1e6).toFixed(0)} MB`);
