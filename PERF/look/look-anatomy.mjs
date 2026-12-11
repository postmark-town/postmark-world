// look-anatomy.mjs — what one look spends its terrain lookups on (POS-1523).
//
// Counts the engine's elevationAt calls per look on the published world, three ways (the whole walk, a first look
// with the build, a repeat look with the build; switched with the engine's `__sightSeam`), and sorts the marks the
// engine tested by what it decided about each. Read-only, stdout only.
//
//   node PERF/look/look-anatomy.mjs [repo root, default this one] [looks, default 24]
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";

const repo = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..", ".."));
const N = Number(process.argv[3] ?? 24);
const { assembleWorld } = await import(pathToFileURL(join(repo, "tools", "world-build.mjs")));
const engine = await import(pathToFileURL(join(repo, "tools", "world-engine.mjs")));
const today = JSON.parse(readFileSync(join(repo, "WORLD", "world-state.json"), "utf8"));
const skeleton = JSON.parse(readFileSync(join(repo, "WORLD", "skeleton.json"), "utf8"));
const assembled = assembleWorld({ worldState: today, skeleton });
// the ground behind a counter, on a heightfield object of its own, before any look
let calls = 0;
const world = { ...assembled, heightfield: { ...assembled.heightfield, elevationAt: (x, y) => { calls += 1; return assembled.heightfield.elevationAt(x, y); } } };
const WHOLE = { keep: false, firstBlock: false }, BUILT = { keep: true, firstBlock: true };
const counted = (seam, fn) => { const was = engine.__sightSeam(seam); try { calls = 0; const r = fn(); return { r, calls }; } finally { engine.__sightSeam(was); } };

const early = today.marks.filter((m) => m.kind === "sited" && m.at && m.date && m.date.slice(0, 10) <= "2026-08-15").sort((a, b) => (a.id < b.id ? -1 : 1));
const tot = {}; let whole = 0, first = 0, again = 0, lines = 0, told = 0;
for (let i = 0; i < N; i += 1) {
  const at = early[Math.floor((i * early.length) / N)].at, state = { x: at.x, y: at.y };
  const explained = counted(WHOLE, () => engine.fieldOfView(state, world, { crossing: 363, explain: true })).r;
  for (const w of Object.values(explained.explain)) tot[w.decision] = (tot[w.decision] ?? 0) + 1;
  lines += explained.counts.candidates; told += explained.carried.length;
  whole += counted(WHOLE, () => engine.fieldOfView(state, world, { crossing: 363 })).calls;
  first += counted(BUILT, () => engine.fieldOfView(state, world, { crossing: 363 })).calls;
  again += counted(BUILT, () => engine.fieldOfView(state, world, { crossing: 363 })).calls;
}
const mean = (x) => Math.round(x / N).toLocaleString("en-US");
console.log(`marks ${today.marks.length}, with a place ${today.marks.filter((m) => m.at).length}; ${N} looks (fieldOfView alone), crossing 363; means per look`);
console.log(`sight lines walked: ${mean(lines)}   marks told: ${mean(told)}`);
console.log(`terrain lookups, the whole walk:           ${mean(whole)}`);
console.log(`terrain lookups, a first look (the build):  ${mean(first)}`);
console.log(`terrain lookups, a repeat look (the build): ${mean(again)}`);
console.log("what the engine decided:");
for (const [k, v] of Object.entries(tot).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(16)} ${(v / N).toFixed(0)}`);
