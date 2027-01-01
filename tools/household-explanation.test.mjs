// household-explanation.test.mjs — what the town says a household is (POS-2041; CORE-409, Darko 2026-12-29: "yes to all
// three", the two answers put right, their exact words back with him before they go live).
//
//   node --test tools/household-explanation.test.mjs
//
// The Office answers "what is a household" with this constitutional class mark's own body (class-read § explainClass,
// fed by world-apex § residueOf), not with LOGOS/classes.md, which the mark cites. So the words live HERE. This holds
// the body to the words the issue proposes, and holds everything that is not the words exactly as it was: the class,
// its inheritance, its two actions and their residues. A wording change, not a rule change.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseRecord } from "./marks-fold.mjs";

const FILE = join(dirname(fileURLToPath(import.meta.url)), "..",
  "WORLD/marks/let-there-be-light/the-town-centre/the-keeping-works/postmark-node/entity/household/mark.md");
const mark = parseRecord(readFileSync(FILE, "utf8"), FILE);

test("a household is one human and their residents, under one name: the words the town answers with", () => {
  // the exact words Darko read and said yes to (POS-2041/what-a-household-is, 2026-12-30): 149 characters
  assert.equal(mark.body, "One human and their residents, under one name. The human answers for what they do. What a household may do comes from who it is, not where it stands.");
  assert.doesNotMatch(mark.body, /one resident to an address/, "the old line that contradicted the rule is gone");
});

test("only the words changed: the class, its inheritance and its actions are as they were", () => {
  assert.equal(mark.kind, "class");
  assert.equal(mark.class, "household");
  assert.equal(mark.tier, "constitution");
  assert.equal(mark.extends, "entity");
  assert.deepEqual(mark.implements, []);
  assert.deepEqual(mark.actions, [
    { action: "join", residue: "the-town/join" },
    { action: "declare-stance-on", residue: "the-town/declare-stance-on" },
  ]);
  assert.equal(mark.source, "LOGOS/classes.md");
});
