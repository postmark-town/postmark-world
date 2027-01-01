//   node --test .github/scripts/done-line.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { wrongWith } from "./done-line.mjs";

const R = { full_name: "postmark-town/postmark-world" };
const pr = (body, o = {}) => ({ state: "open", draft: false, title: "t", body, user: { login: "jetto-starforge[bot]" }, base: { ref: "main", repo: R }, head: { ref: o.branch ?? "x", repo: o.from === undefined ? R : o.from }, ...o });

test("one visible line that says closes or unsure is fine, as the handler reads it", () => {
  for (const b of ["closes WLD-51", "words\r\n\r\n- `closes wld-51`\r\nmore", "unsure · WLD-51", "unsure: POS-9", "closes WLD-51\ncloses WLD-51"]) assert.equal(wrongWith(pr(b)), null, b);
  assert.equal(wrongWith(pr("closes WLD-51", { branch: "wld-51-fix" })), null);
});

test("none, a hidden one, two different ones, a part, or another number than the branch's needs fixing", () => {
  for (const b of [null, "", "this closes WLD-51 at last", "closes #51", "closes ABC-1", "<!--\ncloses WLD-51\n-->", "<!--\ncloses WLD-51"]) assert.match(wrongWith(pr(b)), /there is none/, String(b));
  assert.match(wrongWith(pr("closes WLD-51\ncloses WLD-52")), /2 different ones/);
  assert.match(wrongWith(pr("closes WLD-51\nunsure · WLD-51")), /2 different ones/);
  assert.match(wrongWith(pr("part 1 of 2 · WLD-51")), /isn't taken/);
  assert.match(wrongWith(pr("closes WLD-51", { branch: "WLD-52-fix" })), /the branch names WLD-52/);
});

test("nobody owes a line for a guest's, a draft, a closed one, a fork's, a train taking main, or a Project joining a train", () => {
  for (const o of [{ draft: true }, { state: "closed" }, { from: { full_name: "someone/postmark-world" } }, { from: null }, { user: { login: "somebody" } }, { user: { login: "jetto-starforge" } }, { user: null }, { branch: "take-main/x" }, { title: "train/y1-w31 takes main at abc" }]) assert.equal(wrongWith(pr("", o)), null, JSON.stringify(o));
  assert.equal(wrongWith({ ...pr("", { branch: "project/x" }), base: { ref: "train/y1-w31", repo: R } }), null);
  assert.match(wrongWith(pr("", { branch: "project/x" })), /there is none/, "but not into main");
});

test("run as the check runs it", () => {
  const dir = mkdtempSync(join(tmpdir(), "done-line-"));
  const run = (p) => { const f = join(dir, "e.json"); writeFileSync(f, JSON.stringify({ pull_request: p })); const r = spawnSync(process.execPath, [fileURLToPath(new URL("./done-line.mjs", import.meta.url)), f], { encoding: "utf8" }); return [r.status, r.stdout.trim()]; };
  assert.deepEqual(run(pr("closes WLD-51")), [0, "done line: fine"]);
  const [code, said] = run(pr("")); assert.equal(code, 1); assert.match(said, /^done line: there is none/);
});
