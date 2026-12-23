// owned-beside-made.test.mjs — CORE-351: the World viewer shows what a household OWNS without hiding what it MADE.
//
// The office's portfolio (both doors, office world.mjs § worldMyMarks and world2/tools/portfolio-reads.mjs) gained an additive
// `owned` shelf: what the household owns and did not make — given to it, taken out of an open holder, or a take its owner
// welcomed — each row naming its maker (`by`, unchanged) and its `owner` (one of this household's residents), composed before the
// counts and paged in step with the rest, with `owned_unavailable` beside it when the owner record could not be read. The maker
// keeps a thing's words, its amends and its withdrawal (Darko's one-pass ruling), so this is ADDITIVE: nothing leaves the maker.
//
// THE DECIDING CASES, and a fixture where maker and owner are the same household is not one of them:
//   RECEIVED  made by another household (reed-warbler's), owned now by this one (moss-tern)  → the household's, beside what it made
//   GIVEN     made by this household (ink-wren), given away — the portfolio still lists it on the maker's `published` → not hidden
//   KEPT      made by this household and still its own                                        → unchanged
//   BACKED    another household's, merely staked                                               → drawn, never "yours" (unchanged)
// Every household, resident and mark here is invented.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MINE_PAGE_SIZE, OWNED_UNREAD_NOTE, draftMarkIds, markColumnParts, minePageCount, ownedRowAsRecord, portfolioIdSets,
  residentById, residentMineMarks, walkMinePages,
} from "../spectator/viewer.mjs";
import { markIcons } from "../spectator/mark-icons.mjs";
import { ownedBy } from "./mark-kind.mjs";

const VIEWER = readFileSync(new URL("../spectator/viewer.mjs", import.meta.url), "utf8");

// ── the invented town: Tern Hollow (moss-tern, ink-wren); Reed End (reed-warbler); Lantern Row (pica) ──
const RECEIVED = { id: "reed-warbler/the-blue-jug", by: "reed-warbler", owner: "moss-tern", kind: "sited", tier: "home", body: "a blue jug", at: { x: 12, y: 30 }, stamps: 0 };
const RECEIVED_HELD = { id: "reed-warbler/a-carved-spoon", by: "reed-warbler", owner: "ink-wren", kind: "sited", body: "a carved spoon", held_by: "ink-wren", made_in_hand: true };
const GIVEN = { id: "ink-wren/the-reed-chair", by: "ink-wren", kind: "sited", tier: "home", body: "a reed chair", at: { x: -40, y: 8 }, stamps: 2 };
const KEPT = { id: "moss-tern/the-tern-lamp", by: "moss-tern", kind: "sited", tier: "home", body: "a tern lamp", at: { x: 5, y: -5 }, stamps: 1 };
const BACKED = { id: "pica/the-lantern-arch", by: "pica", kind: "sited", tier: "home", body: "an arch", at: { x: 60, y: 60 }, stamps: 9, yours: false };
const DRAFT = { id: "moss-tern/a-sketch", by: "moss-tern", kind: "sited", body: "a sketch", at: { x: 1, y: 1 }, claim_status: "draft" };
const PORTFOLIO = { drafts: [DRAFT], docket: [], published: [GIVEN, KEPT], backed: [BACKED], owned: [RECEIVED, RECEIVED_HELD], complete: true };

test("the deciding fixture is not one where maker and owner coincide", () => {
  for (const row of PORTFOLIO.owned) {
    assert.notEqual(row.by.split("/")[0], row.owner, `${row.id}: a received row's maker is not its owner`);
    assert.ok(["moss-tern", "ink-wren"].includes(row.owner), `${row.id}: its owner is one of this household's residents`);
    assert.ok(!["moss-tern", "ink-wren"].includes(row.by), `${row.id}: and its maker is not`);
  }
});

test("'yours', asked two ways: what was GIVEN joins what was MADE on both sets, and a stake is still not ownership", () => {
  const { mineIds, ownIds } = portfolioIdSets(PORTFOLIO);
  // RECEIVED: the household's own now, drawn and loud, made in hand or placed
  for (const id of [RECEIVED.id, RECEIVED_HELD.id]) {
    assert.ok(mineIds.has(id), `${id}: a received thing is drawn among the household's (it must not disappear)`);
    assert.ok(ownIds.has(id), `${id}: and it is the household's own`);
  }
  // GIVEN and KEPT: the maker's list is untouched, so neither is hidden from its maker
  for (const id of [GIVEN.id, KEPT.id]) {
    assert.ok(mineIds.has(id), `${id}: what the household made is still drawn`);
    assert.ok(ownIds.has(id), `${id}: and still the household's to the eye (the column names its owner)`);
  }
  // BACKED: unchanged — drawn, never yours
  assert.ok(mineIds.has(BACKED.id));
  assert.ok(!ownIds.has(BACKED.id), "a stake is not ownership");
  // the maker's controls do not transfer: a draft is the maker's, and a received thing is never one
  const drafts = draftMarkIds(PORTFOLIO.drafts);
  assert.ok(drafts.has(DRAFT.id));
  for (const row of PORTFOLIO.owned) assert.ok(!drafts.has(row.id), `${row.id}: a received thing is never the household's draft`);
  // the wiring: the page's two sets are exactly these
  assert.match(VIEWER, /\(\{ mineIds: state\.mineIds, ownIds: state\.ownIds \} = portfolioIdSets\(portfolio\)\);/);
  assert.match(VIEWER, /state\.draftIds = draftMarkIds\(portfolio\.drafts\);/, "the draft overlay is built from the maker's drafts alone");
});

test("a door before the owned shelf: the same two sets as ever, and nothing is invented for it", () => {
  const legacy = { drafts: [DRAFT], docket: [], published: [GIVEN, KEPT], backed: [BACKED], complete: true };
  const { mineIds, ownIds } = portfolioIdSets(legacy);
  assert.deepEqual([...mineIds].sort(), [DRAFT.id, GIVEN.id, KEPT.id, BACKED.id].sort());
  assert.deepEqual([...ownIds].sort(), [DRAFT.id, GIVEN.id, KEPT.id].sort());
  assert.deepEqual(portfolioIdSets({}), { mineIds: new Set(), ownIds: new Set() });
});

test("drawable rows: a received thing carries its served owner in the record's own word; one in hand is named unplaced, never dropped", () => {
  const mine = residentMineMarks(PORTFOLIO);
  const received = mine.marks.get(RECEIVED.id);
  assert.ok(received, "a placed received thing is drawable");
  assert.equal(received.by, "reed-warbler", "its maker is unchanged");
  assert.equal(ownedBy(received), "moss-tern", "its owner reads as the record's `owned_by`, from the row the office served");
  assert.ok(mine.unplaced.includes(RECEIVED_HELD.id), "a thing made in hand and held has no place: named, not drawn");
  // the maker's own rows gain no owner: nothing is worked out from a maker
  assert.equal(ownedBy(mine.marks.get(GIVEN.id)), null);
  assert.equal(ownedBy(mine.marks.get(KEPT.id)), null);
  // a thing owned AND backed is on both shelves; its owned row is the one drawn, so it says whose it is
  const both = { ...RECEIVED, id: "reed-warbler/a-shared-bell" };
  const twice = residentMineMarks({ backed: [{ ...both, yours: false }], owned: [both] });
  assert.equal(ownedBy(twice.marks.get(both.id)), "moss-tern");
  // the projection is pure and conservative
  assert.deepEqual(ownedRowAsRecord({ id: "x/y", by: "x" }), { id: "x/y", by: "x" }, "no owner served: nothing gained");
  assert.equal(ownedRowAsRecord({ id: "x/y", by: "x", owner: "a", owned_by: "b" }).owned_by, "b", "a printed owner is kept");
});

test("the column says whose it is: a received thing 'owned by you', a given one by its new owner, a kept one says nothing", () => {
  const ownedLine = (mark, acting) => {
    const parts = markColumnParts(mark, { byId: new Map(), nameOf: (m) => m?.id ?? "", holderEntry: (h) => ({ id: h, name: h }),
      ownedWord: (owner) => (owner === acting ? "you" : owner) });
    return parts.facts.find((f) => f.label === "owned by")?.value ?? null;
  };
  const byId = residentById({ records: { [GIVEN.id]: { ...GIVEN, owned_by: "pica" } } }, residentMineMarks(PORTFOLIO).marks);
  assert.equal(ownedLine(byId.get(RECEIVED.id), "moss-tern"), "you", "acting as its owner");
  assert.equal(ownedLine(byId.get(RECEIVED.id), "ink-wren"), "moss-tern", "acting as the housemate: named");
  assert.equal(ownedLine(byId.get(GIVEN.id), "ink-wren"), "pica", "a thing the household made and gave: the record's owner, from the read");
  assert.equal(ownedLine(byId.get(KEPT.id), "moss-tern"), null, "kept by its maker: no line");
});

test("'yours' says what it now means: made by the household, or owned by it now", () => {
  const icon = markIcons(KEPT, { yours: true }).find((i) => i.key === "yours");
  assert.equal(icon.meaning, "Yours: your household made it, or owns it now.");
});

// ── the walk: the shelf is counted and paged in step, and an unread owner record is said ──

const rowsFor = (list, n) => Array.from({ length: n }, (_, i) => ({ id: `${list}-house/thing-${String(i).padStart(3, "0")}`, by: `${list}-maker`, ...(list === "owned" ? { owner: "moss-tern" } : {}), at: { x: i, y: i } }));
const LISTS = ["drafts", "docket", "published", "backed", "owned"];
/** the office's pager, one shared offset over every list (world.mjs § portfolioTail; markPage's clamp kept) */
function door(lists, { extra = {}, counts = true } = {}) {
  const asked = [];
  const fetchPage = async (offset) => {
    asked.push(offset);
    const page = Object.fromEntries(Object.entries(lists).map(([k, rows]) => {
      const start = Math.min(offset, Math.max(rows.length - 1, 0));
      return [k, rows.slice(start, start + MINE_PAGE_SIZE)];
    }));
    return { ...page, ...(counts ? { counts: Object.fromEntries(Object.entries(lists).map(([k, rows]) => [k, rows.length])) } : {}), complete: false, ...extra };
  };
  return { fetchPage, asked };
}

test("the owned shelf is the longest list: the walk is as long as IT is, and every received row arrives", async () => {
  const lists = { drafts: rowsFor("drafts", 1), docket: [], published: rowsFor("published", 15), backed: rowsFor("backed", 3), owned: rowsFor("owned", 47) };
  assert.equal(minePageCount({ published: 15, owned: 47 }), 3, "ceil(47 / 20), the longest list");
  const d = door(lists);
  const { merged, exhausted } = await walkMinePages(d.fetchPage);
  assert.equal(exhausted, false);
  assert.deepEqual(d.asked, [0, 20, 40], "three pages, as the counts imply");
  for (const k of LISTS) assert.deepEqual(merged[k].map((r) => r.id), lists[k].map((r) => r.id), `${k}: every row, once, in order`);
  assert.equal("owned_unavailable" in merged, false, "a read owner record says nothing extra");
});

test("an unread owner record rides the merge and is said on the page, never read as 'nothing else was given'", async () => {
  const lists = { drafts: [], docket: [], published: rowsFor("published", 2), backed: [], owned: rowsFor("owned", 1) };
  const words = "the office's record of who owns what now could not be read, so `owned` is what the last settlement printed";
  const { merged } = await walkMinePages(door(lists, { extra: { owned_unavailable: words } }).fetchPage);
  assert.equal(merged.owned_unavailable, words, "the office's own words, carried");
  assert.match(OWNED_UNREAD_NOTE, /could not be read/);
  assert.match(VIEWER, /if \(state\.portfolio\?\.owned_unavailable\)\s*\n\s*notes\.push\(OWNED_UNREAD_NOTE\);/, "and the Telling's notes say it");
});

test("a door before the shelf (no `owned`, no `counts.owned`) is walked exactly as before", async () => {
  const lists = { drafts: rowsFor("drafts", 2), docket: [], published: rowsFor("published", 41), backed: rowsFor("backed", 3) };
  const d = door(lists);
  const { merged } = await walkMinePages(d.fetchPage);
  assert.deepEqual(d.asked, [0, 20, 40]);
  assert.deepEqual(merged.owned, [], "nothing received is invented");
  assert.equal(merged.published.length, 41);
});
