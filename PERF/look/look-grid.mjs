// look-grid.mjs — the terrain kept as a grid, measured (POS-1523). A trial, not a build: the engine is unchanged.
//
// Wraps the published world's elevationAt with a grid of EXACT heights at grid points, held in typed-array tiles and
// filled as first needed, with the height between points interpolated. Counts how the answers differ from the
// engine's own. Nothing is kept between looks (the engine's `__sightSeam`), so the kept sight line doesn't hide the cost.
//
//   node PERF/look/look-grid.mjs [repo root, default this one] [looks, default 48]
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";

const repo = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..", ".."));
const N = Number(process.argv[3] ?? 48);
const { assembleWorld } = await import(pathToFileURL(join(repo, "tools", "world-build.mjs")));
const verbs = await import(pathToFileURL(join(repo, "tools", "world-verbs.mjs")));
const engine = await import(pathToFileURL(join(repo, "tools", "world-engine.mjs")));
engine.__sightSeam({ keep: false });
const today = JSON.parse(readFileSync(join(repo, "WORLD", "world-state.json"), "utf8"));
const skeleton = JSON.parse(readFileSync(join(repo, "WORLD", "skeleton.json"), "utf8"));
const sited = today.marks.filter((m) => m.kind === "sited" && m.at).sort((a, b) => (a.id < b.id ? -1 : 1));
const standpoints = Array.from({ length: N }, (_, i) => sited[Math.floor((i * sited.length) / N)].at);
const q = (xs, p) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))];
const fresh = () => assembleWorld({ worldState: today, skeleton });
const look = (world, at) => {
  const t = performance.now();
  const r = verbs.openYourEyes({ x: at.x, y: at.y }, world, { crossing: 363 });
  const ms = performance.now() - t;
  return { ms, radial: JSON.stringify(r.radial), telling: r.tell(), told: (r.fov.carried ?? []).map((c) => c.id).sort() };
};
const base = fresh(); look(base, standpoints[0]);
const B = standpoints.map((at) => look(base, at));
console.log(`the published world: ${today.marks.length} marks; ${N} looks, each from a different place (no look is a repeat)`);
console.log(`the engine's own ground:  median ${q(B.map((b) => b.ms), 0.5).toFixed(0)} ms   9 in 10 under ${q(B.map((b) => b.ms), 0.9).toFixed(0)} ms`);
const T = 64; // grid points per tile side
for (const cell of [5, 10, 25]) {
  const w = fresh(); const real = w.heightfield.elevationAt; const tiles = new Map(); let filled = 0, lastKey = NaN, last = null;
  const node = (gx, gy) => {
    const tx = Math.floor(gx / T), ty = Math.floor(gy / T), key = tx * 1048576 + ty;
    let t = key === lastKey ? last : tiles.get(key);
    if (!t) { t = new Float64Array(T * T).fill(NaN); tiles.set(key, t); }
    lastKey = key; last = t;
    const i = (gx - tx * T) * T + (gy - ty * T);
    let h = t[i];
    if (h !== h) { h = real(gx * cell, gy * cell); t[i] = h; filled += 1; }
    return h;
  };
  w.heightfield.elevationAt = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return real(x, y);
    const fx = x / cell, fy = y / cell, gx = Math.floor(fx), gy = Math.floor(fy), ax = fx - gx, ay = fy - gy;
    const a = node(gx, gy), b = node(gx + 1, gy), c = node(gx, gy + 1), d = node(gx + 1, gy + 1);
    return (a * (1 - ax) + b * ax) * (1 - ay) + (c * (1 - ax) + d * ax) * ay;
  };
  const t0 = performance.now(); const first = standpoints.map((p) => look(w, p)); const fillS = (performance.now() - t0) / 1000;
  const filledAfterFirst = filled;
  // a second world-wide pass from places shifted a few metres, so the looks are new but the grid is mostly full
  const shifted = standpoints.map((p) => ({ x: p.x + 3, y: p.y + 3 }));
  const B2 = shifted.map((p) => look(base, p));
  const G2 = shifted.map((p) => look(w, p));
  let sameTold = 0, sameTelling = 0, sameAll = 0, moved = 0;
  first.forEach((g, i) => {
    if (g.radial === B[i].radial && g.telling === B[i].telling) sameAll += 1;
    if (g.telling === B[i].telling) sameTelling += 1;
    const a = new Set(B[i].told), b = new Set(g.told); const diff = [...a].filter((x) => !b.has(x)).length + [...b].filter((x) => !a.has(x)).length;
    if (diff === 0) sameTold += 1; moved += diff;
  });
  console.log(`grid ${String(cell).padStart(2)} m:  a new look once the grid near it is full: median ${q(G2.map((g) => g.ms), 0.5).toFixed(0)} ms, 9 in 10 under ${q(G2.map((g) => g.ms), 0.9).toFixed(0)} ms (the engine's own ground, same places: ${q(B2.map((g) => g.ms), 0.5).toFixed(0)} ms)`);
  console.log(`             filling: ${filledAfterFirst} grid points in the first ${N} looks (${fillS.toFixed(1)} s in all), ${filled - filledAfterFirst} more in the next ${N}; ${tiles.size} tiles, ${(tiles.size * T * T * 8 / 1e6).toFixed(0)} MB`);
  console.log(`             answers:  same marks told ${sameTold}/${N}   same telling, word for word ${sameTelling}/${N}   whole answer identical ${sameAll}/${N}   marks that moved in or out ${moved}`);
}
