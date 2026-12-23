#!/usr/bin/env node
// tools/perf/sight-cost.mjs — WHAT ONE ANSWER'S SIGHT COSTS WHERE RESIDENTS GATHER (POS-1767). A manual measurement, not a test
// and not a CI step. Run it with --expose-gc so the memory the reuse keeps is measured.
//
//   node --expose-gc tools/perf/sight-cost.mjs                                  # the invented crowded fixture, this tree's engine
//   node --expose-gc tools/perf/sight-cost.mjs --tools <dir>                    # the same with another tree's tools/ ("before")
//   node --expose-gc tools/perf/sight-cost.mjs --record <dir> [--tools <dir>]   # a real World record (a checkout's WORLD/)
//
// THE FIXTURE is invented and deterministic (a seeded generator, no clock in it): a 12 km town of rolling ground (700 control
// points) and 2,400 marks with three dense event sites. A REAL RECORD is a World checkout's WORLD/world-state.json and skeleton.json,
// assembled by the tools' own world-build.mjs as the office assembles it; its three sites are where residents gathered on the
// evening of 21 December 2026 (the prod store's events, read by Jetto for POS-1767): the Town Centre, lupi's reading and the fire pit
// at Hartfield.
//
// THE CROWD, on either: at each site twelve residents gather, six at the site's own point (where a walk to the event puts them) and
// six at their own points a few metres off, and every one acts four times, each act's answer opening their eyes
// (world-verbs.mjs § openYourEyes, the road of the office's worldEyes): 144 answers, the residents of every site acting in turn.
//
// It prints ONE JSON line: the dataset's size; per answer, the cold cost (the first answer at a standpoint) and the warm cost (an
// answer at a standpoint already answered), median and p90 milliseconds, on the engine's own field and on a plain copy of it the
// engine does not recognise (no reuse); the sight lines traced and reused, the ground samples taken with and without reuse, and the
// memory the reuse keeps (heap and array buffers after a full collection, the field still held); and the digests. `digest` hashes
// every answer's whole telling (fov, radial, the told text) in order; `arms` (a real record only) hashes one answer per office call
// arm at each site (office release/2026-w52.3: the creature hook's { x, y } read with no actor; an embodied read by the event's host
// with nothing entered and with the place entered; the view read's budgets 30 and 60), at crossings 385 and 386 (the evening of 21
// December, UTC). Old and new engines must print the same digests. Times are this machine's; the counts and digests are not.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const argv = process.argv.slice(2);
const flag = (name) => (argv.includes(name) ? resolve(argv[argv.indexOf(name) + 1]) : null);
const toolsAt = flag("--tools") ?? join(dirname(fileURLToPath(import.meta.url)), "..");
const recordAt = flag("--record");
const engine = await import(pathToFileURL(join(toolsAt, "world-engine.mjs")).href);
const verbs = await import(pathToFileURL(join(toolsAt, "world-verbs.mjs")).href);
const { buildHeightfield } = engine;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r = rng(1767);

// ── the dataset: a world maker (a fresh world, with its own field, each call) and the sites ──
let makeWorld, SITES, CROSSING, size;
if (recordAt) {
  const build = await import(pathToFileURL(join(toolsAt, "world-build.mjs")).href);
  const worldState = JSON.parse(readFileSync(join(recordAt, "WORLD/world-state.json"), "utf8"));
  const skeleton = JSON.parse(readFileSync(join(recordAt, "WORLD/skeleton.json"), "utf8"));
  makeWorld = () => {
    const w = build.assembleWorld({ worldState: structuredClone(worldState), skeleton: structuredClone(skeleton) });
    if (!w.households && worldState.households) w.households = worldState.households;   // as the office attaches it (src/world.mjs § world)
    return w;
  };
  SITES = [
    { name: "A Little Light at Year's End", host: "rei", place: "the-town/the-town-centre", x: -54, y: -79.5 },
    { name: "ale li wan: one sentence, many readers", host: "lupi", place: null, x: -1400, y: -3031 },
    { name: "Karavaki at Hartfield", host: "leo-hart", place: "leo-hart/the-fire-pit", x: 929, y: 5642 },
  ];
  CROSSING = 385;
  const w = makeWorld();
  size = { record: recordAt, marks: w.marks.length, marks_placed: w.marks.filter((m) => m.at).length, control_points: w.heightfield.controlPoints?.length ?? null,
    landforms: w.heightfield.landforms?.length ?? 0 };
} else {
  const HALF = 6000;
  const controlPoints = [];
  for (let i = 0; i < 700; i += 1) {
    const x = Math.round((r() * 2 - 1) * HALF), y = Math.round((r() * 2 - 1) * HALF);
    const h = Math.round((30 + 25 * Math.sin(x / 900) + 20 * Math.cos(y / 700) + 15 * Math.sin((x + y) / 450) + r() * 6) * 10) / 10;
    controlPoints.push({ x, y, h, id: `cp${i}` });
  }
  SITES = [{ x: -2200, y: 1400 }, { x: 900, y: -1800 }, { x: 2600, y: 2300 }];
  const marks = [{ id: "the-town/let-there-be-light", by: "the-town", kind: "sited", at: { x: 0, y: 0 }, extent: { w: 50000, h: 50000 }, body: "the world frame", weight: 0 }];
  for (let i = 0; i < 2400; i += 1) {
    const site = i < 900 ? SITES[i % 3] : null;
    const at = site
      ? { x: Math.round(site.x + (r() * 2 - 1) * 400), y: Math.round(site.y + (r() * 2 - 1) * 400) }
      : { x: Math.round((r() * 2 - 1) * HALF), y: Math.round((r() * 2 - 1) * HALF) };
    const by = `res${Math.floor(r() * 300)}`;
    marks.push({ id: `${by}/m${i}`, by, household: `hh${Math.floor(r() * 120)}`, kind: "sited", at, extent: { w: 2 + Math.round(r() * 30), h: 2 + Math.round(r() * 30) },
      body: `mark ${i}`, weight: Math.floor(r() * 6), ...(r() < 0.03 ? { signal: true } : {}), ...(r() < 0.1 ? { top_m: Math.round(r() * 20) } : {}) });
  }
  const light = { dawn_pole_m: { x: 5000, y: -5000 }, dark_pole_m: { x: -5000, y: 5000 } };
  makeWorld = () => ({ marks, terrain: { far_features: [], features: [], elevation: {} }, heightfield: buildHeightfield({ controlPoints }), light, fogCeilingM: 22 });
  CROSSING = 300;
  size = { control_points: controlPoints.length, marks: marks.length };
}

const STANDS = [];
for (const [s, site] of SITES.entries()) {
  for (let k = 0; k < 12; k += 1) {
    const at = k < 6 ? { x: site.x, y: site.y } : { x: site.x + Math.round((r() * 2 - 1) * 15 * 100) / 100, y: site.y + Math.round((r() * 2 - 1) * 15 * 100) / 100 };
    STANDS.push({ name: `guest-${s}-${k}`, at });
  }
}
const ACTS = 4;
const answers = [];
for (let a = 0; a < ACTS; a += 1) for (const s of STANDS) answers.push(s);   // each round, every resident at every site acts once

// ── one pass of the crowd ───────────────────────────────────────────────────
const canon = (v) => JSON.stringify(v, (_, x) => (typeof x === "number" && !Number.isFinite(x) ? String(x) : x));
const telling = (out) => canon({ fov: out.fov, radial: out.radial, told: out.tell() });
function pass(world) {
  const seen = new Set(), cold = [], warm = [], digest = createHash("sha256");
  for (const s of answers) {
    const key = `${s.at.x},${s.at.y}`;
    const t0 = process.hrtime.bigint();
    const out = verbs.openYourEyes({ x: s.at.x, y: s.at.y, name: s.name }, world, { crossing: CROSSING });
    const told = telling(out);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    (seen.has(key) ? warm : cold).push(ms);
    seen.add(key);
    digest.update(told);
  }
  return { cold, warm, digest: digest.digest("hex") };
}
const stat = (xs) => { const s = [...xs].sort((a, b) => a - b); const q = (p) => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1) : null; return { n: s.length, median_ms: q(0.5), p90_ms: q(0.9) }; };
const plainOf = (w, count) => ({ ...w, heightfield: { elevationAt: (x, y) => { count.n += 1; return w.heightfield.elevationAt(x, y); }, controlPoints: w.heightfield.controlPoints } });

// NO REUSE: the same engine on a plain copy of the field (one it does not recognise), every ground sample counted; what a pass
// leaves held without reuse (the field's own lazily built indexes) is measured too, so the reuse's own share is the difference
const gcOk = typeof globalThis.gc === "function";
const heldBytes = () => { globalThis.gc(); globalThis.gc(); const m = process.memoryUsage(); return m.heapUsed + m.arrayBuffers; };
const plainCount = { n: 0 };
const plainWorld = plainOf(makeWorld(), plainCount);
const before0 = gcOk ? heldBytes() : null;
const uncached = pass(plainWorld);
const retainedPlain = gcOk ? heldBytes() - before0 : null;
// THE ENGINE'S OWN FIELD, as the office holds it, and what it keeps after
const world = makeWorld();
const before = gcOk ? heldBytes() : null;
const reused = pass(world);
const retained = gcOk ? heldBytes() - before : null;
const reuse = typeof engine.sightReuseOf === "function" ? engine.sightReuseOf(world.heightfield) : null;
// THE CEILING: a fresh field filled to its capacity with rays from the crowd's own standpoints to targets spread over the town
// (keys of the real length), and the memory it then keeps
let full = null;
if (reuse && gcOk && argv.includes("--fill")) {
  const f = makeWorld().heightfield, b = heldBytes();
  for (let i = 0; engine.sightReuseOf(f).size < engine.sightReuseOf(f).capacity; i += 1) {
    const s = STANDS[i % STANDS.length].at;
    engine.lineOfSight({ from: s, to: { x: s.x + 0.37 * (i % 7919) + 0.5, y: s.y + 0.29 * Math.floor(i / 7919) + 0.5 }, heightfield: f, targetTopM: 4 });
  }
  full = { rays: engine.sightReuseOf(f).size, retained_bytes: heldBytes() - b };
}
// the samples an answer takes OUTSIDE its sight lines (each mark's own height, the standpoint's ground): one answer at every
// distinct standpoint on a plain copy, less the ray samples a fresh field takes for the same answers
let outside = null;
if (reuse) {
  const once = [...new Map(STANDS.map((s) => [`${s.at.x},${s.at.y}`, s])).values()];
  const fresh = makeWorld(), count = { n: 0 }, plain = plainOf(fresh, count);
  for (const s of once) {
    verbs.openYourEyes({ x: s.at.x, y: s.at.y, name: s.name }, plain, { crossing: CROSSING });
    verbs.openYourEyes({ x: s.at.x, y: s.at.y, name: s.name }, fresh, { crossing: CROSSING });
  }
  outside = (count.n - engine.sightReuseOf(fresh.heightfield).samples) / once.length;
}

// ── THE OFFICE'S CALL ARMS at each real site (a record only): one digest an arm, on the engine's own field ──
let arms = null;
if (recordAt) {
  arms = {};
  const armWorld = makeWorld();
  for (const site of SITES) {
    const variants = [
      ["creatures-hook {x,y}", { actor: null, entered: null }],
      ["embodied, nothing entered", { actor: site.host, entered: [] }],
      ["view read, budget 30", { actor: site.host, entered: [], budget: 30 }],
      ...(site.place ? [["embodied, the place entered", { actor: site.host, entered: [site.place] }], ["view read, the place entered, budget 60", { actor: site.host, entered: [site.place], budget: 60 }]] : []),
    ];
    for (const crossing of [385, 386]) for (const [arm, opts] of variants) {
      const out = verbs.openYourEyes({ x: site.x, y: site.y, name: site.host }, armWorld, { crossing, ...opts });
      arms[`${site.host} · ${arm} · crossing ${crossing}`] = createHash("sha256").update(telling(out)).digest("hex").slice(0, 16);
    }
  }
}

console.log(JSON.stringify({
  tools: toolsAt,
  dataset: { ...size, event_sites: SITES.length, residents: STANDS.length, distinct_standpoints: new Set(STANDS.map((s) => `${s.at.x},${s.at.y}`)).size,
    acts_each: ACTS, answers: answers.length, crossing: CROSSING },
  no_reuse: { cold: stat(uncached.cold), warm: stat(uncached.warm), ground_samples: plainCount.n, ground_samples_per_answer: Math.round(plainCount.n / answers.length) },
  engine_field: { cold: stat(reused.cold), warm: stat(reused.warm),
    ...(reuse ? { rays_traced: reuse.misses, rays_reused: reuse.hits, rays_held: reuse.size, capacity: reuse.capacity, evicted: reuse.evicted,
      retained_bytes: retained, retained_no_reuse_bytes: retainedPlain,
      reuse_retained_bytes: retained == null ? null : retained - retainedPlain,
      reuse_bytes_per_ray: retained == null || !reuse.size ? null : Math.round((retained - retainedPlain) / reuse.size),
      ...(full ? { at_capacity: full } : {}),
      ray_ground_samples: reuse.samples, outside_ray_samples_per_answer: outside,
      ground_samples: Math.round(outside * answers.length + reuse.samples),
      ground_samples_per_answer: Math.round((outside * answers.length + reuse.samples) / answers.length) } : { reuse: "none in this engine" }) },
  same_telling: uncached.digest === reused.digest,
  digest: reused.digest,
  ...(arms ? { arms } : {}),
}));
