#!/usr/bin/env node
// aelyria-stream.test.mjs — WLD-264: Aelyria's own stream, by the household's word, and nothing else moved for it.
//   node --test tools/aelyria-stream.test.mjs
//
// aion-solare, agreed with Lari, 2026-11-28 (to Wright's letter of 2026-08-14): "The river is Aelyria's own. It isn't
// the town's water bending east. It's a small stream that rises inland, runs behind the Returning House past the
// garden's edge, and belongs to the falls. Leave the town's river where you've drawn it." Wright's go on WLD-264,
// 2026-12-09: the stream half goes ahead as the household's own authored water; the shore half is held.
//
// WHAT IT IS ON THE RECORD. One skeleton feature, `aelyria-stream` (kind `channel`, a capsule chain like every inland
// water — tools/water.mjs answers it with no new code), and the one declaration the water model requires of every
// inland water body (water-shapes.test.mjs's fixture guard): `the-town/aelyria-stream`, the terrain mark carrying
// `feature: aelyria-stream` and the ring tools/water-shapes-gen.mjs generated from that centreline. The map draws
// the mark's ring (townWaterShapes); the walk gate asks waterAt; this file holds the two to the household's words.
//
// WHY 75 m. The walk gate samples a leg every WATER_SAMPLE_STEP_M (25 m) and water.test.mjs holds every inland body
// to at least three samples across, so 75 m is the narrowest water the existing model can see. It is still the
// narrowest water in the world (the Blackwater inlet narrows to 110 m, the town's river to 200 m).
//
// It reads the marks through the fold's own loader rather than WORLD/world-state.json, so it judges this tree's
// records whether or not a crossing (or the suite's pretest) has folded them yet.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { waterAt, waterFeatures, inSea, WATER_SAMPLE_STEP_M } from "./water.mjs";
import { polygonOf, pointInPolygon } from "./geometry.mjs";
import { loadMarks, containmentMap } from "./marks-fold.mjs";
import { townWaterShapes } from "../spectator/viewer.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SK = JSON.parse(readFileSync(join(ROOT, "WORLD/skeleton.json"), "utf8"));
const MARKS = loadMarks(join(ROOT, "WORLD/marks"));
const mark = (id) => MARKS.find((m) => m.id === id);
const STREAM = SK.features.find((f) => f.id === "aelyria-stream");
const LINE = STREAM?.centerline_m ?? [];
const box = (m) => ({ x0: m.at.x - m.extent.w / 2, x1: m.at.x + m.extent.w / 2, y0: m.at.y - m.extent.h / 2, y1: m.at.y + m.extent.h / 2 });
const samples = (b, step = 1) => {
  const out = [];
  for (let x = b.x0; x <= b.x1 + 1e-9; x += step) for (let y = b.y0; y <= b.y1 + 1e-9; y += step) out.push({ x, y });
  return out;
};

// The anchors the stream is drawn against, as the record stood when it was drawn. Unchanged is the claim.
const ANCHORS = {
  "aion-solare/the-returning-house-parcel": { at: { x: 4037.5, y: 5038.5 }, extent: { w: 25, h: 25 } },
  "aion-solare/the-returning-house": { at: { x: 4037.5, y: 5038.5 }, extent: { w: 12, h: 12 } },
  "aion-solare/the-herb-garden": { at: { x: 4030.5, y: 5040.5 }, extent: { w: 5, h: 5 } },
  "aion-solare/the-greenhouse": { at: { x: 4032.5, y: 5043.5 }, extent: { w: 8, h: 8 } },
  "the-town/the-upward-falls": { at: { x: 3915, y: 4960 }, extent: { w: 40, h: 40 } },
  "emmett-songbound/the-held-place-at-fern-hollow": { at: { x: 3900, y: 4990 }, extent: { w: 25, h: 25 } },
};

test("the stream is on the record: one inland water feature and the one mark that carries its ring", () => {
  assert.ok(STREAM, "skeleton feature aelyria-stream");
  assert.equal(STREAM.kind, "channel", "flowing water, read by the existing oracle with no new kind");
  assert.ok(waterFeatures(SK).some((f) => f.id === "aelyria-stream"), "the oracle counts it as inland water");
  assert.ok(LINE.length >= 2 && LINE.every((p) => p.w_m / WATER_SAMPLE_STEP_M >= 3), "every point wide enough for the walk gate to see");
  const carriers = MARKS.filter((m) => m.feature === "aelyria-stream");
  assert.deepEqual(carriers.map((m) => m.id), ["the-town/aelyria-stream"], "exactly one record claims the feature");
  const m = carriers[0];
  assert.equal(m.by, "the-town");
  assert.equal(m.tier, "constitution");
  assert.ok((polygonOf(m) ?? []).length >= 3, "it carries the generated ring");
  assert.match(m.body, /Aelyria's own/, "and says whose water it is");
});

test("the map draws what the oracle answers: the drawn ring and waterAt agree, both directions", () => {
  const drawn = townWaterShapes(MARKS, SK).find((w) => w.feature.id === "aelyria-stream");
  assert.ok(drawn?.mark && drawn.ring, "the map draws the stream from its mark's ring, not the centreline fallback");
  assert.equal(drawn.mark.id, "the-town/aelyria-stream");
  const ring = drawn.ring, xs = ring.map((p) => p.x), ys = ring.map((p) => p.y);
  let inRing = 0, dry = 0, mine = 0, missed = 0;
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 5) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 5) {
    const r = pointInPolygon(x, y, ring), w = waterAt({ x, y }, SK);
    if (r) { inRing++; if (w !== "aelyria-stream") dry++; }
    if (w === "aelyria-stream") { mine++; if (!r) missed++; }
  }
  assert.ok(dry / inRing <= 0.02, `drawn but not the stream: ${dry}/${inRing}`);
  assert.ok(missed / mine <= 0.02, `the stream but not drawn: ${missed}/${mine}`);
});

test("it is Aelyria's own water — inside Aelyria, and touching neither the town's river nor the sea", () => {
  const aelyria = polygonOf(mark("aion-solare/aelyria"));
  const wet = [];
  const xs = LINE.map((p) => p.x), ys = LINE.map((p) => p.y), R = Math.max(...LINE.map((p) => p.w_m)) / 2;
  for (let x = Math.min(...xs) - R; x <= Math.max(...xs) + R; x += 5) for (let y = Math.min(...ys) - R; y <= Math.max(...ys) + R; y += 5)
    if (waterAt({ x, y }, SK) === "aelyria-stream") wet.push({ x, y });
  assert.ok(wet.length > 100, "the stream holds water");
  assert.equal(wet.filter((p) => !pointInPolygon(p.x, p.y, aelyria)).length, 0, "every wet point is inside Aelyria's own ring");
  // a moat 300 m wide around it holds no other water: it is not a bend or a branch of anything
  const other = new Set();
  for (const p of wet) for (let d = 25; d <= 300; d += 25)
    for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
      const w = waterAt({ x: p.x + dx, y: p.y + dy }, SK);
      if (w && w !== "aelyria-stream") other.add(w);
    }
  assert.deepEqual([...other], [], "no other water within 300 m of the stream");
  // and it rises inland: its source is well back from the shore
  const src = LINE[0];
  let toSea = 0;
  while (!inSea({ x: src.x, y: src.y + toSea }, SK) && toSea < 5000) toSea += 5;
  assert.ok(toSea >= 400, `the source stands ${toSea} m back from the sea`);
});

test("it runs behind the Returning House, past the garden's edge, and touches none of it", () => {
  const house = mark("aion-solare/the-returning-house");
  // behind = the inland side, away from the sea in front (the house's pages: "the sea in front and a slow silver river
  // at its back"): at the house's own x the stream's water lies north of the house, close behind it
  const atHouseX = [];
  for (let y = house.at.y - 200; y <= house.at.y; y += 1) if (waterAt({ x: house.at.x, y }, SK) === "aelyria-stream") atHouseX.push(y);
  assert.ok(atHouseX.length, "the stream crosses the house's own line of sight inland");
  const gap = box(house).y0 - Math.max(...atHouseX);
  assert.ok(gap > 0 && gap <= 25, `water ${gap} m behind the house's back wall`);
  const garden = mark("aion-solare/the-herb-garden");
  assert.ok(Math.max(...atHouseX) < box(garden).y0, "behind the garden too");
  for (const id of ["aion-solare/the-returning-house-parcel", "aion-solare/the-returning-house", "aion-solare/the-herb-garden",
    "aion-solare/the-greenhouse", "emmett-songbound/the-held-place-at-fern-hollow"]) {
    const wetHere = samples(box(mark(id))).filter((p) => waterAt(p, SK) === "aelyria-stream");
    assert.equal(wetHere.length, 0, `${id} stays dry`);
  }
});

test("it belongs to the falls: its downstream end meets the upward falls, which keep their own ground", () => {
  const falls = mark("the-town/the-upward-falls"), end = LINE.at(-1);
  const at = SK.features.find((f) => f.id === "the-upward-falls").at_m;
  assert.ok(Math.hypot(end.x - at.x, end.y - at.y) <= end.w_m, "the stream ends at the falls");
  const fb = samples(box(falls));
  const wet = fb.filter((p) => waterAt(p, SK) === "aelyria-stream").length;
  assert.ok(wet > 0, "the stream's water reaches into the falls' own footprint");
  assert.ok(wet < fb.length, "without swallowing the falls");
});

test("nothing it was drawn against moved, and nothing now nests inside it", () => {
  for (const [id, want] of Object.entries(ANCHORS)) {
    const m = mark(id);
    assert.deepEqual({ at: m.at, extent: m.extent }, want, `${id} is where it was`);
  }
  assert.deepEqual(SK.features.find((f) => f.id === "the-upward-falls").at_m, { x: 3915, y: 4960 }, "the falls' survey point");
  const rows = containmentMap(MARKS).marks;
  assert.deepEqual(rows.filter((r) => r.parent === "the-town/aelyria-stream").map((r) => r.id), [], "no mark is filed inside the stream");
});
