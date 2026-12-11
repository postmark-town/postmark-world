// look-memo.mjs — the kept sight line, measured (Scale campaign, POS-1523).
// Runs against my world clone's campaign-scale-look branch, whose engine keeps each sight
// line per heightfield and standpoint. Run it twice and compare the two "answers" hashes:
//   LOS_MEMO=0 node measure/look-memo.mjs repos/postmark-world     (the engine as it is)
//   node measure/look-memo.mjs repos/postmark-world                (with the kept sight line)
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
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
const h = createHash("sha256");
const look = (at, crossing = 363) => { const t = performance.now(); const r = verbs.openYourEyes({ x: at.x, y: at.y }, world, { crossing }); const ms = performance.now() - t; return { ms, out: JSON.stringify(r.radial) + r.tell() }; };
look(standpoints[N - 1]); // warm the JIT from a standpoint that is measured last
const first = [], again = [], later = [];
for (const at of standpoints.slice(0, N - 1)) {
  const a = look(at); first.push(a.ms); h.update(a.out);
  const b = look(at); again.push(b.ms); h.update(b.out);
  const c = look(at, 364); later.push(c.ms); h.update(c.out); // the same place at the next crossing: fog and light differ, the land doesn't
}
const f = (xs) => `median ${q(xs, 0.5).toFixed(0)} ms, 9 in 10 under ${q(xs, 0.9).toFixed(0)} ms`;
console.log(`LOS_MEMO=${process.env.LOS_MEMO ?? "on"}  ${today.marks.length} marks, ${N - 1} standpoints`);
console.log(`  first look from a place:            ${f(first)}`);
console.log(`  a second look from the same place:  ${f(again)}`);
console.log(`  the same place at the next crossing: ${f(later)}`);
console.log(`  answers: ${h.digest("hex").slice(0, 16)}   heap ${(process.memoryUsage().heapUsed / 1e6).toFixed(0)} MB`);
