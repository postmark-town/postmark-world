// ground-welcomes.test.mjs — POS-1628 (week 53): the complete effective welcome relation of a sealed printed frame reaches the World's
// fold, its printed tier and the takes projection, as `[{ thing, ground }]` and nothing else, read at the printout that printed it.
//
// LAW: WLD-268 (Darko, 2026-12-01), rule 3 ("taken as welcomed on that ground, with no second word") and a ground holder's spoken
// welcome; Wright, POS-1628: "the printed World's tier should carry the settlement's own standing"; Darko, POS-1629/b, 2026-12-15: "Only
// the thing and ground"; the contract agreed on POS-1629: the file is the COMPLETE effective relation of its sealed printed frame (authored
// welcomes nobody touched included, a neutral resolved away before encoding), `[]` is a relation, and the binding to the frame is private
// and captured from that frame, once; Wright, POS-1628, 2026-12-15: "A committed read locates P and reads everything at P", failing
// closed, with the printout subject pinned by a test.
//
//   1. three positive cases through input → fold → projected takes: an AUTHORED-only welcome, a rule-3 SEED and a SPOKEN welcome, each
//      home with no take at zero escrow, while an unwelcomed ✦0 sibling is still taken;
//   2. the bypass (no relation read): the seed and the spoken welcome are market and taken, as S232 and #515 printed them;
//   3. an explicit neutral against an authored welcome (its pair absent) resolves it away; present-empty differs from absent;
//   4. controls: an authored opposed stays opposed; the own-household home needs no pair; an authored welcome outside the frame stays;
//   5. BOTH DRIFTS AFTER P: a welcome authored after P survives, and an amendment or a holder change after P cannot bind, through the
//      projection at a tip later merges moved; a nearer ground decides; re-binding to the tip is the control that would be wrong;
//   6. the input: a pull request's own carrier (even under a printout's subject) does not count; a malformed carrier or an extra public
//      field is refused on every road;
//   7. the bytes: exactly two keys, sorted, `[]` for none, no metadata through serialization;
//   8. the view is transient, and the CLI's committed read and the gate read P;
//   9. the printout subject, pinned: the office's shape matches, quiet included; the three ruled commits and the other settlement
//      subjects do not;
//  10. the locator: it fails closed with no printout and with a latest printout that carries no relation; a quiet printout whose bytes
//      did not change is P; it walks all reachable history (a train that took main as a second parent); two printouts neither of which
//      follows the other stop it;
//  11. the holder, as the fold derives it: an authored `declared_household` is never read, and an owner change defeats a pair;
//  12. a removal is held to the binding too, and a pair naming a mark its frame does not hold binds nothing;
//  13. the suite's pretest: its history-less scratch copy reads P through the repository and commit it names;
//  14. the fresh printout's own road (--printout-frame binds the working tree as printed), and the CLI pretest refusing it each way it
//      could arrive (beside the committed source, in the scratch copy, on the pretest's command line). The rehearsal's refusal is
//      takes-projection.test.mjs 9.
//
// THE FLIPS (in the lane's record): the projection folding without the relation reds 1; the frame read at the tip instead of P reds 5;
// first-parent-only reds 10; `declared_household` read reds 11; the removal of unlisted authored welcomes dropped reds 3.

import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { fold, loadMarks } from "./marks-fold.mjs";
import { EFFECTIVE_CONSENT } from "./consent.mjs";
import { projectTakes } from "./takes-projection.mjs";
import { harmGateOnSnapshots } from "./harm-gate.mjs";
import { exportSnapshot } from "./snapshot-export.mjs";
import { prepareCandidateWorld } from "./settlement-test-world.mjs";
import {
  encodeGroundWelcomes, serializeGroundWelcomes, readGroundWelcomes, effectiveConsent, overlayGroundWelcomes, recordVersion, householdIn,
  printoutFrameAt, printoutSettlement, PRINTOUT_SUBJECT, loadGroundWelcomes, GroundWelcomesError, GROUND_WELCOMES_REL,
} from "./ground-welcomes.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

const record = ({ kind = "sited", by, tier, at, extent, coords, owned_by, consent, extra = [], body = "a mark", date = "2026-07-28" }) => {
  const lines = ["---", `kind: ${kind}`, `by: ${by}`, ...(tier ? [`tier: ${tier}`] : []), `date: ${date}`];
  if (at) lines.push(`at: { x: ${at.x}, y: ${at.y} }`);
  if (extent) lines.push(`extent: { w: ${extent.w}, h: ${extent.h} }`);
  if (coords) lines.push(`coords: ${coords}`);
  if (owned_by) lines.push(`owned_by: ${owned_by}`);
  if (consent) lines.push(`consent: ${JSON.stringify(consent)}`);
  lines.push(...extra);
  return `${lines.join("\n")}\n---\n\n${body}\n`;
};

const BOTTLE = "sol/the-bottle", LOAF = "bird/a-loaf", CRUST = "bird/a-crust", BENCH = "wren/a-bench", JAR = "sol/a-jar", KITE = "wren/a-kite";
const TRAY = "sol/the-tray", YARD = "neth/the-yard";
const HOUSEHOLDS = { sol: "hh:sol", dom: "hh:dom", neth: "hh:neth", bird: "hh:bird", wren: "hh:wren", nell: "hh:neth" };
// the relation the printout would write for this frame: the seed (the bottle given in place), the spoken welcome (the loaf) and the
// authored welcome nobody touched (the bench), all three; the crust has no welcome
const RELATION = [{ thing: BOTTLE, ground: TRAY }, { thing: LOAF, ground: YARD }, { thing: BENCH, ground: YARD }];
// the office's printout subject (office world2/tools/settlement-printout.mjs § printoutMessage, its first line)
const SUBJECT = (n, written = 0, removed = 0, reframed = 0) => `settlement: S${n} printout — ${written} written, ${removed} removed, ${reframed} re-framed`;
// the three commits Wright named (POS-1628, 2026-12-15), by their subjects in World history: two registry-only commits and a hand refold
const RULED_NOT_PRINTOUTS = {
  "32907469": "settlement: household registry re-derived from the town at 8dcba0710",
  be2c77aa: "settlement: household registry re-derived from the town at 19c7012af",
  "181771db": "POS-1380: the market tier is called gold — the town's tiers mark, its copies, the README, the tests, the viewer's words",
};

// main: the town's frame and limen's staked district; Sol's tray (a parcel) holding the bottle Sol made and gave to dom in place (rule 3,
// no registry row) and Sol's own jar; Neth's yard (a parcel) whose own map welcomes Wren's bench, holding Bird's loaf and crust and the
// bench (commons rows), all at zero escrow.
const D = "WORLD/marks/let-there-be-light/the-district";
function fixture(t) {
  const repo = mkdtempSync(join(tmpdir(), "postmark-ground-welcomes-test-"));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const put = (path, text) => { const full = join(repo, path); mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, text); return path; };
  mkdirSync(join(repo, "tools"), { recursive: true });
  for (const file of readdirSync(HERE)) if (file.endsWith(".mjs") && !file.endsWith(".test.mjs")) cpSync(join(HERE, file), join(repo, "tools", file));
  put(".gitignore", "tools/\n");
  put("WORLD/skeleton.json", JSON.stringify({ features: [], physics_registry: {} }, null, 2));
  const households = (map) => put("WORLD/households.json", JSON.stringify({ households: map }, null, 2) + "\n");
  households(HOUSEHOLDS);
  put("WORLD/marks/let-there-be-light/mark.md", record({ by: "the-town", tier: "constitution", at: { x: 0, y: 0 }, extent: { w: 320000, h: 320000 }, coords: "relative", body: "the frame" }));
  put(`${D}/mark.md`, record({ by: "limen", at: { x: 1000, y: 2000 }, extent: { w: 3000, h: 3000 }, body: "a district" }));
  const yard = (consent = { [BENCH]: "welcomed" }, more = {}) => put(`${D}/the-yard/mark.md`, record({ kind: "parcel", by: "neth", at: { x: 300, y: 300 }, extent: { w: 40, h: 40 }, consent, body: "Neth's yard", ...more }));
  const bottle = (body = "a bottle, given in place") => put(`${D}/the-tray/the-bottle/mark.md`, record({ kind: "thing", by: "sol", owned_by: "dom", at: { x: 2, y: 3 }, extent: { w: 1, h: 1 }, body }));
  const bench = (body = "a bench") => put(`${D}/the-yard/a-bench/mark.md`, record({ by: "wren", at: { x: 0, y: 12 }, extent: { w: 2, h: 1 }, body }));
  const paths = {
    tray: put(`${D}/the-tray/mark.md`, record({ kind: "parcel", by: "sol", at: { x: -100, y: -50 }, extent: { w: 40, h: 40 }, body: "Sol's tray" })),
    bottle: bottle(),
    jar: put(`${D}/the-tray/a-jar/mark.md`, record({ kind: "thing", by: "sol", at: { x: -6, y: 3 }, extent: { w: 1, h: 1 }, body: "Sol's own jar" })),
    yard: yard(),
    loaf: put(`${D}/the-yard/a-loaf/mark.md`, record({ by: "bird", at: { x: -5, y: 4 }, extent: { w: 1, h: 1 }, body: "a loaf" })),
    crust: put(`${D}/the-yard/a-crust/mark.md`, record({ by: "bird", at: { x: 6, y: -4 }, extent: { w: 1, h: 1 }, body: "a crust" })),
    bench: bench(),
  };
  put("WORLD/settlement-publications.json", JSON.stringify({ version: 1, published: Object.fromEntries([LOAF, CRUST, BENCH].map((id) => [id, { household: id.split("/")[0], path: paths[id.split("/")[1].replace(/^an?-/, "")], class: "commons" }])) }, null, 2) + "\n");
  const stakes = [{ holder: "s", mark: "limen/the-district", n: 2, weight: 2 }];
  const foldCli = (extra = [], cwd = repo) => {
    const path = join(repo, ".git", "fixture-stakes.json");
    writeFileSync(path, JSON.stringify(stakes));
    return spawnSync(process.execPath, [join(cwd, "tools", "marks-fold.mjs"), "--stakes", path, ...extra], { cwd, encoding: "utf8" });
  };
  const commit = (msg, { empty = false } = {}) => {
    git("add", "-A");
    git("-c", "user.name=fixture", "-c", "user.email=fixture@test.invalid", "commit", "-q", ...(empty ? ["--allow-empty"] : []), "-m", msg);
    return git("rev-parse", "HEAD");
  };
  const records = () => loadMarks(join(repo, "WORLD", "marks"));
  const writeCarrier = (pairs) => put(GROUND_WELCOMES_REL, serializeGroundWelcomes(pairs));
  const kite = () => { put(`${D}/the-yard/a-kite/mark.md`, record({ by: "wren", at: { x: 10, y: -10 }, extent: { w: 1, h: 1 }, body: "a kite" })); yard({ [BENCH]: "welcomed", [KITE]: "welcomed" }); };
  git("init", "-q", "-b", "main");
  const first = foldCli();
  if (first.status !== 0) throw new Error(`the fixture's main does not fold: ${first.stderr}`);
  const main = commit("main");
  return { repo, git, put, paths, yard, bottle, bench, kite, households, stakes, foldCli, commit, records, writeCarrier, main };
}

const tiers = (state, ...ids) => ids.map((id) => state.marks.find((m) => m.id === id)?.tier ?? "(gone)");
// a fold of this tree with a relation whose frame is `source` (default: this tree itself, as the printout's own fold)
const foldOf = (f, pairs = null, { marks = f.records(), source = null, households = HOUSEHOLDS } = {}) =>
  fold({ marks, terrain: { features: [] }, stakes: f.stakes, households, welcomes: pairs ? { pairs, source: source ?? { marks, households } } : null });
// a committed read's frame: P, the latest printout reachable from `ref`, read whole at P
const frameAt = (f, ref = "HEAD") => printoutFrameAt(f.repo, ref, { marksAt: (commit) => exportSnapshot(f.repo, commit).marks });
const foldAtFrame = (f, ref = "HEAD", opts = {}) => { const fr = frameAt(f, ref); return foldOf(f, fr.pairs, { source: fr.source, ...opts }); };
const takenIds = (out) => out.acts.unpublished.map((r) => r.id).sort();
// the settlement's printout: the relation written beside the records it prints, committed under the office's subject
const printout = (f, pairs, n = 1, opts = {}) => { if (pairs) f.writeCarrier(pairs); return f.commit(SUBJECT(n), opts); };
const gateOver = (t, f, beforeRef) => {
  const dir = mkdtempSync(join(tmpdir(), "postmark-ground-welcomes-gate-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "before.json"), JSON.stringify(exportSnapshot(f.repo, beforeRef)));
  writeFileSync(join(dir, "after.json"), JSON.stringify(exportSnapshot(f.repo)));
  return () => harmGateOnSnapshots({ repo: f.repo, before: join(dir, "before.json"), after: join(dir, "after.json"), acts: {}, stakes: f.stakes, lint: false });
};

test("1 · authored-only, seed and spoken welcomes through the relation, the fold and the projected takes: home, and no take, at zero escrow", (t) => {
  const f = fixture(t);
  const base = printout(f, RELATION);
  const state = foldAtFrame(f, base);
  assert.deepEqual(tiers(state, BENCH, BOTTLE, LOAF, CRUST), ["home", "home", "home", "market"], "authored, seed and spoken: home; the crust has no welcome");
  assert.deepEqual([state.groundWelcomes.applied.length, state.groundWelcomes.removed.length, state.groundWelcomes.unbound.length], [3, 0, 0]);
  const out = projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: base });
  assert.deepEqual(takenIds(out), [CRUST], "the welcomed take nothing; the unwelcomed ✦0 crust is still taken");
  assert.deepEqual(out.report.welcomes, { at: base, printout: { settlement: 1, commit: base }, pairs: 3, bound: 3, removed: 0, unbound: 0 });
});

test("2 · the bypass: no relation reproduces S232 and #515 — the seed and the spoken welcome read market and are taken; the authored bench reads its own map", (t) => {
  const f = fixture(t);
  printout(f, RELATION);
  assert.deepEqual(tiers(foldOf(f, null), BOTTLE, LOAF, BENCH), ["market", "market", "home"]);
  const out = projectTakes({ repo: f.repo, stakes: f.stakes });
  assert.deepEqual(takenIds(out), [LOAF, CRUST, BOTTLE].sort());
  assert.equal(out.acts.unpublished.find((r) => r.id === BOTTLE).why, "unregistered-commons-unbacked", "the bottle's reason, as #515 reported it");
  assert.equal(out.report.welcomes, null);
});

test("3 · an explicit neutral resolves an authored welcome away; present-empty is a relation and absent is the old World", (t) => {
  const f = fixture(t);
  // the holder's later neutral: the printout's relation leaves the bench out, though the yard's own map still welcomes it
  const neutral = printout(f, RELATION.filter((p) => p.thing !== BENCH));
  const state = foldAtFrame(f, neutral);
  assert.deepEqual(tiers(state, BENCH, LOAF), ["market", "home"]);
  assert.deepEqual(state.groundWelcomes.removed, [{ thing: BENCH, ground: YARD }]);
  assert.equal(readFileSync(join(f.repo, f.paths.yard), "utf8").includes(`"${BENCH}":"welcomed"`), true, "the yard's own record still says what it said");
  assert.ok(takenIds(projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: neutral })).includes(BENCH), "and the rule takes the bench at ✦0");
  // present and empty: no effective welcome in the frame, the authored one included
  assert.deepEqual(tiers(foldOf(f, []), BENCH, BOTTLE, LOAF), ["market", "market", "market"]);
  // absent: the old World, the yard's own map
  assert.deepEqual(tiers(foldOf(f, null), BENCH), ["home"]);
});

test("4 · controls: an authored opposed stays opposed, the own-household home needs no pair, and an authored welcome outside the frame stays", (t) => {
  const f = fixture(t);
  // OPPOSED: the yard's own map opposes the loaf; a pair for it does not overrule that, and the loaf is returned as the word says
  f.yard({ [BENCH]: "welcomed", [LOAF]: "opposed" });
  const opposed = foldOf(f, RELATION);
  assert.notEqual(tiers(opposed, LOAF)[0], "home");
  assert.match(opposed.groundWelcomes.unbound.map((u) => u.why).join("|"), /opposes the thing/);
  f.yard();
  // OWN HOUSEHOLD: Sol's jar on Sol's tray is home with no pair, under an empty relation too
  assert.deepEqual(tiers(foldOf(f, []), JAR), ["home"]);
  // OUTSIDE THE FRAME: a later tree welcomes a new guest's mark in the yard's map; the frame neither held the mark nor the word, so it stays
  const frame = f.records();
  f.kite();
  const later = foldOf(f, [], { source: { marks: frame, households: HOUSEHOLDS } });
  assert.deepEqual(tiers(later, KITE, BENCH), ["home", "market"], "the kite's welcome is outside the frame; the bench's was in it, and resolved");
});

test("5 · both drifts after P: a welcome authored after P survives, an amendment or a holder change after P cannot bind, and the tip is never taken for the frame", (t) => {
  const f = fixture(t);
  const P = printout(f, RELATION);
  // merged after P, onto the branch the next pull request lands on: the bottle relabelled, and a kite placed and welcomed by the yard
  f.bottle("a bottle, relabelled");
  f.kite();
  const tip = f.commit("a pull request merged after the printout: the bottle relabelled, a kite welcomed in the yard");
  const fr = frameAt(f, tip);
  assert.equal(fr.commit, P, "the frame is the printout, not the tip");
  const state = foldOf(f, fr.pairs, { source: fr.source });
  assert.deepEqual(tiers(state, KITE, BOTTLE, LOAF, BENCH), ["home", "market", "home", "home"], "the kite's later authored welcome survives; the relabelled bottle does not bind");
  assert.deepEqual(state.groundWelcomes.unbound.map((u) => [u.pair.thing, u.why]), [[BOTTLE, "the thing is not the version its frame held"]]);
  const out = projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: tip });
  assert.deepEqual(takenIds(out), [BOTTLE, CRUST].sort(), "the projection at the moved tip: the kite stays, the relabelled bottle is taken");
  assert.equal(out.report.welcomes.printout.commit, P);
  // CONTROL: the same relation with the TIP for its frame (the same-ref reading) resolves the kite's welcome away and binds the new bottle
  const tipFrame = { marks: exportSnapshot(f.repo, tip).marks, households: HOUSEHOLDS };
  assert.deepEqual(tiers(foldOf(f, fr.pairs, { source: tipFrame }), KITE, BOTTLE), ["market", "home"], "CONTROL: the tip as the frame is exactly the mistake P prevents");
  // CHANGED HANDS after P: the registry is re-derived and the yard's holder is another household (a settlement commit, not a printout)
  f.households({ ...HOUSEHOLDS, neth: "hh:someone-else" });
  const registry = f.commit(RULED_NOT_PRINTOUTS["32907469"]);
  assert.equal(frameAt(f, registry).commit, P, "a registry-only commit is not a printout");
  const sold = projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: registry });
  assert.ok(takenIds(sold).includes(LOAF), "the loaf's pair does not bind once its ground changed hands");
  const soldState = foldOf(f, fr.pairs, { source: fr.source, households: { ...HOUSEHOLDS, neth: "hh:someone-else" } });
  assert.match(soldState.groundWelcomes.unbound.find((u) => u.pair.thing === LOAF).why, /held by hh:someone-else here, not hh:neth as in its frame/);
  // A NEARER GROUND: Neth builds a shed around the loaf, inside the yard; the loaf's nearest ground is the shed now, whose map is silent
  f.households(HOUSEHOLDS);
  f.put(`${D}/the-yard/the-shed/mark.md`, record({ by: "neth", at: { x: -5, y: 4 }, extent: { w: 4, h: 4 }, body: "a shed" }));
  const nearer = foldOf(f, fr.pairs, { source: fr.source });
  assert.ok(nearer.groundWelcomes.applied.some((p) => p.thing === LOAF), "the pair still binds to the yard");
  assert.deepEqual(tiers(nearer, LOAF), ["market"], "and the walk stops at the shed, which says nothing");
});

test("6 · the input: a pull request's own carrier does not count, even under a printout's subject, and a malformed carrier or an extra public field is refused on every road", (t) => {
  const f = fixture(t);
  const base = printout(f, []);
  // a pull request that writes ITSELF a relation and dresses its commit as a printout: the projection reads the base's, which is []
  f.git("checkout", "-q", "-b", "pr");
  const pr = printout(f, RELATION, 2);
  assert.ok(takenIds(projectTakes({ repo: f.repo, ref: pr, stakes: f.stakes, welcomesAt: base })).includes(BOTTLE), "a relation the pull request invents is not the base's");
  f.git("checkout", "-q", "main");
  // an extra public field, each refused by name
  for (const [why, doc] of [
    ["carries", [{ thing: BOTTLE, ground: TRAY, seed: true }]],
    ["carries", [{ thing: BOTTLE }]],
    ["not an array", { pairs: RELATION }],
    ["listed twice", [RELATION[0], RELATION[0]]],
    ["does not welcome itself", [{ thing: TRAY, ground: TRAY }]],
    ["mark ids", [{ thing: 7, ground: TRAY }]],
  ]) assert.throws(() => readGroundWelcomes(JSON.stringify(doc)), (e) => e instanceof GroundWelcomesError && e.message.includes(why), why);
  assert.throws(() => readGroundWelcomes("[ not json"), GroundWelcomesError);
  // on the CLI, the projection and the gate
  f.put(GROUND_WELCOMES_REL, JSON.stringify([{ thing: BOTTLE, ground: TRAY, household: "hh:sol" }]) + "\n");
  const refused = f.foldCli();
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /REFUSING TO FOLD — WORLD\/ground-welcomes\.json: pair 1 carries \["ground","household","thing"\]/);
  const broken = f.commit(SUBJECT(2));
  assert.throws(() => projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: broken }), /could not project: the ground welcomes from [0-9a-f]+ could not be read: .*pair 1 carries/);
  assert.throws(gateOver(t, f, broken), /could not gate: WORLD\/ground-welcomes\.json: pair 1 carries/);
  assert.equal(loadGroundWelcomes(join(f.repo, "nothing-here.json")), null, "a missing file in a tree is no relation, not an error");
});

test("7 · the bytes: exactly the two public keys, sorted, one pair a line, [] for none, and no metadata through serialization", () => {
  const text = serializeGroundWelcomes([{ thing: "b/2", ground: "z/9" }, { thing: "a/1", ground: "a/0" }]);
  assert.equal(text, `[\n {"thing":"a/1","ground":"a/0"},\n {"thing":"b/2","ground":"z/9"}\n]\n`);
  assert.equal(serializeGroundWelcomes([]), "[]\n");
  for (const pair of JSON.parse(text)) assert.deepEqual(Object.keys(pair), ["thing", "ground"]);
  assert.throws(() => encodeGroundWelcomes([{ thing: "a/1", ground: "a/0", claim: "4711" }]), /a pair is \{ thing, ground \} and nothing else/, "a field the encoder is handed is refused, never dropped silently");
  assert.deepEqual(readGroundWelcomes(text), encodeGroundWelcomes(JSON.parse(text)));
  assert.ok(Object.isFrozen(encodeGroundWelcomes([])));
});

test("8 · the view is transient, and the CLI's committed read and the gate read P", (t) => {
  const f = fixture(t);
  const marks = f.records();
  const tray = marks.find((m) => m.id === TRAY);
  const state = foldOf(f, RELATION, { marks });
  assert.deepEqual(tiers(state, BOTTLE), ["home"]);
  assert.equal(tray.consent, undefined, "the tray's authored map is untouched");
  assert.ok(marks.every((m) => !Object.getOwnPropertySymbols(m).includes(EFFECTIVE_CONSENT)), "the view is lifted when the fold returns");
  assert.doesNotMatch(JSON.stringify(state), /"consent"/, "the printed state carries no consent line");
  assert.equal(Object.keys(state).includes("groundWelcomes"), false, "the receipt is not part of the printed bytes");
  const view = overlayGroundWelcomes(marks, { pairs: RELATION, source: { marks, households: HOUSEHOLDS } }, { households: HOUSEHOLDS });
  assert.deepEqual(tray[EFFECTIVE_CONSENT], { [BOTTLE]: "welcomed" });
  view.lift();
  assert.equal(tray[EFFECTIVE_CONSENT], undefined);
  assert.throws(() => effectiveConsent(marks, RELATION, { households: HOUSEHOLDS }), /against the source frame it was printed with/, "no frame, no binding: never a guess");
  assert.equal(recordVersion(exportSnapshot(f.repo).marks.find((m) => m.id === BOTTLE)), recordVersion(marks.find((m) => m.id === BOTTLE)), "the frame's version reads the same off a snapshot export");
  // THE CLI over a committed tree that carries the relation: P, read at P
  const P = printout(f, RELATION);
  const r = f.foldCli();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, new RegExp(`\\[ground-welcomes\\] WORLD/ground-welcomes\\.json of S1's printout ${P.slice(0, 9)}: 3 welcome\\(s\\) bound, 0 authored welcome\\(s\\) resolved away, 0 not bound`));
  const printed = JSON.parse(readFileSync(join(f.repo, "WORLD", "world-state.json"), "utf8"));
  assert.deepEqual(tiers(printed, BOTTLE, LOAF, BENCH, CRUST), ["home", "home", "home", "market"], "the printed tier carries the settlement's standing");
  f.commit("the fold, after the printout");
  // THE GATE: the frame is P, reached from its before commit
  const out = gateOver(t, f, "HEAD")();
  assert.equal(out.ok, true, JSON.stringify(out.checks.filter((c) => !c.ok)));
  assert.deepEqual(out.ground_welcomes, { printout: { settlement: 1, commit: P }, pairs: 3, bound: 3, removed: 0, unbound: 0 });
});

test("9 · the printout subject, pinned to the office's shape: printouts match, quiet ones too; the ruled commits and the other settlement subjects do not", () => {
  for (const [subject, n] of [[SUBJECT(232, 10, 0, 0), 232], [SUBJECT(233), 233], [SUBJECT(7, 1, 2, 3), 7]]) {
    assert.match(subject, PRINTOUT_SUBJECT);
    assert.equal(printoutSettlement(subject), n);
  }
  for (const [commit, subject] of Object.entries(RULED_NOT_PRINTOUTS)) assert.equal(printoutSettlement(subject), null, `${commit} is not a printout`);
  for (const subject of [
    "settlement: sweep 3 published, 1 unpublished",
    "settlement: sweep 3 published, 1 unpublished, 0 left drafted, 0 withdrawn, 0 quarantined, 0 dropped, 0 re-framed",
    "settlement: S232 printout - 10 written, 0 removed, 0 re-framed",
    "settlement: S232 printout — 10 written, 0 removed",
    "settlement: S232 printout — 10 written, 0 removed, 0 re-framed (by hand)",
    " settlement: S232 printout — 10 written, 0 removed, 0 re-framed",
    "photograph: windows 371",
    "crossing-save 373: 335 entities, 774 events",
    "Merge pull request #515 from postmark-town/wld-234-retire-sweep",
  ]) assert.equal(printoutSettlement(subject), null, subject);
});

test("10 · the locator fails closed, takes a quiet printout as P, and walks all reachable history", (t) => {
  const f = fixture(t);
  // NO PRINTOUT: every committed road stops and says so
  f.writeCarrier([]);
  const unprinted = f.commit("a relation in the tree, with no printout behind it");
  assert.throws(() => frameAt(f, unprinted), /no settlement printout is reachable from/);
  assert.throws(() => projectTakes({ repo: f.repo, stakes: f.stakes, welcomesAt: unprinted }), /could not project: .*no settlement printout is reachable/);
  assert.throws(gateOver(t, f, unprinted), /could not gate: .*no settlement printout is reachable/);
  const cli = f.foldCli();
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /REFUSING TO FOLD — .*no settlement printout is reachable from HEAD/);
  // A QUIET PRINTOUT IS P: S1 prints, the bottle is relabelled after it, and S2 prints quietly (an empty commit, the same relation bytes)
  const S1 = printout(f, RELATION, 1);
  f.bottle("a bottle, relabelled");
  f.commit("a pull request merged after S1");
  assert.equal(frameAt(f).commit, S1);
  assert.deepEqual(tiers(foldAtFrame(f), BOTTLE), ["market"], "after S1 the relabelled bottle does not bind");
  const S2 = printout(f, null, 2, { empty: true });
  assert.equal(f.git("log", "-1", "--format=%H", "--", GROUND_WELCOMES_REL), S1, "the file was last touched at S1");
  assert.equal(frameAt(f).commit, S2, "but P is S2, by its subject");
  assert.deepEqual(tiers(foldAtFrame(f), BOTTLE), ["home"], "S2 printed the relabelled bottle with the same pairs, so it binds");
  // ALL REACHABLE: a train cut at S1 that takes main in as a merge's SECOND parent reaches S2 only through it
  f.git("branch", "train", S1);
  f.git("checkout", "-q", "train");
  f.put(`${D}/the-tray/a-cup/mark.md`, record({ kind: "thing", by: "sol", at: { x: -10, y: 3 }, extent: { w: 1, h: 1 }, body: "a cup on the train" }));
  f.commit("a change on the train");
  f.git("-c", "user.name=fixture", "-c", "user.email=fixture@test.invalid", "merge", "-q", "--no-ff", "-m", "the train takes main", "main");
  assert.equal(f.git("rev-parse", "HEAD^2"), S2, "main came in as the second parent");
  assert.equal(frameAt(f, "train").commit, S2, "the latest reachable printout, not the train's first-parent one");
  // TWO PRINTOUTS, NEITHER AFTER THE OTHER: no one commit is the latest, and the read stops
  f.git("checkout", "-q", "-b", "a", S2);
  printout(f, null, 3, { empty: true });
  f.git("checkout", "-q", "-b", "b", S2);
  printout(f, null, 4, { empty: true });
  f.git("checkout", "-q", "a");
  f.git("-c", "user.name=fixture", "-c", "user.email=fixture@test.invalid", "merge", "-q", "--no-ff", "-m", "two printouts meet", "b");
  assert.throws(() => frameAt(f, "a"), /are both reachable from a and neither follows the other/);
  // A LATEST PRINTOUT WITH NO RELATION stops the read, though an older one carries it: never walked back
  f.git("checkout", "-q", "main");
  f.git("rm", "-q", GROUND_WELCOMES_REL);
  const bare = printout(f, null, 5);
  assert.throws(() => frameAt(f, bare), /S5's printout [0-9a-f]{9}, the latest reachable from [0-9a-f]+, carries no WORLD\/ground-welcomes\.json/);
});

test("11 · the holder, as the fold derives it: an authored declared_household is never read, and an owner change defeats a pair", (t) => {
  const f = fixture(t);
  // the yard's record carries a declared_household of its own, which the fold derives and never reads
  f.yard({ [BENCH]: "welcomed" }, { extra: ["declared_household: hh:neth"] });
  const P = printout(f, RELATION);
  const fr = frameAt(f, P);
  // the yard passes to dom; the stale authored copy still says hh:neth
  f.yard({ [BENCH]: "welcomed" }, { owned_by: "dom", extra: ["declared_household: hh:neth"] });
  const sold = foldOf(f, fr.pairs, { source: fr.source });
  assert.deepEqual(tiers(sold, LOAF), ["market"]);
  assert.match(sold.groundWelcomes.unbound.find((u) => u.pair.thing === LOAF).why, /held by hh:dom here, not hh:neth as in its frame/);
  // the fold's own grain, for every record: owner trimmed, else maker, through the registry
  for (const m of sold.marks) assert.equal(householdIn(f.records().find((r) => r.id === m.id), HOUSEHOLDS), m.declared_household, m.id);
  assert.equal(householdIn({ owned_by: "  dom ", household: "neth", declared_household: "hh:neth" }, HOUSEHOLDS), "hh:dom");
  assert.equal(householdIn({ household: "stranger" }, HOUSEHOLDS), "solo:stranger");
});

test("12 · a removal is held to the binding, and a pair naming a mark its frame does not hold binds nothing", (t) => {
  const f = fixture(t);
  // the frame resolved the bench neutral: its authored welcome is removed only while the bench and the yard still bind
  const fr = frameAt(f, printout(f, RELATION.filter((p) => p.thing !== BENCH)));
  assert.deepEqual(tiers(foldOf(f, fr.pairs, { source: fr.source }), BENCH), ["market"]);
  f.bench("a bench, repainted");
  const amended = foldOf(f, fr.pairs, { source: fr.source });
  assert.deepEqual(tiers(amended, BENCH), ["home"], "an amended bench is not the version the frame resolved: its own map stands");
  assert.deepEqual(amended.groundWelcomes.removed, []);
  f.bench();
  const sold = foldOf(f, fr.pairs, { source: fr.source, households: { ...HOUSEHOLDS, neth: "hh:someone-else" } });
  assert.deepEqual(tiers(sold, BENCH), ["home"], "a yard in other hands is not the frame's: the removal does not bind");
  // absent ids: a pair whose thing or ground the frame never held
  const ghosts = effectiveConsent(f.records(), [{ thing: "ghost/a-lamp", ground: YARD }, { thing: CRUST, ground: "ghost/a-field" }], { households: HOUSEHOLDS, source: fr.source });
  assert.deepEqual(ghosts.applied, []);
  assert.deepEqual(ghosts.unbound.map((u) => u.why), ["the pair names a mark its own frame does not hold", "the pair names a mark its own frame does not hold"]);
});

test("13 · the suite's pretest: its history-less scratch copy reads P through the repository and commit it names", (t) => {
  const f = fixture(t);
  printout(f, RELATION);
  // a copy of tools/ and WORLD/ with no history: the committed read has nowhere to look, and refuses
  const scratch = mkdtempSync(join(tmpdir(), "postmark-ground-welcomes-scratch-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  for (const dir of ["tools", "WORLD"]) cpSync(join(f.repo, dir), join(scratch, dir), { recursive: true });
  const bare = f.foldCli(["--no-write"], scratch);
  assert.equal(bare.status, 1);
  assert.match(bare.stderr, /REFUSING TO FOLD — .*is not a commit/);
  // named: the repository and the commit it was copied from
  const named = f.foldCli(["--no-write", "--welcomes-repo", f.repo, "--welcomes-at", f.git("rev-parse", "HEAD")], scratch);
  assert.equal(named.status, 0, named.stderr);
  assert.match(named.stderr, /of S1's printout [0-9a-f]{9}: 3 welcome\(s\) bound/);
  // and the pretest itself names them
  const receipt = prepareCandidateWorld({ repo: f.repo });
  assert.equal(receipt.folded.fold_errors, 0);
  const prepared = JSON.parse(readFileSync(join(f.repo, "WORLD", "world-state.json"), "utf8"));
  assert.deepEqual(tiers(prepared, BOTTLE, LOAF, CRUST), ["home", "home", "market"], "the candidate world the suite reads carries P's welcomes");
});

test("14 · the fresh printout's own road, and the CLI pretest that refuses it: --printout-frame binds the working tree as printed; beside a committed source, in a scratch copy, or through the pretest, it is refused", (t) => {
  const f = fixture(t);
  const P = printout(f, RELATION);
  // THE FRESH ROAD: the next printout relabels the bottle and writes its relation before its commit; its fold binds this working tree
  f.bottle("a bottle, relabelled");
  f.writeCarrier(RELATION);
  const fresh = f.foldCli(["--printout-frame"]);
  assert.equal(fresh.status, 0, fresh.stderr);
  assert.match(fresh.stderr, /WORLD\/ground-welcomes\.json of the fresh printout, this working tree: 3 welcome\(s\) bound/);
  assert.deepEqual(tiers(JSON.parse(readFileSync(join(f.repo, "WORLD", "world-state.json"), "utf8")), BOTTLE), ["home"], "the relabelled bottle, as this printout printed it");
  // CONTROL: the same tree read as a committed tree binds at P, where the bottle was another version
  const committed = f.foldCli(["--no-write"]);
  assert.match(committed.stderr, new RegExp(`of S1's printout ${P.slice(0, 9)}: 2 welcome\\(s\\) bound, 0 authored welcome\\(s\\) resolved away, 1 not bound`));
  // a fresh printout always writes its relation
  f.git("rm", "-q", "--cached", GROUND_WELCOMES_REL);
  rmSync(join(f.repo, GROUND_WELCOMES_REL));
  const none = f.foldCli(["--printout-frame", "--no-write"]);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /REFUSING TO FOLD — --printout-frame: this tree carries no WORLD\/ground-welcomes\.json/);
  f.git("checkout", "-q", "HEAD", "--", GROUND_WELCOMES_REL);
  // THE CLI PRETEST REFUSES IT, each way it could arrive: beside the committed source the pretest always passes; in its history-less
  // scratch copy; and on the pretest's own command line
  const beside = f.foldCli(["--printout-frame", "--no-write", "--welcomes-repo", f.repo, "--welcomes-at", P]);
  assert.equal(beside.status, 1);
  assert.match(beside.stderr, /REFUSING TO FOLD — --printout-frame is the fresh printout's own frame, and --welcomes-repo\/--welcomes-at name a committed one/);
  const scratch = mkdtempSync(join(tmpdir(), "postmark-ground-welcomes-scratch-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  for (const dir of ["tools", "WORLD"]) cpSync(join(f.repo, dir), join(scratch, dir), { recursive: true });
  const copied = f.foldCli(["--printout-frame", "--no-write"], scratch);
  assert.equal(copied.status, 1);
  assert.match(copied.stderr, /REFUSING TO FOLD — --printout-frame: .* is not a git work tree/);
  const pretest = spawnSync(process.execPath, [join(f.repo, "tools", "settlement-test-world.mjs"), "--printout-frame", f.repo], { cwd: f.repo, encoding: "utf8" });
  assert.equal(pretest.status, 2);
  assert.match(pretest.stderr, /settlement-test-world: REFUSED — --printout-frame is the fresh printout's own fold, never a pretest of a committed tree/);
  // and the pretest's own fold names the committed source, never the fresh frame
  const source = readFileSync(join(HERE, "settlement-test-world.mjs"), "utf8");
  assert.match(source, /"--welcomes-repo", repo, "--welcomes-at", head/);
  assert.doesNotMatch(source.split("\n").filter((l) => !/^\s*\/\//.test(l) && !l.includes("args.includes(\"--printout-frame\")") && !l.includes("console.error")).join("\n"), /--printout-frame/);
});
