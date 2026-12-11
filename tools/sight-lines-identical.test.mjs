// sight-lines-identical.test.mjs — THE KEPT SIGHT LINE AND THE EARLY STOP CHANGE NO ANSWER (POS-1523).
//
// world-engine.mjs § lineOfSight keeps each sight line it has walked, and fieldOfView asks it to stop at the first
// block where the closest call is never told. Both were built on one condition: IDENTICAL ANSWERS. So the test is the
// condition. It goes red if the set of marks told, their order, or a single word of the telling differs between
//   • THE WHOLE WALK: nothing kept, no stop asked (the engine as it stood, through the engine's own `__sightSeam`), and
//   • THE BUILD: lines kept and the stop asked, on a first look from a place AND on a repeat look from it.
//
// THIS READS THE PUBLISHED WORLD (WORLD/world-state.json and WORLD/skeleton.json, assembled as the office assembles
// them), because the condition is about a real settlement's marks. It names no mark and pins no count from it: the
// standpoints are spread over whatever sited marks the record holds, so a crossing's save moves them and breaks nothing.
// The cases a settlement may not happen to hold (a signal whose footing is hidden, a first block that is not the
// closest call) are held on invented ground further down, where they always occur.
//
//   1. the looks: 12 standpoints, an evening and a morning crossing, a first look and repeats;
//   2. the explain read, `why` rows and their closest calls included;
//   3. a look under moved dials (the step, the default top, the eye and the clearance);
//   4. signals, on the published world and on an invented ridge;
//   5. the pieces: a mark hidden by fog and by land is still counted behind the ground; the stop's `visible` is the
//      whole walk's; every input is in the key; the kept answer is frozen; a second heightfield never sees the
//      first's lines; the budget of lines holds.
//
// WHAT THE COMPARISON CANNOT SEE. Both sides of it are this engine, with the seam off and on. A change to fieldOfView
// that the seam does not switch moves both sides alike. The pieces in 5 are there for that: they hold the answers
// themselves (the counts, the first block, the closest call), not one walk against the other. And the limit was checked
// once from outside, by an independent reviewer, against origin/main's own engine at 500253176: 386 looks and 12,000
// sight lines asked directly, no difference (PERF/look/BENCH.md § Beyond the test).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DIALS, SIGHT_LINES_KEPT, __sightSeam, buildHeightfield, fieldOfView, lineOfSight } from "./world-engine.mjs";
import { openYourEyes } from "./world-verbs.mjs";
import { assembleWorld } from "./world-build.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WHOLE = { keep: false, firstBlock: false };   // the whole, unkept walk
const BUILT = { keep: true, firstBlock: true };     // the build: lines kept, the stop asked
const EVENING = 364, MORNING = 363;                 // an even crossing is the town's evening, an odd one its morning (world-verbs.mjs § hourOf)

/** Run `fn` with the engine's sight seam set, and put it back. */
function sight(seam, fn) {
  const was = __sightSeam(seam);
  try { return fn(); } finally { __sightSeam(was); }
}
/** A heightfield behind a counter: `asked()` is how many times the ground has been read through it. */
function counted(hf) {
  let n = 0;
  return { heightfield: { ...hf, elevationAt: (x, y) => { n += 1; return hf.elevationAt(x, y); } }, asked: () => n };
}
/** Two long strings must be the same string; a red names where they part, not the whole of both. */
function sameText(got, want, what) {
  if (got === want) return;
  let i = 0;
  while (i < got.length && i < want.length && got[i] === want[i]) i += 1;
  assert.fail(`${what} differs at character ${i}\n  the whole walk: …${want.slice(Math.max(0, i - 80), i + 80)}…\n  the build:      …${got.slice(Math.max(0, i - 80), i + 80)}…`);
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ───────────────────────── the published world ─────────────────────────
const worldState = JSON.parse(readFileSync(join(ROOT, "WORLD", "world-state.json"), "utf8"));
const skeleton = JSON.parse(readFileSync(join(ROOT, "WORLD", "skeleton.json"), "utf8"));
const assembled = assembleWorld({ worldState, skeleton });
// the ground behind a counter, put on before any look, so a look can say how much ground it asked:
// one answered from kept lines asks almost none, and that is how the test knows the kept path ran
const ground = counted(assembled.heightfield);
const world = { ...assembled, heightfield: ground.heightfield };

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

/** One look at the published world under a seam: what was told, in order; the radial; the telling; the whole field of view. */
function look(at, crossing, seam, opts = {}) {
  return sight(seam, () => {
    const before = ground.asked();
    const r = openYourEyes({ x: at.x, y: at.y }, world, { crossing, ...opts });
    return {
      told: r.fov.carried.map((m) => m.id),
      radial: JSON.stringify(r.radial),
      telling: r.tell(),
      fov: JSON.stringify(r.fov),
      asked: ground.asked() - before,
      hiddenSignals: r.fov.carried.filter((m) => m.signal && m.occludeAt).length,
    };
  });
}
/** THE CONDITION: the marks told, their order, and every word of the telling. The radial and the whole field of view ride along. */
function identical(built, whole, what) {
  assert.deepEqual(built.told, whole.told, `${what}: the marks told, and their order`);
  sameText(built.radial, whole.radial, `${what}: the radial`);
  sameText(built.telling, whole.telling, `${what}: the telling`);
  sameText(built.fov, whole.fov, `${what}: the field of view`);
}
const where = (at, crossing) => `(${at.x}, ${at.y}) at crossing ${crossing}`;

test("the published world: 12 standpoints, an evening and a morning crossing, a first look and repeats tell what the whole walk tells", () => {
  assert.equal(STANDPOINTS.length, 12, "premise: the record holds 12 sited marks at 12 different points");
  let wholeAsked = 0, firstAsked = 0, againAsked = 0, wholeAskedLater = 0, keptAsked = 0, crossingsDiffer = 0;
  STANDPOINTS.forEach((at, i) => {
    // which crossing is looked at first alternates, so the first look (nothing kept yet) is an evening at one standpoint and a morning at the next
    const [c1, c2] = i % 2 === 0 ? [EVENING, MORNING] : [MORNING, EVENING];
    const whole1 = look(at, c1, WHOLE);
    const first = look(at, c1, BUILT);                       // nothing is kept from here yet: every line is walked, with the stop
    const again = look(at, c1, BUILT);                       // the same look again: every line is kept
    identical(first, whole1, `a first look from ${where(at, c1)}`);
    identical(again, whole1, `a repeat look from ${where(at, c1)}`);
    // the same place at the other crossing: the fog and the light differ, the land does not, so its lines are the kept ones
    const whole2 = look(at, c2, WHOLE);
    const later = look(at, c2, BUILT);
    const laterAgain = look(at, c2, BUILT);
    identical(later, whole2, `a look from ${where(at, c2)}, its lines kept from crossing ${c1}`);
    identical(laterAgain, whole2, `a repeat look from ${where(at, c2)}`);
    if (whole1.telling !== whole2.telling) crossingsDiffer += 1;
    wholeAsked += whole1.asked; firstAsked += first.asked; againAsked += again.asked;
    wholeAskedLater += whole1.asked + whole2.asked + whole2.asked; keptAsked += again.asked + later.asked + laterAgain.asked;
  });
  // the controls: the comparison above is of two different walks, of lines walked for the first time, and of kept ones
  assert.ok(crossingsDiffer > 0, "premise: the evening and the morning are different tellings");
  assert.ok(firstAsked < wholeAsked, `the stop was asked: the first looks read the ground ${firstAsked} times, the whole walks ${wholeAsked}`);
  assert.ok(againAsked * 20 < firstAsked, `the first looks were first looks: they read the ground ${firstAsked} times, their repeats ${againAsked}`);
  assert.ok(keptAsked * 20 < wholeAskedLater, `the lines were kept: the repeat looks read the ground ${keptAsked} times, the whole walks ${wholeAskedLater}`);
});

test("the published world: the explain read is the whole walk's, `why` rows and their closest calls included", () => {
  let landCuts = 0;
  for (const i of [1, 4, 7, 10]) {
    const at = STANDPOINTS[i], crossing = i % 2 === 0 ? EVENING : MORNING;
    look(at, crossing, BUILT);                               // a plain look first: this standpoint now holds every line as the stop left it
    const whole = look(at, crossing, WHOLE, { explain: true });
    const first = look(at, crossing, BUILT, { explain: true });
    const again = look(at, crossing, BUILT, { explain: true });
    identical(first, whole, `an explain read from ${where(at, crossing)}, after a plain look from there`);
    identical(again, whole, `a repeat explain read from ${where(at, crossing)}`);
    identical(look(at, crossing, BUILT), look(at, crossing, WHOLE), `a plain look from ${where(at, crossing)}, after the explain read`);
    assert.ok(whole.fov.includes('"explain":{'), "the explain read carries its `explain`");
    landCuts += whole.fov.split('"decision":"land"').length - 1;
    assert.ok(again.asked * 20 < whole.asked, `the repeat explain read was answered from kept lines (${again.asked} reads of the ground against ${whole.asked})`);
  }
  assert.ok(landCuts > 0, "premise: the record holds marks the land cuts, so `why` rows with a closest call were compared");
});

test("the published world: a look under moved dials is the whole walk's (the step, the default top, the eye and the clearance)", () => {
  const moved = [
    ["a longer step", { ...DIALS, los_step_m: 60 }],
    ["a lower default top", { ...DIALS, default_mark_top_m: 0.5 }],     // the standpoint's key is unchanged: only the targets' tops move
    ["a higher eye and a wider clearance", { ...DIALS, eye_height_m: 12, los_clearance_m: 2 }],
  ];
  const answersMoved = new Map(moved.map(([name]) => [name, 0]));
  for (const i of [0, 5, 9]) {
    const at = STANDPOINTS[i], crossing = i % 2 === 0 ? EVENING : MORNING;
    const plain = look(at, crossing, BUILT);                 // the default dials first, kept
    for (const [name, dials] of moved) {
      const whole = look(at, crossing, WHOLE, { dials });
      const first = look(at, crossing, BUILT, { dials });
      const again = look(at, crossing, BUILT, { dials });
      identical(first, whole, `${name}: a first look from ${where(at, crossing)}, after a look under the default dials`);
      identical(again, whole, `${name}: a repeat look from ${where(at, crossing)}`);
      if (whole.fov !== plain.fov) answersMoved.set(name, answersMoved.get(name) + 1);
    }
    identical(look(at, crossing, BUILT), look(at, crossing, WHOLE), `the default dials again from ${where(at, crossing)}`);
  }
  for (const [name, n] of answersMoved) assert.ok(n > 0, `premise: ${name} changes the answer at one standpoint at least, so a line kept under the default dials would have shown`);
});

test("the published world: with every mark in view carried, a signal's row is the whole walk's", (t) => {
  let hidden = 0;
  for (const i of [2, 6, 11]) {
    const at = STANDPOINTS[i], crossing = i % 2 === 0 ? EVENING : MORNING;
    const whole = look(at, crossing, WHOLE, { budget: 1e9 });   // no budget: every signal in view has a row
    identical(look(at, crossing, BUILT, { budget: 1e9 }), whole, `every mark in view from ${where(at, crossing)}`);
    identical(look(at, crossing, BUILT, { budget: 1e9 }), whole, `every mark in view from ${where(at, crossing)}, again`);
    hidden += whole.hiddenSignals;
  }
  // not asserted: a settlement need not hold a signal behind a rise. The invented ridge below always does.
  t.diagnostic(`signal rows carried with a hidden footing in these looks: ${hidden}`);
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
  const heightfield = ridgeHF();
  const marks = [
    { id: "sig/lamp", kind: "sited", household: "sig", at: { x: 1000, y: 0 }, extent: { w: 4, h: 4 }, weight: 5, signal: true },
    { id: "low/shed", kind: "sited", household: "low", at: { x: 1000, y: 40 }, extent: { w: 4, h: 4 }, weight: 5 },
  ];
  const w = worldOf(marks, heightfield), eye = { x: 0, y: 0 };
  const line = (to, firstBlock) => sight(WHOLE, () => lineOfSight({ from: eye, to, heightfield, targetTopM: DIALS.default_mark_top_m, firstBlock }));
  const closest = line(marks[0].at, false), firstBlock = line(marks[0].at, true);
  assert.equal(closest.visible, false, "premise: the ridge hides the signal's footing");
  assert.notDeepEqual(firstBlock.occludeAt, closest.occludeAt, "premise: the first block is not the closest call, so asking the stop for a signal would show");
  for (const [name, seam] of [["the whole walk", WHOLE], ["the build, a first look", BUILT], ["the build, a repeat look", BUILT]]) {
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
  const heightfield = buildHeightfield({ controlPoints: [{ x: 0, y: 0, h: 5 }, { x: 0, y: 3000, h: 200 }, { x: 0, y: 6000, h: 5 },
    { x: 3000, y: 0, h: 5 }, { x: 6000, y: 0, h: 5 }, { x: -6000, y: 0, h: 5 }, { x: 0, y: -6000, h: 5 }] });
  const w = worldOf([
    { id: "far/behind", kind: "sited", household: "far", at: { x: 0, y: 6000 }, extent: { w: 4, h: 4 }, weight: 5, top_m: 0 },      // a 200 m ridge stands between
    { id: "far/open", kind: "sited", household: "open", at: { x: 6000, y: 0 }, extent: { w: 4, h: 4 }, weight: 5, top_m: 3000 },     // a top no ground reaches
  ], heightfield);
  let thick = 1, clear = 1, most = 0, least = 1;   // the thickest and the thinnest fog of the first 200 crossings
  for (let c = 1; c < 200; c += 1) { const t = sight(WHOLE, () => fieldOfView({ x: 0, y: 0 }, w, { crossing: c })).fog.thickness; if (t > most) { most = t; thick = c; } if (t < least) { least = t; clear = c; } }
  for (const [name, seam] of [["the whole walk", WHOLE], ["the build, a first look", BUILT], ["the build, a repeat look", BUILT]]) {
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
  sight(WHOLE, () => {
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
  });
  assert.ok(seen > 50 && blocked > 50, `premise: the hills hide some lines and not others (${seen} seen, ${blocked} blocked)`);
  assert.ok(stoppedShort > 0 && stopAsked < wholeAsked, `premise: the stop stopped short (${stoppedShort} lines; ${stopAsked} reads of the ground against ${wholeAsked})`);
});

test("every input the walk reads is in the key: after one line is kept, moving any one input gives that line's own answer", () => {
  const { heightfield, asked } = counted(ridgeHF());
  const base = { from: { x: 0, y: 0 }, to: { x: 1000, y: 0 }, heightfield, eyeH: 1.7, targetTopM: 4, step: 25, clearanceM: 0.5, firstBlock: false };
  const moved = {
    "from x": { from: { x: 7, y: 0 } }, "from y": { from: { x: 0, y: 7 } },
    "to x": { to: { x: 950, y: 0 } }, "to y": { to: { x: 1000, y: 50 } },
    "the eye height": { eyeH: 30 }, "the target's top": { targetTopM: 60 },
    "the step": { step: 40 }, "the clearance": { clearanceM: -500 },
    "the stop": { firstBlock: true },
  };
  const unkept = (args) => sight(WHOLE, () => lineOfSight(args));
  sight(BUILT, () => {
    const kept = lineOfSight(base);
    assert.deepEqual(kept, unkept(base));
    for (const [name, change] of Object.entries(moved)) {
      const args = { ...base, ...change };
      const own = unkept(args);                              // this line's own answer, walked with nothing kept
      assert.notDeepEqual(own, unkept(base), `premise: moving ${name} changes the answer`);
      assert.deepEqual(lineOfSight(args), own, `moving ${name}: the line's own answer, not the kept one`);
      const n = asked();
      assert.deepEqual(lineOfSight(args), own, `moving ${name}: and the same again`);
      assert.equal(lineOfSight(base), kept, `moving ${name}: the first line is still the kept object`);
      assert.equal(asked(), n, `moving ${name}: and neither read the ground, both being kept`);
    }
  });
});

test("what is not a number, or a step that is not above zero, is walked and never kept", () => {
  const { heightfield, asked } = counted(ridgeHF());
  const base = { from: { x: 0, y: 0 }, to: { x: 1000, y: 0 }, heightfield, eyeH: 1.7, targetTopM: 4, step: 25, clearanceM: 0.5 };
  sight(BUILT, () => {
    for (const [name, args] of [
      ["a string for a coordinate", { ...base, to: { x: "1000", y: 0 } }],
      ["a string for the target's top", { ...base, targetTopM: "4" }],
      ["a step below zero", { ...base, step: -25 }],
    ]) {
      const first = lineOfSight(args);
      const n = asked();
      const again = lineOfSight(args);
      assert.ok(asked() - n > 0, `${name}: the line is walked again`);
      assert.notEqual(again, first, `${name}: and is not the same object`);
      assert.deepEqual(again, sight(WHOLE, () => lineOfSight(args)), `${name}: the answer is the unkept walk's`);
    }
    // 0 and −0 share a key, and share an answer
    const zero = lineOfSight({ ...base, from: { x: 0, y: 0 }, to: { x: 0, y: 900 } });
    assert.equal(lineOfSight({ ...base, from: { x: -0, y: -0 }, to: { x: -0, y: 900 } }), zero, "−0 is kept with 0");
    assert.deepEqual(sight(WHOLE, () => lineOfSight({ ...base, from: { x: -0, y: -0 }, to: { x: -0, y: 900 } })), zero, "and the unkept walk from −0 is the same answer");
  });
});

test("the answer is frozen, kept or not, and so is what fieldOfView puts on a row", () => {
  const heightfield = ridgeHF();
  const args = { from: { x: 0, y: 0 }, to: { x: 1000, y: 0 }, heightfield, targetTopM: 4 };
  for (const [name, seam] of [["kept", BUILT], ["not kept", WHOLE]]) {
    sight(seam, () => {
      for (const [which, line] of [["a blocked line", lineOfSight(args)], ["a blocked line, stopped", lineOfSight({ ...args, firstBlock: true })],
        ["a seen line", lineOfSight({ ...args, targetTopM: 500 })], ["a line shorter than a step", lineOfSight({ ...args, to: { x: 10, y: 0 } })]]) {
        assert.ok(Object.isFrozen(line), `${name}: ${which} is frozen`);
        assert.throws(() => { line.visible = !line.visible; }, TypeError, `${name}: ${which} refuses a write`);
        assert.throws(() => { line.extra = 1; }, TypeError, `${name}: ${which} refuses a new field`);
        if (line.occludeAt) {
          assert.ok(Object.isFrozen(line.occludeAt), `${name}: ${which}: its occludeAt is frozen`);
          assert.throws(() => { line.occludeAt.x += 1; }, TypeError, `${name}: ${which}: its occludeAt refuses a write`);
        }
      }
      assert.ok(lineOfSight(args).occludeAt, "premise: the blocked line has an occludeAt to freeze");
    });
  }
  // kept means handed out again by reference, which is why it must be frozen
  sight(BUILT, () => assert.equal(lineOfSight(args), lineOfSight(args), "kept: the same object twice"));
  sight(WHOLE, () => assert.notEqual(lineOfSight(args), lineOfSight(args), "not kept: a new object each time"));
  // the rows that leave the engine: a signal's, and the explain read's
  const w = worldOf([
    { id: "sig/lamp", kind: "sited", household: "sig", at: { x: 1000, y: 0 }, extent: { w: 4, h: 4 }, weight: 5, signal: true },
    { id: "low/shed", kind: "sited", household: "low", at: { x: 1000, y: 40 }, extent: { w: 4, h: 4 }, weight: 5 },
  ], heightfield);
  sight(BUILT, () => {
    const fov = fieldOfView({ x: 0, y: 0 }, w, { crossing: 0, explain: true });
    const row = fov.carried.find((m) => m.id === "sig/lamp");
    assert.ok(row?.occludeAt && Object.isFrozen(row.occludeAt), "the signal's row carries a frozen occludeAt");
    assert.ok(fov.explain["low/shed"].occludeAt && Object.isFrozen(fov.explain["low/shed"].occludeAt), "the explain read's land cut carries a frozen occludeAt");
    assert.throws(() => { row.occludeAt.ground = 0; }, TypeError);
    assert.deepEqual(fieldOfView({ x: 0, y: 0 }, w, { crossing: 0, explain: true }), fov, "and the next read is untouched");
  });
});

test("a second heightfield never sees the first's lines, and a heightfield whose elevationAt is replaced starts again", () => {
  const args = { from: { x: 0, y: 0 }, to: { x: 1000, y: 0 }, targetTopM: 4 };
  const flat = () => buildHeightfield({ controlPoints: [{ x: 0, y: 0, h: 5 }, { x: 500, y: 0, h: 5 }, { x: 1000, y: 0, h: 5 }, { x: 2000, y: 0, h: 5 }] });
  sight(BUILT, () => {
    const ridge = counted(ridgeHF()), plain = counted(flat()), twin = counted(ridgeHF());
    const blocked = lineOfSight({ ...args, heightfield: ridge.heightfield });
    assert.equal(blocked.visible, false, "premise: the ridge blocks the line");
    // different ground, the same two points: its own answer
    assert.equal(lineOfSight({ ...args, heightfield: plain.heightfield }).visible, true, "the flat ground's own answer");
    assert.ok(plain.asked() > 0, "and it was walked");
    // the same ground built again is still another heightfield: walked, and its answer its own object
    const again = lineOfSight({ ...args, heightfield: twin.heightfield });
    assert.ok(twin.asked() > 0, "a twin heightfield walks its own line");
    assert.notEqual(again, blocked, "and keeps its own answer");
    assert.deepEqual(again, blocked);
    // the first is untouched by the others
    const n = ridge.asked();
    assert.equal(lineOfSight({ ...args, heightfield: ridge.heightfield }), blocked, "the first still holds its line");
    assert.equal(ridge.asked(), n, "without reading the ground");
    // one object, its elevationAt replaced in place: nothing kept carries over
    const swapped = { ...ridgeHF() };
    assert.equal(lineOfSight({ ...args, heightfield: swapped }).visible, false);
    swapped.elevationAt = plain.heightfield.elevationAt;
    assert.equal(lineOfSight({ ...args, heightfield: swapped }).visible, true, "the replaced ground's answer, not the kept one");
  });
});

test(`the budget holds: ${SIGHT_LINES_KEPT} lines a heightfield, the standpoint longest unlooked-from out first, and only it`, () => {
  assert.ok(Number.isInteger(SIGHT_LINES_KEPT) && SIGHT_LINES_KEPT >= 3, "premise: a whole budget, wide enough to split in three");
  const tiny = () => counted(buildHeightfield({ controlPoints: [{ x: 0, y: 0, h: 5 }, { x: 10, y: 0, h: 5 }, { x: 0, y: 10, h: 5 }] }));
  const third = Math.floor(SIGHT_LINES_KEPT / 3);
  // one short line (under a step, so the walk is two reads of the ground) from standpoint `s` to its `i`-th target
  const ask = (hf, s, i) => lineOfSight({ from: { x: s, y: 0 }, to: { x: s + (i + 1) * 1e-4, y: 0 }, heightfield: hf.heightfield });
  /** How many of standpoint `s`'s first `n` lines are walked when asked now (0: every one is kept). */
  const walked = (hf, s, n) => { let w = 0; for (let i = 0; i < n; i += 1) { const before = hf.asked(); ask(hf, s, i); if (hf.asked() !== before) w += 1; } return w; };
  sight(BUILT, () => {
    // three standpoints fill the budget exactly; one line more drops the oldest of them, whole, and nothing else
    const hf = tiny();
    for (let i = 0; i < third; i += 1) ask(hf, 1, i);
    for (let i = 0; i < third; i += 1) ask(hf, 2, i);
    for (let i = 0; i < SIGHT_LINES_KEPT - 2 * third; i += 1) ask(hf, 3, i);
    assert.equal(walked(hf, 2, third) + walked(hf, 3, SIGHT_LINES_KEPT - 2 * third), 0, "at the budget, the second and third standpoints hold every line");
    assert.equal(walked(hf, 1, third), 0, "and so does the first");
    // looked from in the order 2, 3, 1 just now: the second is the longest unlooked-from
    ask(hf, 4, 0);                                            // one line over
    assert.equal(walked(hf, 3, SIGHT_LINES_KEPT - 2 * third), 0, "one line over: the third standpoint still holds every line");
    assert.equal(walked(hf, 1, third), 0, "the first, looked from again since, still holds every line");
    assert.equal(walked(hf, 4, 1), 0, "the new line is kept");
    assert.equal(walked(hf, 2, third), third, "and the second, the longest unlooked-from, lost every line");
  });
  sight(BUILT, () => {
    // one standpoint that alone fills the budget keeps what it has, walks the rest every time, and still answers as the unkept walk does
    const hf = counted(ridgeHF());
    for (let i = 0; i < SIGHT_LINES_KEPT; i += 1) ask(hf, 0, i);
    assert.equal(walked(hf, 0, SIGHT_LINES_KEPT), 0, "the budget's worth is kept");
    // five lines past the budget, from the same standpoint and across the ridge: real walks with a block to report
    const past = Array.from({ length: 5 }, (_, k) => ({ from: { x: 0, y: 0 }, to: { x: 1000, y: k * 10 }, heightfield: hf.heightfield, targetTopM: 4 }));
    for (let pass = 0; pass < 2; pass += 1) {
      for (const [k, args] of past.entries()) {
        const before = hf.asked();
        const line = lineOfSight(args);
        assert.ok(hf.asked() > before, `pass ${pass}, line ${k} past the budget: walked, not kept`);
        assert.deepEqual(line, sight(WHOLE, () => lineOfSight(args)), `pass ${pass}, line ${k} past the budget: the unkept walk's answer`);
        assert.equal(line.visible, false, "premise: the ridge blocks it, so the answer compared has a closest call in it");
      }
    }
    assert.equal(walked(hf, 0, SIGHT_LINES_KEPT), 0, "and the kept ones stay kept");
    assert.deepEqual(ask(hf, 0, 7), sight(WHOLE, () => ask(hf, 0, 7)), "a kept one is still the unkept walk's answer");
  });
});
