// canon-review.test.mjs — WLD-159: a PR touching canon waits for Darko's look, recorded as an approval at its head (his, or Wright's recording it).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { arrivalOf, arrivalVerdict, canonVerdict, changedPaths, isCanon, listCheck, settledList } from "./canon-review.mjs";

const HEAD = "2d98c3be".padEnd(40, "0");
const OLD = "1111aaaa".padEnd(40, "0");
const RESIDENT_CLASS = "WORLD/marks/let-there-be-light/the-town-centre/the-keeping-works/postmark-node/entity/resident/mark.md";
const SKETCH = "WORLD/marks/let-there-be-light/the-harbor-reach/the-long-run-harbor/some-household/a-lantern/mark.md";
const review = (login, state, commit_id = HEAD, at = "2026-11-05T10:00:00Z") => ({ user: { login }, state, commit_id, submitted_at: at });

test("what counts as canon: the postmark-node class tree and the gate's own files", () => {
  assert.equal(isCanon(RESIDENT_CLASS), true);
  assert.equal(isCanon("WORLD/marks/x/postmark-node/predicate/appearance/mark.md"), true);
  assert.equal(isCanon(".github/workflows/lane.yml"), true);
  assert.equal(isCanon(".github/workflows/canon-review.yml"), true);
  assert.equal(isCanon("tools/canon-review.mjs"), true);
  assert.equal(isCanon(SKETCH), false);
  assert.equal(isCanon("NOTES/keeminlee.md"), false);
  assert.equal(isCanon("tools/marks-fold.mjs"), false);
});

test("World#366's shape: a class grant with no approval from Darko or Wright is held, and the reason names the file", () => {
  const v = canonVerdict([RESIDENT_CLASS], [review("bevel-starforge[bot]", "APPROVED"), review("truey-starforge[bot]", "APPROVED")], HEAD);
  assert.equal(v.ok, false);
  assert.equal(v.why, `This pull request changes a page that needs Darko's or Wright's approval: ${RESIDENT_CLASS}. One of them reads its last commit, approves it and runs this check again.`);
  const many = canonVerdict(Array.from({ length: 7 }, (_, i) => `LOGOS/page-${i}.md`), [], HEAD).why;
  assert.match(many, /changes pages that need Darko's or Wright's approval: LOGOS\/page-0\.md, .*LOGOS\/page-4\.md, and 2 more\. One of them/);
});

test("Darko's approval at the head lets it pass", () => {
  assert.equal(canonVerdict([RESIDENT_CLASS], [review("keeminlee", "APPROVED")], HEAD).ok, true);
  assert.equal(canonVerdict([RESIDENT_CLASS], [review("KeeminLee", "APPROVED")], HEAD).ok, true);
});

test("Wright's approval at the head records Darko's look and passes; at an older head it doesn't", () => {
  assert.equal(canonVerdict([RESIDENT_CLASS], [review("wright-starforge", "APPROVED")], HEAD).ok, true);
  const v = canonVerdict([RESIDENT_CLASS], [review("wright-starforge", "APPROVED", OLD)], HEAD);
  assert.equal(v.ok, false);
  assert.match(v.why, /The approval by wright-starforge is of an earlier commit, 1111aaaa; the last one is 2d98c3be\./);
});

test("a lead's or another app's approval never counts", () => {
  assert.equal(canonVerdict([RESIDENT_CLASS], [review("bevel-starforge[bot]", "APPROVED"), review("rivet-starforge[bot]", "APPROVED"), review("jetto-starforge[bot]", "APPROVED")], HEAD).ok, false);
});

test("an approval of an older head doesn't count, and says so", () => {
  const v = canonVerdict([RESIDENT_CLASS], [review("keeminlee", "APPROVED", OLD)], HEAD);
  assert.equal(v.ok, false);
  assert.match(v.why, /The approval by keeminlee is of an earlier commit, 1111aaaa; the last one is 2d98c3be\./);
});

test("only an approver's latest decision counts; a comment doesn't replace it", () => {
  const files = [RESIDENT_CLASS];
  assert.equal(canonVerdict(files, [review("keeminlee", "APPROVED", HEAD, "2026-11-05T10:00:00Z"), review("keeminlee", "CHANGES_REQUESTED", HEAD, "2026-11-05T11:00:00Z")], HEAD).ok, false);
  assert.equal(canonVerdict(files, [review("keeminlee", "CHANGES_REQUESTED", HEAD, "2026-11-05T10:00:00Z"), review("keeminlee", "APPROVED", HEAD, "2026-11-05T11:00:00Z")], HEAD).ok, true);
  assert.equal(canonVerdict(files, [review("keeminlee", "APPROVED", HEAD, "2026-11-05T10:00:00Z"), review("keeminlee", "COMMENTED", HEAD, "2026-11-05T11:00:00Z")], HEAD).ok, true);
  assert.equal(canonVerdict(files, [review("keeminlee", "APPROVED", HEAD, "2026-11-05T10:00:00Z"), review("keeminlee", "DISMISSED", HEAD, "2026-11-05T11:00:00Z")], HEAD).ok, false);
});

test("a PR with no canon passes at once (residents' sketches, tools, notes)", () => {
  assert.equal(canonVerdict([SKETCH, "NOTES/keeminlee.md"], [], HEAD).ok, true);
  assert.equal(canonVerdict(["tools/marks-fold.mjs"], [], HEAD).ok, true);
});

test("weakening the gate needs the same review", () => {
  assert.equal(canonVerdict([".github/workflows/lane.yml"], [review("bevel-starforge[bot]", "APPROVED")], HEAD).ok, false);
  assert.equal(canonVerdict(["tools/canon-review.mjs"], [review("keeminlee", "APPROVED")], HEAD).ok, true);
});

test("STAR-144: a rename counts for both its paths, so a move into or out of canon (or of the gate's own files) is held", () => {
  const OUTSIDE = "WORLD/marks/let-there-be-light/the-harbor-reach/some-household/a-moved-class/mark.md";
  // GitHub's pull-request file objects: a rename carries its old path as previous_filename
  const outOfCanon = [{ filename: OUTSIDE, status: "renamed", previous_filename: RESIDENT_CLASS }];
  const intoCanon = [{ filename: RESIDENT_CLASS, status: "renamed", previous_filename: OUTSIDE }];
  const gateMoved = [{ filename: "tools/canon-review-old.mjs", status: "renamed", previous_filename: "tools/canon-review.mjs" }];
  assert.deepEqual(changedPaths(outOfCanon), [OUTSIDE, RESIDENT_CLASS], "both the new path and the old");
  assert.equal(canonVerdict(changedPaths(outOfCanon), [], HEAD).ok, false, "a move OUT of canon is held");
  assert.match(canonVerdict(changedPaths(outOfCanon), [], HEAD).why, /entity\/resident\/mark\.md/, "and the reason names the canon path it left");
  assert.equal(canonVerdict(changedPaths(intoCanon), [], HEAD).ok, false, "a move INTO canon is held");
  assert.equal(canonVerdict(changedPaths(gateMoved), [], HEAD).ok, false, "moving the gate's own file away is held");
  assert.equal(canonVerdict(changedPaths(outOfCanon), [review("keeminlee", "APPROVED")], HEAD).ok, true, "Darko's look at the head still lets it pass");
  // a plain edit (no previous_filename) is unchanged
  assert.deepEqual(changedPaths([{ filename: SKETCH, status: "modified" }]), [SKETCH]);
  assert.equal(canonVerdict(changedPaths([{ filename: SKETCH, status: "modified" }]), [], HEAD).ok, true);
});

test("CORE-405: the World's law pages count as canon, and only an approval at the last commit lets one merge", () => {
  const LAW = "LOGOS/edit-law.md";
  for (const p of [LAW, "LOGOS/INDEX.md", "LOGOS/graph/any-page.md"]) assert.equal(isCanon(p), true, p);
  for (const p of ["docs/LOGOS/edit-law.md", "LOGOS.md", "tools/logos-graph.mjs"]) assert.equal(isCanon(p), false, `${p} is not a law page`);
  const none = canonVerdict([LAW, "tools/marks-fold.mjs"], [], HEAD);
  assert.equal(none.ok, false);
  assert.match(none.why, /approval: LOGOS\/edit-law\.md\. One of them/, "the reason names the page");
  assert.equal(canonVerdict([LAW], [review("wright-starforge", "APPROVED", OLD)], HEAD).ok, false, "an approval of an older commit doesn't count");
  assert.equal(canonVerdict([LAW], [review("bevel-starforge[bot]", "APPROVED")], HEAD).ok, false, "a lead's doesn't either");
  assert.equal(canonVerdict([LAW], [review("wright-starforge", "APPROVED")], HEAD).ok, true);
  assert.equal(canonVerdict([LAW], [review("keeminlee", "APPROVED")], HEAD).ok, true);
  assert.equal(canonVerdict(changedPaths([{ filename: "docs/old-law.md", status: "renamed", previous_filename: LAW }]), [], HEAD).ok, false, "a law page can't be moved away unseen");
});

// ── the script itself, run as the workflow runs it, with GitHub's answers invented ──
/** Runs tools/canon-review.mjs with `gh api` answered from `github`: { files, pr, reviews, activity, events }, each an array of successive answers. */
function runCheck(github, headSha = HEAD) {
  const dir = mkdtempSync(join(tmpdir(), "canon-review-"));
  try {
    const preload = join(dir, "gh.mjs");
    writeFileSync(preload, `import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
const github = ${JSON.stringify(github)}, asked = {};
cp.execFileSync = (cmd, args) => {
  const path = args.at(-1), kind = /\\/files\\?/.test(path) ? "files" : /\\/reviews\\?/.test(path) ? "reviews" : /\\/pulls\\/7$/.test(path) ? "pr"
    : path === "repos/town/world/issues/7/events?per_page=100" ? "events" : path === "repos/town/world/activity?ref=refs%2Fheads%2Fa-branch&per_page=100" ? "activity" : null;
  if (cmd !== "gh" || !kind) throw new Error("an unexpected call: " + cmd + " " + args.join(" "));
  const answers = github[kind], n = asked[kind] = (asked[kind] ?? 0) + 1;
  const answer = answers[Math.min(n, answers.length) - 1];
  if (answer === "refused") throw new Error("gh: Resource not accessible by integration (HTTP 403)");
  return JSON.stringify(args.includes("--slurp") ? [answer] : answer);
};
syncBuiltinESMExports();
`);
    const r = spawnSync(process.execPath, ["--import", pathToFileURL(preload).href, join(dirname(fileURLToPath(import.meta.url)), "canon-review.mjs")],
      { encoding: "utf8", env: { ...process.env, REPO: "town/world", PR: "7", HEAD_SHA: headSha, CANON_REVIEW_WAIT_MS: "0" } });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const listedFor = (sha, status, ...names) => names.map((filename) => ({ filename, status, contents_url: `https://api.github.com/repos/town/world/contents/${encodeURIComponent(filename)}?ref=${sha}` }));
const files = (...names) => listedFor(HEAD, "modified", ...names);
const prAt = (sha, changed_files) => ({ head: { sha, ref: "a-branch", repo: { full_name: "town/world" } }, changed_files });
const arrived = (after, timestamp) => ({ after, timestamp, activity_type: "push" });
const BEFORE = [arrived(HEAD, "2026-11-05T09:00:00Z")]; // an hour before review()'s own time

test("CORE-405: a pull request whose files GitHub doesn't list in full waits for an approval at its last commit, and says what to do", () => {
  const some = files(SKETCH, "NOTES/keeminlee.md");
  assert.deepEqual(listCheck(some, prAt(HEAD, 2), HEAD), { changed: 2, unlisted: 0, unmarked: false });
  assert.deepEqual(listCheck(some, prAt(HEAD, 5403), HEAD), { changed: 5403, unlisted: 5401, unmarked: false });
  assert.throws(() => listCheck(some, { head: { sha: HEAD } }, HEAD), /how many files/, "no count is never read as a whole list");

  const held = runCheck({ files: [some], pr: [prAt(HEAD, 5403)], reviews: [[]] });
  assert.equal(held.code, 1, held.out);
  // the words a person reads: what's wrong, then who does what next
  assert.ok(held.out.includes("held: This pull request changes 5,403 files and GitHub lists only 2 of them, so this check can't see whether it changes one of the World's law pages or class marks. Darko or Wright reads it, approves its last commit and runs this check again; splitting it into smaller pull requests works too."), held.out);
  const older = runCheck({ files: [some], pr: [prAt(HEAD, 5403)], reviews: [[review("wright-starforge", "APPROVED", OLD)]] });
  assert.equal(older.code, 1, "an approval of an older commit doesn't let it through");
  const approved = runCheck({ files: [some], pr: [prAt(HEAD, 5403)], reviews: [[review("wright-starforge", "APPROVED")]], activity: [BEFORE] });
  assert.equal(approved.code, 0, approved.out);
  // with a canon page among the listed ones, the reason names both
  const both = runCheck({ files: [files("LOGOS/edit-law.md")], pr: [prAt(HEAD, 3001)], reviews: [[]] });
  assert.match(both.out, /approval: LOGOS\/edit-law\.md\. One of them .* again\. This pull request changes 3,001 files and GitHub lists only 1 of them/);
});

test("CORE-405: ordinary pull requests pass as before: a resident's, and a train that takes main with every file listed", () => {
  const resident = runCheck({ files: [files(SKETCH)], pr: [prAt(HEAD, 1)], reviews: [[]] });
  assert.equal(resident.code, 0, resident.out);
  assert.match(resident.out, /ok: no canon in this PR/);
  const train = files(...Array.from({ length: 2518 }, (_, i) => `STATE/log/${i}.md`));
  assert.equal(runCheck({ files: [train], pr: [prAt(HEAD, 2518)], reviews: [[]] }).code, 0);
});

test("CORE-405: the list has to be of the commit judged: a moved pull request holds, and GitHub's late answer after a push doesn't", async () => {
  const moved = runCheck({ files: [files(SKETCH)], pr: [prAt(OLD, 1)], reviews: [[]] });
  assert.equal(moved.code, 1, moved.out);
  assert.ok(moved.out.includes("held: A new commit reached this pull request while this check was still reading the one before. The new commit gets its own check, and that one counts, so nobody needs to do anything here, unless 2d98c3be is still the last commit. Then GitHub was slow to answer, and running this check again settles it.\n"), moved.out);
  // the first answers are still the commit before; the next ones are right
  const late = runCheck({ files: [files(SKETCH, "NOTES/a.md"), files(SKETCH)], pr: [prAt(OLD, 2), prAt(OLD, 2), prAt(HEAD, 3), prAt(HEAD, 3), prAt(HEAD, 1)], reviews: [[]] });
  assert.equal(late.code, 0, late.out);
  let reads = 0;
  await settledList(() => { reads++; return { listed: files(SKETCH), pr: prAt(HEAD, 9) }; }, HEAD, { waitMs: 0 });
  assert.equal(reads, 4, "it stops after four reads");
});

test("CORE-405: files are counted by name, so one listed twice doesn't stand in for one that's missing", () => {
  const held = runCheck({ files: [files(SKETCH, SKETCH)], pr: [prAt(HEAD, 2)], reviews: [[]] });
  assert.equal(held.code, 1, held.out);
  assert.match(held.out, /changes 2 files and GitHub lists only 1 of them/);
});

test("CORE-405: no files at all isn't believed at the first read, and an empty pull request still passes", async () => {
  const late = runCheck({ files: [[], files("LOGOS/an-invented-page.md")], pr: [prAt(HEAD, 0), prAt(HEAD, 0), prAt(HEAD, 1)], reviews: [[]] });
  assert.equal(late.code, 1, late.out);
  assert.match(late.out, /approval: LOGOS\/an-invented-page\.md\./);
  let reads = 0;
  assert.deepEqual(await settledList(() => { reads++; return { listed: [], pr: prAt(HEAD, 0) }; }, HEAD, { waitMs: 0 }), { listed: [], changed: 0, unlisted: 0, unmarked: false });
  assert.equal(reads, 4);
  assert.equal(runCheck({ files: [[]], pr: [prAt(HEAD, 0)], reviews: [[]] }).code, 0);
});

test("CORE-405: a list read while the branch was at another commit is read again, though the branch is back after it", () => {
  const law = files("LOGOS/an-invented-page.md");
  const back = runCheck({ files: [files(SKETCH), law], pr: [prAt(OLD, 1), prAt(HEAD, 1)], reviews: [[]] });
  assert.match(back.out, /held: .*approval: LOGOS\/an-invented-page\.md\./, "the read before the list notices it");
});

test("CORE-405: the list names its own commit, so leaving and coming back between the two reads is noticed", () => {
  const law = files("LOGOS/an-invented-page.md");
  const away = runCheck({ files: [listedFor(OLD, "modified", SKETCH), law], pr: [prAt(HEAD, 1)], reviews: [[]] });
  assert.match(away.out, /held: .*approval: LOGOS\/an-invented-page\.md\./);
  assert.equal(runCheck({ files: [listedFor(HEAD, "added", SKETCH)], pr: [prAt(HEAD, 1)], reviews: [[]] }).code, 0);
  assert.equal(runCheck({ files: [listedFor(OLD, "removed", SKETCH)], pr: [prAt(HEAD, 1)], reviews: [[]] }).code, 0, "a removed file's link names the commit it was removed from");
});

test("CORE-405: when GitHub's list isn't marked as the last commit's, the check holds and says so, never that a newer commit came", () => {
  const says = "held: GitHub's list of this pull request's files doesn't say that it's of the last commit, so this check can't rely on it. Running this check again may settle it. If not, Darko or Wright reads the pull request, approves its last commit and runs this check again. If every pull request is held for this, GitHub has changed its answers and this check needs updating: tell Wright.";
  const [file] = files(SKETCH), { contents_url, ...noLink } = file;
  const forms = { "left out": noLink, "without the commit": { ...file, contents_url: contents_url.split("?")[0] }, "a branch's name": { ...file, contents_url: contents_url.replace(HEAD, "a-branch") },
    "a short commit": { ...file, contents_url: contents_url.replace(HEAD, HEAD.slice(0, 8)) }, "another commit": listedFor(OLD, "modified", SKETCH)[0] };
  for (const [form, one] of Object.entries(forms)) {
    const held = runCheck({ files: [[one]], pr: [prAt(HEAD, 1)], reviews: [[]] });
    assert.equal(held.code, 1, form);
    assert.ok(held.out.includes(says), `${form}: ${held.out}`);
    assert.doesNotMatch(held.out, /A new commit reached/, form);
  }
  assert.equal(runCheck({ files: [[...files("NOTES/a.md"), noLink]], pr: [prAt(HEAD, 2)], reviews: [[]] }).code, 1, "one file without it is enough");
  assert.equal(runCheck({ files: [[noLink]], pr: [prAt(HEAD, 1)], reviews: [[review("wright-starforge", "APPROVED")]], activity: [BEFORE] }).code, 0, "an approval of the last commit still lets it through");
  // said beside the other reasons, never instead of them
  assert.match(runCheck({ files: [[{ ...noLink, filename: "LOGOS/an-invented-page.md" }]], pr: [prAt(HEAD, 1)], reviews: [[]] }).out, /approval: LOGOS\/an-invented-page\.md\. .* GitHub's list of this pull request's files/);
  assert.match(runCheck({ files: [[noLink]], pr: [prAt(HEAD, 9)], reviews: [[]] }).out, /lists only 1 of them.* GitHub's list of this pull request's files/);
});

test("CORE-405: an approval counts only when it was given after its commit arrived, by GitHub's own record", () => {
  const law = { files: [files("LOGOS/an-invented-page.md")], pr: [prAt(HEAD, 1)] };
  const at = (when) => [[review("wright-starforge", "APPROVED", HEAD, when)]];
  const check = (reviews, activity) => runCheck({ ...law, reviews, activity: [activity] });
  const log = [arrived(HEAD, "2026-12-29T12:59:26Z"), arrived(OLD, "2026-12-24T08:27:53Z")];

  assert.equal(check(at("2026-12-29T13:18:46Z"), log).code, 0, "given after the commit arrived");
  for (const [when, why] of [["2026-12-24T15:18:22Z", "carried over from the commit before"], ["2026-12-29T12:59:26Z", "in the same second"]]) {
    const held = check(at(when), log);
    assert.equal(held.code, 1, why);
    assert.ok(held.out.includes("held: The approval on this pull request was given before its last commit arrived, so it doesn't cover what is here now. Darko or Wright reads the last commit, approves it and runs this check again."), held.out);
  }
  // carried over, and then given anew: the new one counts, whoever's the old one was
  const both = [[review("wright-starforge", "APPROVED", HEAD, "2026-12-24T15:18:22Z"), review("keeminlee", "APPROVED", HEAD, "2026-12-29T13:18:46Z")]];
  assert.equal(check(both, log).code, 0);
  assert.equal(check([[...both[0]].reverse()], log).code, 0, "in whatever order GitHub lists them");
  // pushed back to a commit that was there before: its latest arrival is the one that counts
  assert.equal(arrivalOf([arrived(HEAD, "2026-12-29T15:00:00Z"), arrived(OLD, "2026-12-29T14:00:00Z"), arrived(HEAD, "2026-12-29T12:00:00Z")], HEAD), "2026-12-29T15:00:00Z");
});

test("CORE-405: the newest approval of the last commit is the one judged, also when somebody approves twice", () => {
  const law = { files: [files("LOGOS/an-invented-page.md")], pr: [prAt(HEAD, 1)], activity: [[arrived(HEAD, "2026-12-29T12:00:00Z")]] };
  for (const [first, second] of [["keeminlee", "wright-starforge"], ["wright-starforge", "keeminlee"]]) {
    // the second one's approval is carried over to the new commit, and then the first one approves that commit
    const carried = review(second, "APPROVED", HEAD, "2026-12-29T11:00:00Z"), anew = review(first, "APPROVED", HEAD, "2026-12-29T13:00:00Z");
    for (const [state, sha] of [["APPROVED", OLD], ["APPROVED", HEAD], ["CHANGES_REQUESTED", OLD], ["DISMISSED", OLD]]) {
      const r = runCheck({ ...law, reviews: [[review(first, state, sha, "2026-12-29T10:00:00Z"), carried, anew]] });
      assert.equal(r.code, 0, `${first}: ${state} of ${sha.slice(0, 4)}, then ${second} carried over, then ${first} anew: ${r.out}`);
    }
  }
});

test("CORE-405: a log GitHub won't give is no record, never a program error", () => {
  const law = { files: [files("LOGOS/an-invented-page.md")], pr: [prAt(HEAD, 1)], reviews: [[review("keeminlee", "APPROVED")]] };
  const refused = runCheck({ ...law, activity: ["refused"] });
  assert.equal(refused.code, 1, refused.out);
  assert.match(refused.out, /held: GitHub has no record of when this pull request's last commit arrived/);
  assert.match(refused.out, /couldn't be read: .*403/, "the run's log says why");
  assert.doesNotMatch(refused.out, /\n\s+at /, "no program error");
  assert.equal(runCheck({ ...law, activity: ["refused", BEFORE] }).code, 0, "a refusal that passes is read again");
});

test("CORE-405: with no record of the arrival the check holds, and says what will help", () => {
  const law = { files: [files("LOGOS/an-invented-page.md")], pr: [prAt(HEAD, 1)], reviews: [[review("keeminlee", "APPROVED")]] };
  for (const activity of [[], [arrived(OLD, "2026-11-05T09:00:00Z")]]) {
    const held = runCheck({ ...law, activity: [activity] });
    assert.equal(held.code, 1, held.out);
    assert.ok(held.out.includes("held: GitHub has no record of when this pull request's last commit arrived, so this check can't tell whether the approval came after it. Whoever opened it merges main, or whichever branch it goes into, into its own branch, and then Darko or Wright approves the new last commit and runs this check again. If the fork it came from is gone, a new pull request takes its place."), held.out);
  }
  assert.equal(runCheck({ ...law, activity: [[], BEFORE] }).code, 0, "a record that comes a moment later is read");
  assert.equal(runCheck({ ...law, pr: [{ head: { sha: HEAD, ref: "a-branch", repo: null }, changed_files: 1 }], activity: [BEFORE] }).code, 1, "a fork that is gone has no record");
  assert.equal(arrivalVerdict({ ok: true, why: "", approvedAt: "2026-11-05T10:00:00Z" }, "not a time").ok, false);
});

test("CORE-405: an older arrival of the same commit isn't believed while the log is a moment behind", () => {
  // the branch went from HEAD to OLD, OLD was approved, and the branch went back to HEAD with the approval carried over
  const first = arrived(HEAD, "2026-12-29T12:00:00Z"), away = arrived(OLD, "2026-12-29T13:00:00Z"), back = arrived(HEAD, "2026-12-29T15:00:00Z");
  const law = { files: [files("LOGOS/an-invented-page.md")], pr: [prAt(HEAD, 1)] };
  const at = (when) => [[review("wright-starforge", "APPROVED", HEAD, when)]];
  for (const order of [(l) => l, (l) => [...l].reverse()]) {
    const behind = order([away, first]), full = order([back, away, first]);
    assert.equal(arrivalOf(behind, HEAD), null);
    assert.equal(arrivalOf(full, HEAD), back.timestamp, "in whatever order the log comes");
    const held = runCheck({ ...law, reviews: at("2026-12-29T14:00:00Z"), activity: [behind, full] });
    assert.equal(held.code, 1, held.out);
    assert.match(held.out, /held: The approval on this pull request was given before its last commit arrived/);
    assert.equal(runCheck({ ...law, reviews: at("2026-12-29T16:00:00Z"), activity: [behind, full] }).code, 0, "approved after it came back");
    assert.match(runCheck({ ...law, reviews: at("2026-12-29T14:00:00Z"), activity: [behind] }).out, /held: GitHub has no record/, "a log that stays behind is no record");
  }
  assert.equal(arrivalOf([first, { ...away, timestamp: "not a time" }], HEAD), null, "an entry without a time can't be placed, so the log isn't believed");
});

const D = "keeminlee", W = "wright-starforge", clock = (hour) => `2026-12-29T${hour}:00:00Z`;
const lawPage = { files: [files("LOGOS/an-invented-page.md")], pr: [prAt(HEAD, 1)], activity: [[arrived(HEAD, clock("09"))]] };
const NO_DARKO = "held: Darko asked for changes on this pull request, so it waits. Once they're made, Darko approves its last commit or withdraws the request and runs this check again. Wright's approval doesn't lift it.\n";
const NO_WRIGHT = "held: Wright asked for changes on this pull request, so it waits. Once they're made, Wright approves its last commit or withdraws the request, or Darko approves its last commit, and whoever does it runs this check again. An approval from before the request doesn't lift it.\n";

test("CORE-405: 'changes requested' by Darko or Wright holds although the other approved; whoever asked lifts it, and Darko can lift Wright's", () => {
  const says = (...reviews) => runCheck({ ...lawPage, reviews: [reviews] });
  const rows = [
    ["Wright approves, then Darko asks", [[W, "APPROVED", "10"], [D, "CHANGES_REQUESTED", "11"]], NO_DARKO],
    ["Darko asks, then Wright approves", [[D, "CHANGES_REQUESTED", "10"], [W, "APPROVED", "11"]], NO_DARKO],
    ["Darko approves, then Wright asks", [[D, "APPROVED", "10"], [W, "CHANGES_REQUESTED", "11"]], NO_WRIGHT],
    ["both in the same second", [[D, "APPROVED", "10"], [W, "CHANGES_REQUESTED", "10"]], NO_WRIGHT],
    ["both ask, then Wright approves", [[D, "CHANGES_REQUESTED", "10"], [W, "CHANGES_REQUESTED", "11"], [W, "APPROVED", "12"]], NO_DARKO],
    ["Darko asks, Wright approves, Darko approves", [[D, "CHANGES_REQUESTED", "10"], [W, "APPROVED", "11"], [D, "APPROVED", "12"]], null],
    ["Darko approves, Wright asks, Wright approves", [[D, "APPROVED", "10"], [W, "CHANGES_REQUESTED", "11"], [W, "APPROVED", "12"]], null],
    ["Wright asks, then Darko approves", [[W, "CHANGES_REQUESTED", "10"], [D, "APPROVED", "11"]], null],
    ["Darko asks twice, then approves", [[W, "APPROVED", "09"], [D, "CHANGES_REQUESTED", "10"], [D, "CHANGES_REQUESTED", "11"], [D, "APPROVED", "12"]], null],
  ];
  for (const [what, reviews, held] of rows) {
    const r = says(...reviews.map(([who, state, hour]) => review(who, state, HEAD, clock(hour))));
    assert.equal(r.code, held ? 1 : 0, `${what}: ${r.out}`);
    if (held) assert.ok(r.out.includes(held), `${what}: ${r.out}`);
  }
  // a new commit doesn't lift it, a comment doesn't either, and nobody else's request counts
  assert.ok(says(review(D, "CHANGES_REQUESTED", OLD, clock("10")), review(D, "COMMENTED", HEAD, clock("11")), review(W, "APPROVED", HEAD, clock("12"))).out.includes(NO_DARKO));
  assert.equal(says(review("bevel-starforge[bot]", "CHANGES_REQUESTED", HEAD, clock("11")), review(W, "APPROVED", HEAD, clock("10"))).code, 0);
  // and a pull request that needs no approval isn't held by it
  assert.equal(runCheck({ ...lawPage, files: [files(SKETCH)], reviews: [[review(D, "CHANGES_REQUESTED")]] }).code, 0);
});

const event = (actor, state = "changes_requested", review_id = 5) => ({ event: "review_dismissed", actor: { login: actor }, dismissed_review: { review_id, state } });
const withdrawn = (asker, other, events, id = 5) => runCheck({ ...lawPage, reviews: [[{ ...review(asker, "DISMISSED", HEAD, clock("11")), ...(id === "left out" ? {} : { id }) }, { ...review(other, "APPROVED", HEAD, clock("10")), id: 6 }]], events });
const UNCLEAR = "held: A review by Darko was withdrawn, and GitHub's record doesn't say whether it had asked for changes, so this pull request waits. Darko approves its last commit and runs this check again.\n";

test("CORE-405: a withdrawn request is lifted only when GitHub's record says who asked withdrew it, or Darko did for Wright's", () => {
  assert.equal(withdrawn(D, W, [[event(D)]]).code, 0, "Darko withdrew Darko's");
  assert.equal(withdrawn(W, D, [[event(W)]]).code, 0, "Wright withdrew Wright's");
  assert.equal(withdrawn(W, D, [[event(D)]]).code, 0, "Darko withdrew Wright's");
  assert.equal(withdrawn(D, W, [[], [event(D)]]).code, 0, "a record that comes a moment later is read");
  assert.equal(withdrawn(D, W, [[event(W, "approved")]]).code, 0, "a withdrawn approval was no request");
  for (const e of [event(W), event("somebody-else"), { ...event(D), actor: null }]) {
    const held = withdrawn(D, W, [[e]]);
    assert.equal(held.code, 1, held.out);
    assert.ok(held.out.includes("held: Darko asked for changes on this pull request, so it waits. Once they're made, Darko approves its last commit and runs this check again. Wright's approval doesn't lift it. GitHub shows the request as withdrawn, but its record doesn't say that Darko did it, so it still stands.\n"), held.out);
  }
  assert.ok(withdrawn(W, D, [[event("somebody-else")]]).out.includes("held: Wright asked for changes on this pull request, so it waits. Once they're made, Wright approves its last commit, or Darko approves its last commit, and whoever does it runs this check again. An approval from before the request doesn't lift it. GitHub shows the request as withdrawn, but its record doesn't say that Wright or Darko did it, so it still stands.\n"));
});

const holdsUnclear = (events, id) => { const r = withdrawn(D, W, events, id); assert.equal(r.code, 1, r.out); assert.ok(r.out.includes(UNCLEAR), r.out); };
test("CORE-405: a withdrawal whose record has no state lifts nothing", () => holdsUnclear([[{ ...event(D), dismissed_review: { review_id: 5 } }]]));
test("CORE-405: a withdrawal whose record has a state of another kind lifts nothing", () => {
  for (const state of ["commented", "APPROVED", "CHANGES_REQUESTED", "", null]) holdsUnclear([[event(D, state)]]);
});
test("CORE-405: a withdrawal without a review number on either side lifts nothing", () => {
  for (const state of ["approved", "changes_requested"]) {
    holdsUnclear([[{ ...event(D), dismissed_review: { state } }]], "left out");
    holdsUnclear([[event(D, state, null)]], null);
    holdsUnclear([[event(D, state, "5")]], "5");
  }
});
test("CORE-405: a withdrawal whose review number isn't this review's lifts nothing", () => {
  for (const id of [9, "5", null]) holdsUnclear([[event(D, "changes_requested", id)]]);
});
test("CORE-405: when who withdrew a review can't be read, the check never says that somebody asked for changes", () => {
  for (const events of ["refused", []]) holdsUnclear([events]);
  assert.ok(withdrawn(W, D, ["refused"]).out.includes("held: A review by Wright was withdrawn, and GitHub's record doesn't say whether it had asked for changes, so this pull request waits. Wright or Darko approves its last commit and runs this check again.\n"));
});

test("CORE-405: every request by a person has to be gone: withdrawing one leaves the other", () => {
  const asks = (state, hour, id) => ({ ...review(D, state, HEAD, clock(hour)), id }), ok = review(W, "APPROVED", HEAD, clock("13"));
  const run = (reviews, ...events) => runCheck({ ...lawPage, reviews: [reviews], events: [events] });
  assert.ok(run([asks("CHANGES_REQUESTED", "10", 4), asks("DISMISSED", "11", 5), ok], event(D)).out.includes(NO_DARKO), "the first still stands");
  assert.ok(run([asks("DISMISSED", "10", 5), asks("CHANGES_REQUESTED", "11", 4), ok], event(D)).out.includes(NO_DARKO), "so does the second");
  assert.equal(run([asks("DISMISSED", "10", 4), asks("DISMISSED", "11", 5), ok], event(D), event(D, "changes_requested", 4)).code, 0, "both withdrawn");
  assert.equal(run([asks("DISMISSED", "10", 4), asks("DISMISSED", "11", 5), ok], event(D)).code, 1, "only one of the two has a record");
  assert.ok(run([asks("CHANGES_REQUESTED", "10", 4), asks("DISMISSED", "11", 5), ok], event(D, "approved")).out.includes(NO_DARKO), "an approval that was withdrawn lifts nothing");
});

test("CORE-405: one approval of the last commit, given after them, lifts all of that person's requests at once", () => {
  const asks = (who, state, hour, id) => ({ ...review(who, state, OLD, clock(hour)), id }), no = "changes_requested";
  for (const [who, lifter] of [[D, D], [W, W], [W, D]]) {
    // two that stand, one that somebody else withdrew, and one whose withdrawal has no record
    const asked = [asks(who, "CHANGES_REQUESTED", "10", 3), asks(who, "CHANGES_REQUESTED", "11", 4), asks(who, "DISMISSED", "12", 5), asks(who, "DISMISSED", "13", 6)];
    const run = (hour) => runCheck({ ...lawPage, reviews: [[...asked, review(lifter, "APPROVED", HEAD, clock(hour))]], events: [[event("somebody-else", no, 5)]] });
    const after = run("14");
    assert.equal(after.code, 0, `${who}'s, lifted by ${lifter}: ${after.out}`);
    // a request made after the approval isn't among them
    assert.equal(run("12").code, 1, `${who}'s last request came after ${lifter}'s approval`);
  }
});

test("CORE-405: the arrival is asked for only when there is an approval to judge", () => {
  // no activity answers here: asking for them would end the run with an error
  assert.match(runCheck({ files: [files(SKETCH)], pr: [prAt(HEAD, 1)], reviews: [[review("keeminlee", "APPROVED")]] }).out, /ok: no canon in this PR/);
  assert.match(runCheck({ files: [files("LOGOS/an-invented-page.md")], pr: [prAt(HEAD, 1)], reviews: [[]] }).out, /held: This pull request changes a page that needs Darko's or Wright's approval/);
});

// A TEXT PIN, the weakest kind of check: only GitHub runs a workflow, so this reads the file. What it sees: the one checkout
// takes main, the script run is the checked-out one, and nothing in the file names the pull request's own code or its base.
test("CORE-405: the check always runs main's copy of the script, whatever branch the pull request goes into", () => {
  const yml = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", ".github", "workflows", "canon-review.yml"), "utf8");
  const lines = yml.split(/\r?\n/).filter((l) => !/^\s*#/.test(l));
  assert.deepEqual(lines.filter((l) => /\bref:/.test(l)).map((l) => l.trim()), ["ref: main"]);
  assert.equal(lines.filter((l) => /uses: actions\/checkout@/.test(l)).length, 1);
  assert.deepEqual(lines.filter((l) => /\brun:/.test(l)).map((l) => l.trim()), ["run: node tools/canon-review.mjs"]);
  assert.ok(!lines.some((l) => /pull_request\.(base|head)\.(ref|repo)|github\.(base_ref|head_ref)/.test(l)), "no other branch is named");
  assert.ok(lines.some((l) => /^  pull_request_target:/.test(l)));
});
