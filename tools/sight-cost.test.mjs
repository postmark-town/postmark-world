#!/usr/bin/env node
// sight-cost.test.mjs — A RAY TRACED OVER THE SAME GROUND IS NOT TRACED AGAIN, AND NOTHING ANYONE IS TOLD CHANGES (POS-1767).
//
//   node --test tools/sight-cost.test.mjs
//
// world-engine.mjs § SIGHT REUSE keeps the rays traced over a field buildHeightfield made, keyed by their exact arguments. These
// hold it to the ray as it has always been traced: REFERENCE below is lineOfSight's body as it stood before the reuse (train/2026-w54
// d18d55a9), copied here so the comparison does not lean on the code under test. No wall clock is read: the saved work is counted
// (sightReuseOf), never timed.

import { test } from "node:test";
import assert from "node:assert/strict";
import { buildHeightfield, lineOfSight, sightReuseOf, fieldOfView, SIGHT_RAY_CAPACITY, DIALS } from "./world-engine.mjs";
import { openYourEyes } from "./world-verbs.mjs";

// lineOfSight as it stood before POS-1767, verbatim in its arithmetic
function REFERENCE({ from, to, heightfield, eyeH = DIALS.eye_height_m, targetTopM = 0, step = DIALS.los_step_m, clearanceM = DIALS.los_clearance_m }) {
  const gx0 = heightfield.elevationAt(from.x, from.y);
  const gx1 = heightfield.elevationAt(to.x, to.y);
  const eye = gx0 + eyeH;
  const tgt = gx1 + targetTopM;
  const dx = to.x - from.x, dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < step) return { visible: true, clearance: Infinity, dist };
  let minClear = Infinity, occludeAt = null;
  const n = Math.ceil(dist / step);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const sx = from.x + dx * t, sy = from.y + dy * t;
    const sightLine = eye + (tgt - eye) * t;
    const ground = heightfield.elevationAt(sx, sy);
    const clear = sightLine - ground;
    if (clear < minClear) { minClear = clear; occludeAt = { x: Math.round(sx), y: Math.round(sy), ground: +ground.toFixed(1) }; }
  }
  const visible = minClear >= clearanceM;
  return { visible, clearance: +minClear.toFixed(1), occludeAt: visible ? null : occludeAt, dist };
}

// rolling ground with a ridge at x = 0 (h 80) between two plains (h 5): a ray across it from the ground is occluded
function rolling(seed = 1) {
  const pts = [];
  for (let x = -3000; x <= 3000; x += 200) for (let y = -3000; y <= 3000; y += 200)
    pts.push({ x, y, h: Math.abs(x) < 150 ? 80 : 5 + ((x * 7 + y * 13 + seed * 31) % 11) });
  return buildHeightfield({ controlPoints: pts });
}
const exact = (a, b, why) => {
  assert.deepEqual(a, b, why);
  assert.deepEqual(Object.keys(a), Object.keys(b), `${why}: the same keys, in the same order`);
  for (const k of ["dist", "clearance"]) if (k in a) assert.ok(Object.is(a[k], b[k]), `${why}: ${k} bit for bit`);
};
const ACROSS = { from: { x: -1000, y: 0 }, to: { x: 1000, y: 40 } };

test("a field buildHeightfield made is reused, frozen with its points; a field built elsewhere is not, and reads exactly as before", () => {
  const hf = rolling();
  assert.ok(sightReuseOf(hf), "the engine's own field");
  assert.ok(Object.isFrozen(hf) && Object.isFrozen(hf.controlPoints) && hf.controlPoints.every(Object.isFrozen), "nothing can move under its rays");
  assert.throws(() => { "use strict"; hf.elevationAt = () => 0; }, TypeError);
  const plain = { elevationAt: hf.elevationAt, controlPoints: hf.controlPoints };
  const wrapped = { ...hf, elevationAt: (x, y) => hf.elevationAt(x, y) };   // shapeGround's shape: a field laid over the engine's
  for (const f of [plain, wrapped]) {
    assert.equal(sightReuseOf(f), null, "not the engine's: no reuse");
    exact(lineOfSight({ ...ACROSS, heightfield: f }), REFERENCE({ ...ACROSS, heightfield: hf }), "traced as before");
  }
});

test("EXACT: a ray traced, then asked again, answers the reference bit for bit, across clear, occluded and near rays", () => {
  const hf = rolling();
  const rays = [];
  for (let i = 0; i < 60; i += 1) {
    const a = (i * 0.37) % (2 * Math.PI), d = 10 + i * 47.3;
    rays.push({ from: { x: -900 + i * 3.1, y: 120 - i * 1.7 }, to: { x: -900 + i * 3.1 + Math.cos(a) * d, y: 120 - i * 1.7 + Math.sin(a) * d }, targetTopM: i % 7 });
  }
  rays.push(ACROSS, { from: { x: 5, y: 5 }, to: { x: 6, y: 6 } });   // occluded; and nearer than a step
  const s0 = sightReuseOf(hf);
  for (const r of rays) exact(lineOfSight({ ...r, heightfield: hf }), REFERENCE({ ...r, heightfield: hf }), "first ask (traced)");
  const s1 = sightReuseOf(hf);
  for (const r of rays) exact(lineOfSight({ ...r, heightfield: hf }), REFERENCE({ ...r, heightfield: hf }), "second ask (reused)");
  const s2 = sightReuseOf(hf);
  assert.equal(s1.misses - s0.misses, rays.length, "each traced once");
  assert.equal(s2.hits - s1.hits, rays.length, "and reused the second time");
  assert.equal(s2.samples, s1.samples, "THE WITNESS: the second asks took no ground sample");
  const blocked = lineOfSight({ ...ACROSS, heightfield: hf });
  assert.equal(blocked.visible, false, "the ridge occludes");
  assert.ok(blocked.occludeAt && Math.abs(blocked.occludeAt.x) < 150, "at the ridge");
});

test("KEYS: another standpoint, target, eye height, target height, step or clearance is its own ray, never another's answer", () => {
  const hf = rolling();
  const base = { ...ACROSS, eyeH: 1.7, targetTopM: 0, step: 25, clearanceM: 0.5 };
  lineOfSight({ ...base, heightfield: hf });
  const variants = {
    standpoint: { from: { x: -1000, y: 0.5 } }, target: { to: { x: 1000, y: 40.25 } },
    eye: { eyeH: 300 }, top: { targetTopM: 400 }, step: { step: 10 }, clearance: { clearanceM: -500 },
    "-0": { from: { x: -1000, y: -0 } },
  };
  for (const [what, v] of Object.entries(variants)) {
    const args = { ...base, ...v };
    const before = sightReuseOf(hf).misses;
    exact(lineOfSight({ ...args, heightfield: hf }), REFERENCE({ ...args, heightfield: hf }), what);
    assert.equal(sightReuseOf(hf).misses, before + 1, `${what}: traced, not served from another ray`);
  }
  // and the physics the keys keep apart really differ: the tall eye and the tall target clear the ridge, the base ray does not
  assert.equal(lineOfSight({ ...base, heightfield: hf }).visible, false);
  assert.equal(lineOfSight({ ...base, eyeH: 300, heightfield: hf }).visible, true);
  assert.equal(lineOfSight({ ...base, targetTopM: 400, heightfield: hf }).visible, true);
  assert.equal(lineOfSight({ ...base, clearanceM: -500, heightfield: hf }).visible, true);
});

test("A NEW TERRAIN GENERATION: the same ray over another field is that field's own answer", () => {
  const a = rolling(1);
  const ridgeless = buildHeightfield({ controlPoints: a.controlPoints.map((c) => ({ ...c, h: 5 })) });
  const ray = { ...ACROSS, targetTopM: 4 };   // a 4 m target: clear over flat ground, hidden behind an 80 m ridge
  assert.equal(lineOfSight({ ...ray, heightfield: a }).visible, false, "occluded over the ridge");
  exact(lineOfSight({ ...ray, heightfield: ridgeless }), REFERENCE({ ...ray, heightfield: ridgeless }), "the flat field's own ray");
  assert.equal(lineOfSight({ ...ray, heightfield: ridgeless }).visible, true, "clear with the ridge gone, though the first field holds the occluded ray");
  assert.equal(sightReuseOf(ridgeless).misses, 1);
});

test("MUTATION: what a caller is handed is its own; editing it changes nothing the next caller is told", () => {
  const hf = rolling();
  const first = lineOfSight({ ...ACROSS, heightfield: hf });
  const want = REFERENCE({ ...ACROSS, heightfield: hf });
  first.visible = true; first.occludeAt.x = 999999; first.clearance = 0;
  const second = lineOfSight({ ...ACROSS, heightfield: hf });
  exact(second, want, "the held ray is untouched");
  second.occludeAt.ground = -1;
  exact(lineOfSight({ ...ACROSS, heightfield: hf }), want, "and a reused one is a fresh copy");
});

test("NOT A NUMBER: a ray with an argument that is not a number is traced as before, never keyed", () => {
  const hf = rolling();
  const odd = { from: { x: "-1000", y: 0 }, to: { x: 1000, y: 40 } };
  const before = sightReuseOf(hf);
  exact(lineOfSight({ ...odd, heightfield: hf }), REFERENCE({ ...odd, heightfield: hf }), "as before");
  const after = sightReuseOf(hf);
  assert.equal(after.misses + after.hits, before.misses + before.hits, "not keyed");
});

test(`BOUNDED: at most ${SIGHT_RAY_CAPACITY} rays a field, the least recently asked dropped first`, () => {
  const hf = rolling();
  const near = (i) => ({ from: { x: i, y: 0 }, to: { x: i + 1, y: 0 }, heightfield: hf });   // nearer than a step: two samples each
  for (let i = 0; i < SIGHT_RAY_CAPACITY; i += 1) lineOfSight(near(i));
  assert.equal(sightReuseOf(hf).size, SIGHT_RAY_CAPACITY);
  lineOfSight(near(0));                                  // the oldest, asked again: now the most recent
  lineOfSight(near(SIGHT_RAY_CAPACITY));                 // one past the bound
  const s = sightReuseOf(hf);
  assert.equal(s.size, SIGHT_RAY_CAPACITY, "never past the bound");
  assert.equal(s.evicted, 1, "one dropped");
  const h0 = s.hits;
  lineOfSight(near(0));
  assert.equal(sightReuseOf(hf).hits, h0 + 1, "the refreshed one kept its place");
  const m0 = sightReuseOf(hf).misses;
  lineOfSight(near(1));
  assert.equal(sightReuseOf(hf).misses, m0 + 1, "the least recently asked was the one dropped");
  exact(lineOfSight(near(1)), REFERENCE(near(1)), "and traced again exactly");
});

test("THE WHOLE TELLING: crowded acts on the engine's field answer exactly what they answer on a field it does not reuse", () => {
  const hf = rolling(3);
  const plain = { elevationAt: hf.elevationAt, controlPoints: hf.controlPoints };
  const marks = [{ id: "the-town/frame", by: "the-town", kind: "sited", at: { x: 0, y: 0 }, extent: { w: 50000, h: 50000 }, body: "frame", weight: 0 }];
  for (let i = 0; i < 160; i += 1)
    marks.push({ id: `r${i % 9}/m${i}`, by: `r${i % 9}`, household: `h${i % 5}`, kind: "sited", at: { x: -2500 + ((i * 331) % 5000), y: -2500 + ((i * 577) % 5000) },
      extent: { w: 3 + (i % 20), h: 3 + (i % 17) }, body: `m${i}`, weight: i % 4, ...(i % 31 === 0 ? { signal: true } : {}) });
  const light = { dawn_pole_m: { x: 5000, y: -5000 }, dark_pole_m: { x: -5000, y: 5000 } };
  const worldOn = (heightfield) => ({ marks, terrain: { far_features: [], features: [], elevation: {} }, heightfield, light, fogCeilingM: 22 });
  const crowd = [{ x: -600, y: 300 }, { x: -600, y: 300 }, { x: -592.5, y: 307.25 }, { x: 800, y: -400 }];
  const s0 = sightReuseOf(hf);
  for (let act = 0; act < 3; act += 1) for (const at of crowd) {
    for (const crossing of [7, 300]) {
      const a = openYourEyes({ ...at, name: "guest" }, worldOn(hf), { crossing });
      const b = openYourEyes({ ...at, name: "guest" }, worldOn(plain), { crossing });
      assert.deepEqual(a.fov, b.fov, `fov at ${at.x},${at.y}, crossing ${crossing}, act ${act}`);
      assert.equal(a.tell(), b.tell(), "the told text");
      assert.deepEqual(fieldOfView(at, worldOn(hf), { crossing, budget: 5 }), fieldOfView(at, worldOn(plain), { crossing, budget: 5 }), "a tighter budget too");
    }
  }
  const s = sightReuseOf(hf);
  assert.ok(s.hits - s0.hits > s.misses - s0.misses, `most rays were reused, none of the answers moved (${s.hits - s0.hits} reused, ${s.misses - s0.misses} traced)`);
});
