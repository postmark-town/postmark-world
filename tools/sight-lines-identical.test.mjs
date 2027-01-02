// sight-lines-identical.test.mjs — A SIGHT LINE THAT STOPS AT ITS FIRST BLOCK CHANGES NO ANSWER (POS-1530).
//
//   node --test tools/sight-lines-identical.test.mjs
//
// world-engine.mjs § THE EARLY STOP: fieldOfView asks each sight line to stop at the first sample that blocks it, where the
// closest call is never told. It was built on one condition, IDENTICAL ANSWERS, so the test is the condition. It goes red if
// the marks told, their order, or a single word of the telling differs between
//   • THE WHOLE WALK: no stop asked (the engine as it stood, through the engine's own `__sightSeam`), and
//   • THE STOP: the stop asked, on a first look from a place AND on a repeat look from it.
// Both sides keep #566's ray reuse (§ SIGHT REUSE) exactly as it runs today: each side looks at a world of its own, so each
// side's first look starts with nothing reused, and the ground samples each side took are the engine's own tally
// (`sightReuseOf`), never a wrapper (a wrapped heightfield is not reused, so it would measure another engine).
//
// THE MARKS ARE A REAL SETTLEMENT'S. By default the published record (WORLD/world-state.json and WORLD/skeleton.json,
// assembled as the office assembles them). SIGHT_IDENTICAL_STATE and SIGHT_IDENTICAL_SKELETON name another pair to run it
// over instead, such as the office's own `/api/world/state` and `/api/world/skeleton` answers saved from the store (the
// lane's run over S262's sealed snapshot is in POS-1530's pull request). It names no mark and pins no count from either:
// the standpoints are spread over whatever sited marks the record holds, so a crossing's save moves them and breaks nothing.
// The cases a settlement may not happen to hold (a signal whose footing is hidden, a first block that is not the closest
// call) are held on invented ground further down, where they always occur.
//
// WHAT THE COMPARISON CANNOT SEE. Both sides are this engine, with the seam off and on. A change to fieldOfView that the
// seam does not switch moves both sides alike. The pieces on invented ground are there for that: they hold the answers
// themselves (the counts, the first block, the closest call, the samples a stopped line reads), not one walk against the other.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DIALS, __sightSeam, buildHeightfield, fieldOfView, lineOfSight, sightReuseOf } from "./world-engine.mjs";
import { openYourEyes } from "./world-verbs.mjs";
import { assembleWorld } from "./world-build.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WHOLE = { firstBlock: false };   // the whole walk for every mark
const STOP = { firstBlock: true };     // the stop asked where the closest call is never told
const EVENING = 364, MORNING = 363;    // an even crossing is the town's evening, an odd one its morning (world-verbs.mjs § hourOf)

/** Run `fn` with the engine's sight seam set, and put it back. */
function sight(seam, fn) {
  const was = __sightSeam(seam);
  try { return fn(); } finally { __sightSeam(was); }
}
/** Two long strings must be the same string; a red names where they part, not the whole of both. */
function sameText(got, want, what) {
  if (got === want) return;
  let i = 0;
  while (i < got.length && i < want.length && got[i] === want[i]) i += 1;
  assert.fail(`${what} differs at character ${i}\n  the whole walk: …${want.slice(Math.max(0, i - 80), i + 80)}…\n  the stop:       …${got.slice(Math.max(0, i - 80), i + 80)}…`);
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** A heightfield behind a counter, for a single line asked directly: `asked()` is how many times the ground was read. Not reused (it is not buildHeightfield's). */
function counted(hf) {
  let n = 0;
  return { heightfield: { ...hf, elevationAt: (x, y) => { n += 1; return hf.elevationAt(x, y); } }, asked: () => n };
}

// ───────────────────────── the settlement's marks ─────────────────────────
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const worldState = readJson(process.env.SIGHT_IDENTICAL_STATE || join(ROOT, "WORLD", "world-state.json"));
const skeleton = readJson(process.env.SIGHT_IDENTICAL_SKELETON || join(ROOT, "WORLD", "skeleton.json"));
// one world for each side, so each side's ray reuse is its own and starts cold
const worlds = { whole: assembleWorld({ worldState, skeleton }), stop: assembleWorld({ worldState, skeleton }) };
const sideOf = (seam) => (seam.firstBlock ? worlds.stop : worlds.whole);

// 12 standpoints spread over the sited marks in id order, each a different point (a shared point would make a "first" look a repeat)
const STANDPOINTS = (() => {
  const sited = worldState.marks.filter((m) => m.kind === "sited" && m.at).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const taken = new Set(), out = [];
  for (let i = 0; i < 12; i += 1) {
    let j = Math.floor((i * sited.length) / 12);
    while (j < sited.length && taken.has(`${sited[j].at.x},${sited[j].at.y}`)) j += 1;
    if (j >= sited.length) break;
    taken.add(`${sited[j].at.x},${sited[j].at.y}`);
    out.push({ x: sited[j].at.x, y: sited[j].at.y });
  }
  return out;
})();

/** One look under a seam, on that side's world: what was told, in order; the radial; the telling; the whole field of view; the ground samples its rays took. */
function look(at, crossing, seam, opts = {}) {
  const world = sideOf(seam);
  return sight(seam, () => {
    const before = sightReuseOf(world.heightfield).samples;
    const r = openYourEyes({ x: at.x, y: at.y }, world, { crossing, ...opts });
    return {
      told: r.fov.carried.map((m) => m.id),
      radial: JSON.stringify(r.radial),
      telling: r.tell(),
      fov: JSON.stringify(r.fov),
      samples: sightReuseOf(world.heightfield).samples - before,
      hiddenSignals: r.fov.carried.filter((m) => m.signal && m.occludeAt).length,
    };
  });
}
/** THE CONDITION: the marks told, their order, and every word of the telling. The radial and the whole field of view (its counts included) ride along. */
function identical(stop, whole, what) {
  assert.deepEqual(stop.told, whole.told, `${what}: the marks told, and their order`);
  sameText(stop.radial, whole.radial, `${what}: the radial`);
  sameText(stop.telling, whole.telling, `${what}: the telling`);
  sameText(stop.fov, whole.fov, `${what}: the field of view`);
}
const where = (at, crossing) => `(${at.x}, ${at.y}) at crossing ${crossing}`;

test("the settlement: 12 standpoints, an evening and a morning crossing, a first look and a repeat tell what the whole walk tells", () => {
  assert.ok(sightReuseOf(worlds.whole.heightfield) && sightReuseOf(worlds.stop.heightfield), "premise: both sides keep #566's ray reuse");
  assert.equal(STANDPOINTS.length, 12, "premise: the record holds 12 sited marks at 12 different points");
  let wholeFirst = 0, stopFirst = 0, wholeAgain = 0, stopAgain = 0, crossingsDiffer = 0;
  STANDPOINTS.forEach((at, i) => {
    // which crossing is looked at first alternates, so a first look is an evening at one standpoint and a morning at the next
    const [c1, c2] = i % 2 === 0 ? [EVENING, MORNING] : [MORNING, EVENING];
    const whole1 = look(at, c1, WHOLE), first = look(at, c1, STOP);
    const whole1Again = look(at, c1, WHOLE), again = look(at, c1, STOP);
    identical(first, whole1, `a first look from ${where(at, c1)}`);
    identical(again, whole1, `a repeat look from ${where(at, c1)}`);
    identical(whole1Again, whole1, `the whole walk again from ${where(at, c1)}`);
    // the same place at the other crossing: the fog and the light differ, the land does not
    const whole2 = look(at, c2, WHOLE), later = look(at, c2, STOP);
    identical(later, whole2, `a look from ${where(at, c2)}, after crossing ${c1}`);
    if (whole1.telling !== whole2.telling) crossingsDiffer += 1;
    wholeFirst += whole1.samples; stopFirst += first.samples; wholeAgain += whole1Again.samples; stopAgain += again.samples;
  });
  assert.ok(crossingsDiffer > 0, "premise: the evening and the morning are different tellings");
  assert.ok(stopFirst < wholeFirst, `the stop was asked: the first looks took ${stopFirst} ground samples, the whole walk's ${wholeFirst}`);
  assert.ok(stopAgain * 20 < stopFirst && wholeAgain * 20 < wholeFirst,
    `the first looks were first looks: repeats took ${stopAgain} (stop) and ${wholeAgain} (whole) against ${stopFirst} and ${wholeFirst}`);
});

test("the settlement: the explain read is the whole walk's, `why` rows and their closest calls included", () => {
  let landCuts = 0;
  for (const i of [1, 4, 7, 10]) {
    const at = STANDPOINTS[i], crossing = i % 2 === 0 ? EVENING : MORNING;
    look(at, crossing, STOP);                               // a plain look first: this side now holds this standpoint's stopped rays
    const whole = look(at, crossing, WHOLE, { explain: true });
    const stop = look(at, crossing, STOP, { explain: true });
    identical(stop, whole, `an explain read from ${where(at, crossing)}, after a plain look from there`);
    identical(look(at, crossing, STOP), look(at, crossing, WHOLE), `a plain look from ${where(at, crossing)}, after the explain read`);
    assert.ok(whole.fov.includes('"explain":{'), "the explain read carries its `explain`");
    landCuts += whole.fov.split('"decision":"land"').length - 1;
  }
  assert.ok(landCuts > 0, "premise: the record holds marks the land cuts, so `why` rows with a closest call were compared");
});

test("the settlement: a look under moved dials is the whole walk's (the step, the default top, the eye and the clearance)", () => {
  const moved = [
    ["a longer step", { ...DIALS, los_step_m: 60 }],
    ["a lower default top", { ...DIALS, default_mark_top_m: 0.5 }],
    ["a higher eye and a wider clearance", { ...DIALS, eye_height_m: 12, los_clearance_m: 2 }],
  ];
  const answersMoved = new Map(moved.map(([name]) => [name, 0]));
  for (const i of [0, 5, 9]) {
    const at = STANDPOINTS[i], crossing = i % 2 === 0 ? EVENING : MORNING;
    const plain = look(at, crossing, WHOLE);
    for (const [name, dials] of moved) {
      const whole = look(at, crossing, WHOLE, { dials });
      identical(look(at, crossing, STOP, { dials }), whole, `${name}: a look from ${where(at, crossing)}`);
      identical(look(at, crossing, STOP, { dials }), whole, `${name}: again from ${where(at, crossing)}`);
      if (whole.fov !== plain.fov) answersMoved.set(name, answersMoved.get(name) + 1);
    }
  }
  for (const [name, n] of answersMoved) assert.ok(n > 0, `premise: ${name} changes the answer at one standpoint at least`);
});

test("the settlement: with every mark in view carried, a signal's row is the whole walk's", (t) => {
  let hidden = 0;
  for (const i of [2, 6, 11]) {
    const at = STANDPOINTS[i], crossing = i % 2 === 0 ? EVENING : MORNING;
    const whole = look(at, crossing, WHOLE, { budget: 1e9 });   // no budget: every signal in view has a row
    identical(look(at, crossing, STOP, { budget: 1e9 }), whole, `every mark in view from ${where(at, crossing)}`);
    identical(look(at, crossing, STOP, { budget: 1e9 }), whole, `every mark in view from ${where(at, crossing)}, again`);
    hidden += whole.hiddenSignals;
  }
  // not asserted: a settlement need not hold a signal behind a rise. The invented ridge below always does.
  t.diagnostic(`signal rows carried with a hidden footing in these looks: ${hidden}`);
});

test("the settlement: inside an entered mark, the framed look is the whole walk's", () => {
  // the marks another sited mark is placed in (its `placementParent`): entering one scopes sight to it
  const sited = worldState.marks.filter((m) => m.kind === "sited" && m.at && m.extent);
  const holders = sited.filter((p) => p.extent.w < 2000 && sited.some((c) => c !== p && (c.placementParent ?? c.parent) === p.id))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  assert.ok(holders.length >= 3, `premise: the record holds marks with marks inside them (${holders.length})`);
  let framedDiffer = 0;
  for (const p of [holders[0], holders[Math.floor(holders.length / 2)], holders[holders.length - 1]]) {
    for (const crossing of [EVENING, MORNING]) {
      const whole = look(p.at, crossing, WHOLE, { entered: [p.id] });
      identical(look(p.at, crossing, STOP, { entered: [p.id] }), whole, `inside ${p.id} at crossing ${crossing}`);
      if (whole.fov !== look(p.at, crossing, WHOLE).fov) framedDiffer += 1;
    }
  }
  assert.ok(framedDiffer > 0, "premise: entering a mark changes what is seen, so the frame was in play");
});

// ───────────────────────── invented ground ─────────────────────────
const light = { dawn_pole_m: { x: 5000, y: -5000 }, dark_pole_m: { x: -5000, y: 5000 } };
const worldOf = (marks, heightfield) => ({ marks, terrain: { far_features: [], features: [], elevation: {} }, heightfield, light, fogCeilingM: 22 });
// a ridge between the eye at the origin and a mark 1 km east: the ground first crosses the line on the near slope, and stands furthest above it at the crest
const ridgeHF = () => buildHeightfield({ controlPoints: [{ x: 0, y: 0, h: 5 }, { x: 500, y: 0, h: 80 }, { x: 1000, y: 0, h: 5 }, { x: 2000, y: 0, h: 5 }] });
// rolling ground from a seed: the same hills every run
function hillsHF(seed, n = 120) {
  const u = mulberry32(seed);
  return buildHeightfield({ controlPoints: Array.from({ length: n }, (_, i) => ({ x: (u() - 0.5) * 4000, y: (u() - 0.5) * 4000, h: u() * 120, id: `p${i}` })) });
}

test("a signal behind a ridge: its row and the explain read carry the closest call, never the first block", () => {
  const marks = [
    { id: "sig/lamp", kind: "sited", household: "sig", at: { x: 1000, y: 0 }, extent: { w: 4, h: 4 }, weight: 5, signal: true },
    { id: "low/shed", kind: "sited", household: "low", at: { x: 1000, y: 40 }, extent: { w: 4, h: 4 }, weight: 5 },
  ];
  const eye = { x: 0, y: 0 };
  const probe = ridgeHF();
  const line = (to, firstBlock) => lineOfSight({ from: eye, to, heightfield: probe, targetTopM: DIALS.default_mark_top_m, firstBlock });
  const closest = line(marks[0].at, false), firstBlock = line(marks[0].at, true);
  assert.equal(closest.visible, false, "premise: the ridge hides the signal's footing");
  assert.notDeepEqual(firstBlock.occludeAt, closest.occludeAt, "premise: the first block is not the closest call, so asking the stop for a signal would show");
  const w = worldOf(marks, ridgeHF());
  for (const [name, seam] of [["the whole walk", WHOLE], ["the stop, a first look", STOP], ["the stop, a repeat look", STOP]]) {
    const fov = sight(seam, () => fieldOfView(eye, w, { crossing: 0 }));
    const row = fov.carried.find((m) => m.id === "sig/lamp");
    assert.ok(row, `${name}: the signal is carried though its footing is hidden`);
    assert.deepEqual(row.occludeAt, closest.occludeAt, `${name}: the signal's row carries the closest call`);
    assert.equal(fov.carried.some((m) => m.id === "low/shed"), false, `${name}: the plain mark behind the ridge is not told`);
    assert.equal(fov.counts.occluded, 1, `${name}: and it is counted behind the ground`);
    const why = sight(seam, () => fieldOfView(eye, w, { crossing: 0, explain: true })).explain;
    assert.equal(why["low/shed"].decision, "land");
    assert.deepEqual(why["low/shed"].occludeAt, line(marks[1].at, false).occludeAt, `${name}: the explain read's land cut is the closest call`);
  }
});

test("a mark the fog hides and the land hides too is counted behind the ground: its line is still walked", () => {
  // the counts tell "behind the ground" from "lost to fog" by the sight line, so the line is walked even for a mark the
  // fog has already hidden. Skipping it there would tell the same marks and change the counts line of the telling.
  const ground = () => buildHeightfield({ controlPoints: [{ x: 0, y: 0, h: 5 }, { x: 0, y: 3000, h: 200 }, { x: 0, y: 6000, h: 5 },
    { x: 3000, y: 0, h: 5 }, { x: 6000, y: 0, h: 5 }, { x: -6000, y: 0, h: 5 }, { x: 0, y: -6000, h: 5 }] });
  const marks = [
    { id: "far/behind", kind: "sited", household: "far", at: { x: 0, y: 6000 }, extent: { w: 4, h: 4 }, weight: 5, top_m: 0 },      // a 200 m ridge stands between
    { id: "far/open", kind: "sited", household: "open", at: { x: 6000, y: 0 }, extent: { w: 4, h: 4 }, weight: 5, top_m: 3000 },     // a top no ground reaches
  ];
  const sides = { whole: worldOf(marks, ground()), stop: worldOf(marks, ground()) };
  let thick = 1, clear = 1, most = 0, least = 1;   // the thickest and the thinnest fog of the first 200 crossings
  for (let c = 1; c < 200; c += 1) { const t = sight(WHOLE, () => fieldOfView({ x: 0, y: 0 }, sides.whole, { crossing: c })).fog.thickness; if (t > most) { most = t; thick = c; } if (t < least) { least = t; clear = c; } }
  for (const [name, seam, w] of [["the whole walk", WHOLE, sides.whole], ["the stop, a first look", STOP, sides.stop], ["the stop, a repeat look", STOP, sides.stop]]) {
    const open = sight(seam, () => fieldOfView({ x: 0, y: 0 }, w, { crossing: clear }));
    assert.deepEqual(open.carried.map((m) => m.id), ["far/open"], `${name}, clear air: the land hides one mark and not the other`);
    assert.deepEqual([open.counts.occluded, open.counts.fogHidden], [1, 0], `${name}, clear air: one behind the ground`);
    const fogged = sight(seam, () => fieldOfView({ x: 0, y: 0 }, w, { crossing: thick }));
    assert.deepEqual(fogged.carried.map((m) => m.id), [], `${name}, thick fog: neither is told`);
    assert.deepEqual([fogged.counts.occluded, fogged.counts.fogHidden], [1, 1], `${name}, thick fog: the one the land hides too is still behind the ground, the other is lost to fog`);
  }
});

/** The first sample along a line that blocks it, found the plain way: `at` is its index, `occludeAt` what the walk reports for it. Null: none blocks. */
function firstBlockOf({ from, to, heightfield, eyeH = DIALS.eye_height_m, targetTopM = 0, step = DIALS.los_step_m, clearanceM = DIALS.los_clearance_m }) {
  const eye = heightfield.elevationAt(from.x, from.y) + eyeH, top = heightfield.elevationAt(to.x, to.y) + targetTopM;
  const n = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / step);
  for (let i = 1; i < n; i += 1) {
    const x = from.x + (to.x - from.x) * (i / n), y = from.y + (to.y - from.y) * (i / n), g = heightfield.elevationAt(x, y);
    if (eye + (top - eye) * (i / n) - g < clearanceM) return { at: i, occludeAt: { x: Math.round(x), y: Math.round(y), ground: +g.toFixed(1) } };
  }
  return null;
}

test("the stop's `visible` is the whole walk's for every line; a seen line is the same answer whole, a blocked one stops at its first block", () => {
  const hills = hillsHF(7);
  const { heightfield, asked } = counted(hills);
  const u = mulberry32(11);
  let seen = 0, blocked = 0, stoppedShort = 0, wholeAsked = 0, stopAsked = 0;
  for (let s = 0; s < 6; s += 1) {
    const from = { x: (u() - 0.5) * 3000, y: (u() - 0.5) * 3000 };
    for (let k = 0; k < 120; k += 1) {
      const args = { from, to: { x: (u() - 0.5) * 3600, y: (u() - 0.5) * 3600 }, heightfield, targetTopM: u() < 0.5 ? 4 : 0, eyeH: 1.7 + (s % 3) * 20 };
      let n = asked(); const whole = lineOfSight(args); wholeAsked += asked() - n;
      n = asked(); const stop = lineOfSight({ ...args, firstBlock: true }); const reads = asked() - n; stopAsked += reads;
      assert.equal(stop.visible, whole.visible, `standpoint ${s}, line ${k}`);
      const first = firstBlockOf({ ...args, heightfield: hills });
      assert.equal(first === null, whole.visible, `standpoint ${s}, line ${k}: a line is seen exactly when no sample blocks it`);
      if (whole.visible) { seen += 1; assert.deepEqual(stop, whole, `standpoint ${s}, line ${k}: a seen line is the same answer in every field`); }
      else {
        blocked += 1;
        assert.deepEqual(stop.occludeAt, first.occludeAt, `standpoint ${s}, line ${k}: the stopped line reports its first block`);
        assert.equal(reads, 2 + first.at, `standpoint ${s}, line ${k}: and read the ground no further (the two ends, then the samples up to it)`);
        if (stop.occludeAt.x !== whole.occludeAt.x || stop.occludeAt.y !== whole.occludeAt.y) stoppedShort += 1;
      }
    }
  }
  assert.ok(seen > 50 && blocked > 50, `premise: the hills hide some lines and not others (${seen} seen, ${blocked} blocked)`);
  assert.ok(stoppedShort > 0 && stopAsked < wholeAsked, `premise: the stop stopped short (${stoppedShort} lines; ${stopAsked} reads of the ground against ${wholeAsked})`);
});

test("the reuse keeps a stopped ray and a whole one apart, and tallies the samples a stopped ray took", () => {
  const hf = ridgeHF();
  const args = { from: { x: 0, y: 0 }, to: { x: 1000, y: 0 }, heightfield: hf, targetTopM: 4 };
  const plain = { ...hf, elevationAt: hf.elevationAt };   // the same ground, not reused: the answer as traced
  const wholeTraced = lineOfSight({ ...args, heightfield: plain }), stopTraced = lineOfSight({ ...args, heightfield: plain, firstBlock: true });
  assert.notDeepEqual(stopTraced.occludeAt, wholeTraced.occludeAt, "premise: on this ridge the first block is not the closest call");
  const first = firstBlockOf(args);
  const s0 = sightReuseOf(hf);
  assert.deepEqual(lineOfSight(args), wholeTraced, "the whole ray, traced and kept");
  const s1 = sightReuseOf(hf);
  assert.equal(s1.samples - s0.samples, Math.ceil(1000 / DIALS.los_step_m) + 1, "the whole ray: its two ends and every sample between");
  assert.deepEqual(lineOfSight({ ...args, firstBlock: true }), stopTraced, "the stopped ray is its own answer, never the kept whole one");
  const s2 = sightReuseOf(hf);
  assert.equal(s2.misses, s1.misses + 1, "traced, not served from the whole ray");
  assert.equal(s2.samples - s1.samples, 2 + first.at, "and tallied as the samples it took: its two ends, then up to its first block");
  assert.deepEqual(lineOfSight(args), wholeTraced, "the whole ray again: the closest call, from its own kept ray");
  assert.deepEqual(lineOfSight({ ...args, firstBlock: true }), stopTraced, "the stopped ray again, from its own");
  const s3 = sightReuseOf(hf);
  assert.equal(s3.hits, s2.hits + 2, "both answered from what each kept");
  assert.equal(s3.samples, s2.samples, "with no ground sample");
  // only `true` asks the stop: a truthy non-boolean is the whole walk, as the parameter was absent before
  assert.deepEqual(lineOfSight({ ...args, heightfield: plain, firstBlock: 1 }), wholeTraced, "firstBlock: 1 is not a request to stop");
});
