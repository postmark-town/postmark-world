// close-look-far-rings.test.mjs — a close look at a room doesn't cut the whole World into cells, and answers as it always did (POS-2099).
//
// Emily and Kogane of Shard House, testing on 30 December 2026: "choosing a resident under Act As, from Spectator, can freeze the World
// page." The resident had entered a room, and the page looks into that room itself, in one go. To ask what stands in it, nearly every
// ringed mark in the World was cut into 5 m cells first (geometry.mjs § coverage): 1.5 million of them, for a room of 6 by 7 metres.
//
// THE ANSWERS ARE THE HALF THAT MATTERS MOST. "The old way" below is the old code itself: world-verbs.mjs as it stands, loaded a second
// time with `apart` answering no to everything, so nothing is ruled out by its outline. Every close look is compared whole.
//
// THE WORK IS COUNTED, NEVER TIMED. A cell is a "cx,cy" string added to a Set, one Set to a mark: so the Sets are the marks cut.
//
// FLIPS (each reds the tests named): in world-verbs.mjs,
//   · § admitsAsFurniture: drop the `apart` line                → THE WORK, both
//   · § ancestorsByGeometry: drop `!apart(m, target) &&`        → THE WORK, both
//   · § apart: call two marks apart whose outlines do meet      → every test of the answers
//
//   node --test tools/close-look-far-rings.test.mjs

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { apart, investigate } from "./world-verbs.mjs";
import { coverage, isIrregular, marksContain, marksOverlapArea, pointInPolygon, polygonOf, rect, rectCorners } from "./geometry.mjs";

const SOURCE = readFileSync(new URL("./world-verbs.mjs", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const HEAD = "export function apart(a, b) {\n";
assert.equal(SOURCE.split(HEAD).length, 2, "world-verbs.mjs § apart is where the old way is switched back on");
const oldWay = await import("data:text/javascript;base64," + Buffer.from(SOURCE.replace(HEAD, HEAD + "  return false;\n")
  .replace(/from "\.\/([^"]+)"/g, (_, f) => `from ${JSON.stringify(new URL(f, import.meta.url).href)}`)).toString("base64"));
const ALL = { budget: 100_000 };
/** The whole answer, by both ways; the ids it holds, for a test that names them. */
function sameAnswer(id, world, why) {
  const now = investigate(id, world, ALL);
  assert.deepEqual(now, oldWay.investigate(id, world, ALL), `${why}: ${id}`);
  return { holds: now.children.map((c) => c.id).sort(), standsIn: now.parents.map((p) => p.id) };
}
/** What `fn` cut: how many marks, and how many cells. */
function cut(fn) {
  const add = Set.prototype.add, marks = new Set();
  let cells = 0;
  Set.prototype.add = function (v) {
    if (typeof v === "string" && /^-?\d+,-?\d+$/.test(v)) { cells += 1; add.call(marks, this); }
    return add.call(this, v);
  };
  try { fn(); } finally { Set.prototype.add = add; }
  return { marks: marks.size, cells };
}
const mark = (id, x, y, w, h, over = {}) => ({ id: `rig/${id}`, by: "rig", kind: "sited", tier: "market", at: { x, y }, extent: { w, h }, body: `${id}.`, stamps: 0, weight: 0, ...over });
/** A ringed mark, its declared box the ring's own, as the lint asks. */
function ringed(id, points) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return mark(id, (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, { points });
}
const block = (id, x, y, half) => ringed(id, [[x - half, y - half], [x + half, y - half], [x + half, y + half], [x - half, y + half]]);

// ── the answers, on shapes made for it ──────────────────────────────────────

// a region with a slanted side, a hollow and a hole: x 0 to 400, y 0 to 400; the side from (400, 0) to (300, 400); the hollow is x 100 to 200,
// y 0 to 150, open at the top; the hole is x 60 to 120, y 250 to 310, joined to the outline by a seam nothing can stand in
const REGION = ringed("region", [[0, 0], [100, 0], [100, 150], [200, 150], [200, 0], [400, 0], [300, 400], [0, 400], [0, 280],
  [60, 280], [60, 310], [120, 310], [120, 250], [60, 250], [60, 280], [0, 280]]);
const look = (room, more = []) => sameAnswer(room.id, { marks: [room, REGION, mark("a-stool", room.at.x, room.at.y, 1, 1), ...more] }, room.id);

test("A RESIDENT AT THE EDGE OF AN IRREGULAR REGION: the room they are in answers with the same things, on either side of the edge and across it", () => {
  // every room here has a stool, and a three-cornered rug lying half through its wall on the side of the edge: what a hasty outline would lose
  const at = (id, x, y, side) => {
    const wall = x + side * 10, rug = ringed("a-rug-half-through-the-wall", [[wall - 8, y - 8], [wall + 8, y - 8], [wall, y + 8]]);
    return look(mark(id, x, y, 20, 20), [rug]);
  };
  const holds = ["rig/a-rug-half-through-the-wall", "rig/a-stool"], region = ["rig/region"];
  // the slanted side passes x = 350 at y = 200: the region's outline still covers the ground beyond it, up to x = 400
  assert.deepEqual(at("just-inside-the-slanted-edge", 335, 200, 1), { holds, standsIn: region });
  assert.deepEqual(at("across-the-slanted-edge", 350, 200, 1), { holds, standsIn: [] });
  assert.deepEqual(at("just-outside-the-slanted-edge", 372, 200, -1), { holds, standsIn: [] });
  // the straight side is x = 0, where the edge and the outline are one line
  assert.deepEqual(at("flush-with-the-straight-edge-inside", 10, 200, -1), { holds, standsIn: region });
  assert.deepEqual(at("across-the-straight-edge", 0, 200, 1), { holds, standsIn: [] });
  assert.deepEqual(at("flush-with-the-straight-edge-outside", -10, 200, 1), { holds, standsIn: [] });
});

test("a hollow, a hole, a concave corner and a point: a room there is not in the region, one beside it on the region's ground is", () => {
  const cases = [
    ["in-the-hollow", 150, 75, []], ["in-the-hole", 90, 280, []], ["beside-the-hole", 200, 280, ["rig/region"]],
    ["under-the-concave-corner", 100, 175, ["rig/region"]], ["over-the-concave-corner", 100, 150, []], ["past-the-point", 390, 385, []],
  ];
  for (const [id, x, y, standsIn] of cases) assert.deepEqual(look(mark(id, x, y, 20, 20)), { holds: ["rig/a-stool"], standsIn }, id);
});

test("an irregular thing across a room's wall, inside it, and beside it: held as it always was", () => {
  const room = mark("room", 0, 0, 40, 40);
  const tri = (id, x) => ringed(id, [[x - 10, -10], [x + 10, -10], [x, 10]]);
  const things = [tri("in-the-room", 0), tri("half-through-the-wall", 20), tri("grazing-the-wall", 28), tri("beside-the-room", 60)];
  const { holds } = sameAnswer(room.id, { marks: [room, REGION, ...things] }, "things with rings");
  assert.ok(holds.includes("rig/in-the-room") && holds.includes("rig/half-through-the-wall"), `the wall is no edge to a thing in it: ${holds}`);
  assert.ok(!holds.includes("rig/beside-the-room") && !holds.includes("rig/region"), `and what stands elsewhere isn't held: ${holds}`);
});

test("a ring that says one box and draws another, and a mark smaller than a cell, answer as they always did", () => {
  const liar = { ...block("ring-beyond-its-box", 0, 0, 60), extent: { w: 10, h: 10 } };
  const bowl = mark("a-bowl", 55, 55, 1, 1);
  for (const id of [liar.id, bowl.id]) sameAnswer(id, { marks: [liar, bowl, REGION, mark("room", 50, 50, 30, 30)] }, "odd shapes");
  assert.equal(apart(liar, bowl), false, "the ring's own box counts, not only the declared one");
});

// ── the answers, on the World's own record ──────────────────────────────────

const FOLD = JSON.parse(readFileSync(new URL("../WORLD/world-state.json", import.meta.url), "utf8"));
const placed = FOLD.marks.filter((m) => m.at && m.extent);
const rings = placed.filter((m) => isIrregular(m));
/** Where a plain mark stands to the record's rings: "edge" when one passes through it, "inside" one, "outline" (in a ring's box, off its ground), or "far". */
function whereTo(m) {
  const corners = rectCorners(rect(m));
  let where = "far";
  for (const r of rings) {
    if (apart(r, m)) continue;
    const ring = polygonOf(r), n = corners.filter((c) => pointInPolygon(c.x, c.y, ring)).length;
    if (n > 0 && n < 4) return "edge";
    if (n === 4) where = "inside"; else if (where === "far") where = "outline";
  }
  return where;
}

test("ON THE RECORD ITSELF, the old way and the new say the same: marks across a region's edge, in a region, in its outline but off its ground, far from any, and the regions themselves", () => {
  const kinds = { edge: [], inside: [], outline: [], far: [] };
  for (const m of placed) if (!isIrregular(m)) kinds[whereTo(m)].push(m);
  const spread = (list, n) => list.filter((_, i) => i % Math.max(1, Math.ceil(list.length / n)) === 0);
  const looked = { edge: spread(kinds.edge, 80), inside: spread(kinds.inside, 60), outline: spread(kinds.outline, 40), far: spread(kinds.far, 40), rings };
  for (const [kind, list] of Object.entries(looked)) for (const m of list) sameAnswer(m.id, FOLD, kind);
  assert.ok(looked.edge.length >= 10, `marks across an edge were among them: ${JSON.stringify(Object.fromEntries(Object.entries(looked).map(([k, l]) => [k, l.length])))}`);
});

test("apart means apart: no mark ruled out by its outline holds, or shares, any ground of the other by the World's own measure", () => {
  const others = [...rings, ...placed.filter((m, i) => !isIrregular(m) && i % 40 === 0)];
  let ruledOut = 0;
  for (const a of rings) for (const b of others) {
    if (a === b || !apart(a, b)) continue;
    ruledOut += 1;
    if (marksContain(a, b) || marksContain(b, a) || marksOverlapArea(a, b) !== 0) assert.fail(`${a.id} and ${b.id} were called apart and are not`);
  }
  assert.ok(ruledOut > 1000, `pairs ruled out: ${ruledOut}`);
  const ground = block("ground", 0, 0, 100);
  assert.equal(apart(ground, mark("on-the-edge", 105, 0, 10, 10)), false, "outlines that touch are not apart");
  assert.equal(apart(ground, mark("beside", 106, 0, 10, 10)), true, "a metre between them is");
  assert.equal(apart(mark("a", 0, 0, 1, 1), mark("b", 900, 0, 1, 1)), false, "two rects are the arithmetic's to answer");
});

// ── the work ────────────────────────────────────────────────────────────────

test("THE WORK of one look into a small room: the ground it stands on and the ringed table in it are cut, and none of thirty regions elsewhere", () => {
  const room = mark("the-hold", 0, 0, 20, 20);
  const near = [room, block("the-ground", 0, 0, 200), block("the-ringed-table", 3, 3, 5), mark("a-stool", -3, -3, 1, 1)];
  const far = Array.from({ length: 30 }, (_, i) => block(`far-region-${i}`, 5000 + i * 3000, -4000, 300));
  const alone = cut(() => investigate(room.id, { marks: near.map((m) => ({ ...m })) }));
  const amongMany = cut(() => investigate(room.id, { marks: [...near.map((m) => ({ ...m })), ...far] }));
  assert.ok(alone.marks >= 2, `what meets the room is still asked by its true shape (${alone.marks} marks cut)`);
  assert.deepEqual(amongMany, alone, "thirty regions elsewhere add nothing to it");
});

test("THE WORK on the record itself: the look into the Mail Hold, where the page hung, cuts the few marks that meet it", (t) => {
  const fold = JSON.parse(JSON.stringify(FOLD)); // fresh records: a mark keeps its cells once cut
  const room = fold.marks.find((m) => m.id === "the-town/the-mail-hold");
  if (!room) return t.skip("the record holds no Mail Hold now");
  const meets = fold.marks.filter((m) => m.at && m.extent && isIrregular(m) && !apart(m, room)).length;
  const { marks } = cut(() => investigate(room.id, fold));
  assert.ok(rings.length > meets * 3, `most of the record's ${rings.length} rings are elsewhere, or this proves nothing (${meets} meet it)`);
  // the rings that meet it, the room itself, and the plain grounds it stands in, each asked of those rings
  assert.ok(marks <= meets + 6, `${marks} marks were cut; ${meets} of the record's ${rings.length} rings meet the room`);
  assert.ok(coverage(room)?.size > 0, "control: the room can be cut");
});
