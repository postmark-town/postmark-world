// close-look-far-rings.test.mjs — a close look at a room doesn't cut the whole World into cells (POS-2099).
//
// Emily and Kogane of Shard House, testing on 30 December 2026: "choosing a resident under Act As, from Spectator, can freeze the World
// page." The resident had entered a room, and the page looks into that room itself, in one go. To ask what stands in it, every ringed
// mark in the World was cut into 5 m cells first (geometry.mjs § coverage): 1.5 million of them, for a room of 6 by 7 metres.
//
// COUNTED, NEVER TIMED. A cell is a "cx,cy" string added to a Set, so the count below is the work itself, the same on every machine.
//
// FLIPS (each reds the test named): in world-verbs.mjs,
//   · § admitsAsFurniture: drop the `apart` line                → 1 and 2
//   · § ancestorsByGeometry: drop `!apart(m, target) &&`        → 1 and 2
//   · § apart: `return true` for a pair whose outlines meet     → 1 (the ringed table leaves the room) and 3
//
//   node --test tools/close-look-far-rings.test.mjs

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { apart, investigate } from "./world-verbs.mjs";
import { coverage, isIrregular, marksContain, marksOverlapArea } from "./geometry.mjs";

/** What `fn` answers, and how many cells it cut. */
function cut(fn) {
  const add = Set.prototype.add;
  let cells = 0;
  Set.prototype.add = function (v) { if (typeof v === "string" && /^-?\d+,-?\d+$/.test(v)) cells += 1; return add.call(this, v); };
  try { return { answer: fn(), cells }; } finally { Set.prototype.add = add; }
}
const square = (x, y, half) => [[x - half, y - half], [x + half, y - half], [x + half, y + half], [x - half, y + half]];
const mark = (id, x, y, w, h, over = {}) => ({ id, by: id.split("/")[0], kind: "sited", tier: "market", at: { x, y }, extent: { w, h }, body: `${id}.`, stamps: 0, weight: 0, ...over });
const ringed = (id, x, y, half) => mark(id, x, y, half * 2, half * 2, { points: square(x, y, half) });

test("1 · the look into a small room cuts the ground it stands on and the ringed table in it, and no region apart from it", () => {
  const room = mark("rig/the-hold", 0, 0, 20, 20);
  const here = ringed("rig/the-ground", 0, 0, 200);              // 80 x 80 cells, and the room stands in it
  const table = ringed("rig/the-ringed-table", 3, 3, 5);         // 2 x 2 cells, in the room
  const far = Array.from({ length: 10 }, (_, i) => ringed(`rig/far-region-${i}`, 5000 + i * 3000, -4000, 1000)); // 160,000 cells each
  const world = { marks: [room, here, table, mark("rig/a-stool", -3, -3, 1, 1), ...far] };
  const { answer, cells } = cut(() => investigate(room.id, world));
  assert.deepEqual(answer.children.map((c) => c.id).sort(), ["rig/a-stool", "rig/the-ringed-table"], "what the room holds");
  assert.ok(cells >= 6400, `the ground the room stands on is still asked by its true shape (${cells} cells)`);
  assert.ok(cells < 10_000, `${cells} cells: a region that doesn't meet the room was cut`);
});

const FOLD = JSON.parse(readFileSync(new URL("../WORLD/world-state.json", import.meta.url), "utf8"));
const rings = FOLD.marks.filter((m) => m.at && m.extent && isIrregular(m));

test("2 · on the record itself: the look into the Mail Hold, where the page hung, cuts only the rings that meet it", (t) => {
  const room = FOLD.marks.find((m) => m.id === "the-town/the-mail-hold");
  if (!room) return t.skip("the record holds no Mail Hold now");
  const { answer, cells } = cut(() => investigate(room.id, FOLD));
  assert.equal(answer.error, undefined);
  // the bound is the record's own, so a region drawn over the quay tomorrow moves it: the rings that meet the room, and a tenth of the others' for the plain marks it stands in
  const size = (m) => coverage(m)?.size ?? 0;
  const meets = rings.filter((m) => !apart(m, room)).reduce((n, m) => n + size(m), 0), all = rings.reduce((n, m) => n + size(m), 0);
  assert.ok(meets < all / 2, `most of the record's rings are elsewhere (${meets} of ${all} cells), or this proves nothing`);
  assert.ok(cells < meets + (all - meets) / 10, `${cells} cells were cut for a room of 6 by 7 metres; the rings that meet it are ${meets}, and the rest stay whole`);
});

test("3 · apart means apart: no mark ruled out by its outline holds, or shares, any ground of the other by the World's own measure", () => {
  const others = [...rings, ...FOLD.marks.filter((m, i) => m.at && m.extent && !isIrregular(m) && i % 40 === 0)];
  let ruledOut = 0;
  for (const a of rings) for (const b of others) {
    if (a === b || !apart(a, b)) continue;
    ruledOut += 1;
    if (marksContain(a, b) || marksContain(b, a) || marksOverlapArea(a, b) !== 0) assert.fail(`${a.id} and ${b.id} were called apart and are not`);
  }
  assert.ok(ruledOut > 1000, `pairs ruled out: ${ruledOut}`);
  const ground = ringed("rig/ground", 0, 0, 100);
  assert.equal(apart(ground, mark("rig/on-the-edge", 105, 0, 10, 10)), false, "outlines that touch are not apart");
  assert.equal(apart(ground, mark("rig/beside", 106, 0, 10, 10)), true, "a metre between them is");
  assert.equal(apart(mark("rig/a", 0, 0, 1, 1), mark("rig/b", 900, 0, 1, 1)), false, "two rects are the arithmetic's to answer");
});
