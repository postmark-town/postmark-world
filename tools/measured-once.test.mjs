// measured-once.test.mjs — THE FOLD MEASURES EACH MARK ONCE, AND ANSWERS AS THE PLAIN WALK DOES (POS-2196).
//
//   node --test tools/measured-once.test.mjs
//
// A fold asks of every mark which of the others holds it. Asked one by one, each question measured every mark again; with three
// thousand marks that was most of a fold. Now each mark is measured once and the ground is walked smallest first. The answer must be
// the plain walk's, so each World here is made up, bent into the shapes where the two could part (equal areas, rings, no size, no
// number, as wide as the world), and held against the walk that measures everything every time: `placementParent` without a
// prepared ground, and the pair-by-pair walk written out below. The Worlds come from a fixed seed, so a red is the same red again.

import { test } from "node:test";
import assert from "node:assert/strict";
import { containmentMap, containmentParentOf, fold, rect, marksContain } from "./marks-fold.mjs";

let seed = 2196;
const R = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const int = (a, b) => a + Math.floor(R() * (b - a + 1));
const pick = (l) => l[int(0, l.length - 1)];
const ring = (x, y, r, n, dent) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 2 * Math.PI, q = r * (i % 2 ? dent : 1);
  return { x: +(x + q * Math.cos(a)).toFixed(1), y: +(y + q * Math.sin(a)).toFixed(1) };
});

const SHAPES = {
  "the same place and size as another": (m, o) => { m.at = { ...o.at }; m.extent = { ...o.extent }; },
  "the same area, turned": (m, o) => { m.at = { ...o.at }; m.extent = { w: o.extent.h, h: o.extent.w }; },
  "a star of a ring": (m) => { m.points = ring(m.at.x, m.at.y, int(3, 60), int(5, 11), 0.3); },
  "a ring beside its own place": (m) => { m.points = ring(m.at.x + int(-80, 80), m.at.y + 30, int(3, 40), 5, 1); },
  "nothing wide": (m) => { m.extent = { w: 0, h: int(0, 9) }; },
  "a size below nothing": (m) => { m.extent = { w: -int(1, 40), h: pick([-1, 1]) * int(1, 40) }; },
  "no number": (m) => { m.extent = { w: NaN, h: 4 }; },
  "as wide as the world": (m) => { m.extent = { w: pick([49999, 50000, 50001]), h: 300 }; },
  "just inside, or just not": (m, o) => { m.extent = { w: o.extent.w * 0.9, h: o.extent.h * 0.9 }; m.at = { x: o.at.x + o.extent.w * pick([0.05, 0.0589, 0.0591, 0.06]), y: o.at.y }; },
};
const madeUp = (n, kinds) => {
  const marks = Array.from({ length: n }, (_, i) => {
    const s = pick([1, 2, 4, 8, 15, 40, 120]);
    return { id: `ann/m-${i}`, slug: `m-${i}`, kind: pick(kinds), by: "ann", household: "ann", body: "made up", date: "2026-09-01",
      at: { x: int(-120, 120), y: int(-120, 120) }, extent: { w: s * int(1, 3), h: s * int(1, 3) } };
  });
  for (let i = 0; i < n / 3; i++) pick(Object.values(SHAPES))(pick(marks), pick(marks));
  return marks;
};
const areaOf = (m) => { const r = rect(m); return r.w * r.h; };

test("containment: every mark's parent is the one the plain walk finds, in sixty made-up Worlds", () => {
  let held = 0;
  for (let w = 0; w < 60; w++) {
    const marks = madeUp(int(20, 90), ["sited", "sited", "sited", "parcel", "spark"]);
    const got = new Map(containmentMap(marks).marks.map((m) => [m.id, m.parent ?? null]));
    for (const m of marks) {
      const plain = containmentParentOf(m, marks) ?? null;
      assert.equal(got.get(m.id), plain, `World ${w}, ${m.id}: ${JSON.stringify(m)}`);
      if (plain) held += 1;
    }
  }
  assert.ok(held > 500, `the Worlds are crowded enough to ask something: ${held} marks are held`);
});

test("the fold's own tree: who stands in whom is the pair-by-pair walk's answer, before and after marks are returned", () => {
  // the tree is read off `weight_parts.fanned`, a mark's direct children that carry something: every mark that stays carries one stamp
  const plainChildren = (marks) => {
    const children = new Map();
    for (const b of marks) {
      let best = null;
      for (const a of marks) if (a !== b && areaOf(a) > areaOf(b) && marksContain(a, b) && (!best || areaOf(a) < areaOf(best))) best = a;
      if (best) children.set(best.id, [...(children.get(best.id) ?? []), b.id]);
    }
    return Object.fromEntries([...children].map(([id, list]) => [id, list.sort()]).sort((x, y) => (x[0] < y[0] ? -1 : 1)));
  };
  const foldedChildren = (state) => Object.fromEntries(state.marks.filter((m) => m.weight_parts?.fanned.length)
    .map((m) => [m.id, m.weight_parts.fanned.map((f) => f.id).sort()]).sort((x, y) => (x[0] < y[0] ? -1 : 1)));
  let nested = 0, moved = 0;
  for (let w = 0; w < 25; w++) {
    const marks = madeUp(int(20, 70), ["sited"]);
    const away = new Set(marks.filter(() => R() < 0.15).map((m) => m.id));
    const stakes = (out) => marks.filter((m) => !out.has(m.id)).map((m) => ({ holder: "ann", mark: m.id, n: 1, weight: 1, tick: 0 }));
    const all = fold({ marks: structuredClone(marks), terrain: null, stakes: stakes(new Set()) });
    const before = plainChildren(marks);
    assert.deepEqual(foldedChildren(all), before, `World ${w}`);
    nested += Object.values(before).flat().length;

    const less = fold({ marks: structuredClone(marks), terrain: null, stakes: stakes(away), townWords: new Map([...away].map((id) => [id, "opposed"])) });
    assert.deepEqual(new Set(less.returned.map((r) => r.mark)), away, `World ${w}: the opposed marks are returned`);
    const stay = marks.filter((m) => !away.has(m.id));
    const after = plainChildren(stay);
    assert.deepEqual(foldedChildren(less), after, `World ${w}, without ${[...away].join(", ")}`);
    moved += Object.entries(after).flatMap(([id, l]) => l.filter((c) => !(before[id] ?? []).includes(c))).length;
  }
  assert.ok(nested > 300 && moved > 20, `the Worlds ask something: ${nested} marks stand in another, ${moved} found a new one when theirs left`);
});
