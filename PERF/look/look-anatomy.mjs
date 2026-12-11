// look-anatomy.mjs — what one look spends its terrain lookups on (Scale campaign, POS-1523).
// Counts the engine's elevationAt calls per look and sorts the marks it tested by what the
// engine decided about each. Today's published world, read-only, stdout only.
//   node measure/look-anatomy.mjs <path to my postmark-world clone> [ref, default origin/main]
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
const repo = resolve(process.argv[2] ?? ".");
const ref = process.argv[3] ?? "origin/main";
const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8", maxBuffer: 64 << 20 });
const { assembleWorld } = await import(pathToFileURL(join(repo, "tools", "world-build.mjs")));
const engine = await import(pathToFileURL(join(repo, "tools", "world-engine.mjs")));
const today = JSON.parse(git("show", `${ref}:WORLD/world-state.json`));
const skeleton = JSON.parse(git("show", `${ref}:WORLD/skeleton.json`));
const world = assembleWorld({ worldState: today, skeleton });
let calls = 0;
const real = world.heightfield.elevationAt;
world.heightfield.elevationAt = (x, y) => { calls += 1; return real(x, y); };
const early = today.marks.filter((m) => m.kind === "sited" && m.at && m.date && m.date.slice(0, 10) <= "2026-08-15").sort((a, b) => (a.id < b.id ? -1 : 1));
const N = 24, tot = {}; let sumCalls = 0, sumSeen = 0;
for (let i = 0; i < N; i++) {
  const at = early[Math.floor((i * early.length) / N)].at;
  calls = 0;
  const fov = engine.fieldOfView({ x: at.x, y: at.y }, world, { crossing: 363, explain: true });
  sumCalls += calls;
  const why = fov.why ?? fov.explain ?? {};
  for (const w of Object.values(why)) tot[w.decision] = (tot[w.decision] ?? 0) + 1;
  sumSeen += (fov.seen ?? fov.marks ?? []).length;
}
const sited = today.marks.filter((m) => m.at).length;
console.log(`marks ${today.marks.length}, with a site ${sited}; ${N} looks`);
console.log(`terrain lookups per look: ${Math.round(sumCalls / N)}`);
console.log("what the engine decided, per look (mean):");
for (const [k, v] of Object.entries(tot).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(16)} ${(v / N).toFixed(0)}`);
console.log("fov keys:", Object.keys(engine.fieldOfView({ x: early[0].at.x, y: early[0].at.y }, world, { crossing: 363 })).join(", "));
