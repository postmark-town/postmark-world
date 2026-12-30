// canon-review.mjs — a pull request that touches canon waits for Darko's look, recorded as an approval (WLD-159, 2026-11-05).
//
// Canon is the postmark-node class tree (class, entity and predicate marks: WORLD/marks/**/postmark-node/**). A class
// mark is law shape, so a change to it merges only after Darko's look (SHIPPING § 1), recorded as an approval at the
// head that will merge: his own, or Wright's, which Wright gives only after Darko's word (SHIPPING § 1 has his look as
// a word, and Wright merges after it; Wright's fit note on World#367, 11-05 09:49Z). lane.yml sends canon to ordinary review instead of the resident lane;
// this check is the gate that replaces the lane's refusal, so canon never becomes easier to touch than the lane was.
// The World's law pages, LOGOS/, count as canon in the same way (CORE-405, Darko 2026-12-28).
// The gate's own files (this script, its workflow and lane.yml) count as canon too, so weakening the gate needs the
// same review.
//
// A pull request whose files GitHub doesn't list in full (it lists 3,000 at most) waits for the same approval, because
// a canon page could be among the rest (CORE-405, Darko 2026-12-29). And the list has to be of the commit judged: if the
// pull request moved on while it was read, this run holds, and the newer commit's own run answers.
//
// An approval counts only when it was given after the commit it names arrived on the branch (CORE-405, Darko 2026-12-29):
// GitHub can carry an approval over to a newer commit by itself. The arrival is GitHub's own record, the repository's
// activity log, never the commit's date, which its author writes. No record of the arrival, no pass.
//
// "Changes requested" by Darko or Wright holds the pull request until whoever asked approves its last commit or withdraws
// the request, even when the other has approved. One exception: Darko can lift Wright's, by a later approval or by
// withdrawing it; never the other way round. A review doesn't start this check, so whoever asks for changes runs it
// again, or it doesn't see the request (CORE-405).
//
//   GH_TOKEN=… REPO=postmark-town/postmark-world PR=<n> HEAD_SHA=<sha> node tools/canon-review.mjs
//
// Exit 0: no canon in the PR, or an approver approved it at HEAD_SHA. Exit 1: canon, or a list that's cut short or not marked as HEAD_SHA's, without that
// approval (the message says which, and what's needed). It reads the PR's files and reviews through the API and runs nothing from the PR.
// After the approval, re-run the check (pull_request_target doesn't fire on a review).
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

// Darko (keeminlee), and Wright (wright-starforge) recording Darko's look once given. Not a list of founders.
export const APPROVERS = ["keeminlee", "wright-starforge"];
const DARKO = "keeminlee", NAMES = { [DARKO]: "Darko", "wright-starforge": "Wright" };
export const CANON = /^(?:WORLD\/marks\/.+\/postmark-node|LOGOS)\//;
export const GATE_FILES = new Set([".github/workflows/canon-review.yml", ".github/workflows/lane.yml", "tools/canon-review.mjs"]);

export const isCanon = (path) => CANON.test(path) || GATE_FILES.has(path);

/** The paths a PR changes, from GitHub's pull-request file objects: each file's path, and for a rename its old path
 *  too (`previous_filename`), so a move into OR out of canon counts as touching canon (STAR-144). Pure. */
export const changedPaths = (fileObjs) => fileObjs.flatMap((f) => [f.filename, f.previous_filename].filter(Boolean));

const by = (user) => String(user?.login ?? "").toLowerCase();

/** The verdict, pure: files are the PR's changed paths; reviews are GitHub's review objects (user.login, state,
 *  commit_id, submitted_at). Only an approver's latest review counts, and only when it approves the head.
 *  `changed` is how many files the PR changes and `unlisted` how many of them GitHub didn't list; `unmarked` says the
 *  list isn't marked as the head's. With either, the PR is judged as if it touched canon. `withdrawals` are
 *  the PR's review_dismissed events, or null while they haven't been read; a pass says `withdrawn` when it needs them. */
export function canonVerdict(files, reviews, headSha, approvers = APPROVERS, { changed = 0, unlisted = 0, unmarked = false, withdrawals = null } = {}) {
  const canon = files.filter(isCanon);
  if (!canon.length && !unlisted && !unmarked) return { ok: true, why: "no canon in this PR" };
  const latest = new Map();
  for (const r of [...reviews].sort((a, b) => String(a.submitted_at).localeCompare(String(b.submitted_at)))) {
    const who = by(r.user);
    if (!approvers.includes(who) || r.state === "COMMENTED" || r.state === "PENDING") continue;
    latest.delete(who); // so a person's new review also takes its new place in the order
    latest.set(who, r); // a later APPROVED, CHANGES_REQUESTED or DISMISSED replaces an earlier one
  }
  const no = standingNo(reviews, withdrawals);
  if (no && no.record !== "unread") return { ok: false, why: askedForChanges(no) };
  // the newest of them: whether it came after the commit arrived is arrivalVerdict's to say
  const approvedAtHead = [...latest.values()].filter((r) => r.state === "APPROVED" && r.commit_id === headSha).at(-1);
  if (approvedAtHead) return { ok: true, why: `canon approved by ${approvedAtHead.user.login} at ${headSha.slice(0, 8)}`, approvedAt: approvedAtHead.submitted_at, withdrawn: Boolean(no) };
  const stale = [...latest.values()].find((r) => r.state === "APPROVED");
  const cut = `This pull request changes ${count(changed)} files and GitHub lists only ${count(changed - unlisted)} of them, so this check can't see whether it changes one of the World's law pages or class marks.`;
  if (!canon.length && !unlisted) return { ok: false, why: UNMARKED };
  if (!canon.length) return { ok: false, why: `${cut} Darko or Wright reads it, approves its last commit and runs this check again; splitting it into smaller pull requests works too.${unmarked ? ` ${UNMARKED}` : ""}` };
  return {
    ok: false,
    why: `This pull request changes ${canon.length === 1 ? "a page that needs" : "pages that need"} Darko's or Wright's approval: ${canon.slice(0, 5).join(", ")}${canon.length > 5 ? `, and ${count(canon.length - 5)} more` : ""}. One of them reads its last commit, approves it and runs this check again.` +
      (stale ? ` The approval by ${stale.user.login} is of an earlier commit, ${String(stale.commit_id).slice(0, 8)}; the last one is ${headSha.slice(0, 8)}.` : "") +
      (unlisted ? ` ${cut}` : "") + (unmarked ? ` ${UNMARKED}` : ""),
  };
}

/** The "changes requested" that still stands, as { who, record }, or null. A person's every request has to be gone, each
 *  by a later approval or by its withdrawal, from whoever asked or from Darko. `record` says how it's known: "asked"; or
 *  the review was withdrawn and GitHub's record says "another" did it, is "unclear", or is "unread" so far. GitHub lets
 *  anybody who can write here withdraw a review, so only a clear record lifts one: this review's number, and either an
 *  approval, or a request with the name of somebody who may lift it. Pure. */
export function standingNo(reviews, withdrawals) {
  const left = [];
  for (const who of Object.keys(NAMES)) {
    const may = [who, DARKO];
    for (const r of reviews.filter((x) => by(x.user) === who && ["CHANGES_REQUESTED", "DISMISSED"].includes(x.state))) {
      if (reviews.some((a) => a.state === "APPROVED" && may.includes(by(a.user)) && Date.parse(a.submitted_at) > Date.parse(r.submitted_at))) continue;
      if (r.state === "CHANGES_REQUESTED") { left.push({ who, record: "asked" }); continue; }
      const w = withdrawals?.find((e) => Number.isInteger(r.id) && e.dismissed_review?.review_id === r.id);
      const was = w?.dismissed_review.state;
      if (was === "approved" || (was === "changes_requested" && may.includes(by(w.actor)))) continue;
      left.push({ who, record: !withdrawals ? "unread" : was === "changes_requested" ? "another" : "unclear" });
    }
  }
  return ["asked", "another", "unclear", "unread"].map((how) => left.find((l) => l.record === how)).find(Boolean) ?? null;
}

/** What a person reads while a "changes requested" stands, or may. */
export function askedForChanges({ who, record }) {
  const darko = who === DARKO, name = NAMES[who];
  if (record === "unclear") return `A review by ${name} was withdrawn, and GitHub's record doesn't say whether it had asked for changes, so this pull request waits. ${darko ? "Darko" : "Wright or Darko"} approves its last commit and runs this check again.`;
  const lifts = `approves its last commit${record === "another" ? "" : " or withdraws the request"}`;
  return `${name} asked for changes on this pull request, so it waits. Once they're made, ` + (darko
    ? `Darko ${lifts} and runs this check again. Wright's approval doesn't lift it.`
    : `Wright ${lifts}, or Darko approves its last commit, and whoever does it runs this check again. An approval from before the request doesn't lift it.`) +
    (record === "another" ? ` GitHub shows the request as withdrawn, but its record doesn't say that ${darko ? "Darko" : "Wright or Darko"} did it, so it still stands.` : "");
}

/** When `headSha` last arrived on the branch, by GitHub's activity log, or null when the log doesn't say. Only the log's
 *  newest entry is believed, found by its time and not its place: an older one for the same commit means the log is a
 *  moment behind, and the branch left that commit and came back. Pure. */
export function arrivalOf(activity, headSha) {
  const newest = Math.max(...activity.map((a) => Date.parse(a.timestamp)));
  return activity.find((a) => a.after === headSha && Date.parse(a.timestamp) === newest)?.timestamp ?? null;
}

export const APPROVED_BEFORE = "The approval on this pull request was given before its last commit arrived, so it doesn't cover what is here now. Darko or Wright reads the last commit, approves it and runs this check again.";
export const NO_ARRIVAL = "GitHub has no record of when this pull request's last commit arrived, so this check can't tell whether the approval came after it. Whoever opened it merges main, or whichever branch it goes into, into its own branch, and then Darko or Wright approves the new last commit and runs this check again. If the fork it came from is gone, a new pull request takes its place.";

/** A pass that rests on an approval stands only when the approval was given strictly after the commit arrived. Pure. */
export function arrivalVerdict(v, arrivedAt) {
  if (!v.ok || !v.approvedAt) return v;
  const arrived = Date.parse(arrivedAt ?? ""), approved = Date.parse(v.approvedAt);
  if (!Number.isFinite(arrived)) return { ok: false, why: NO_ARRIVAL };
  return approved > arrived ? v : { ok: false, why: APPROVED_BEFORE };
}

const count = (n) => n.toLocaleString("en-US");

/** What a person reads when the pull request got a new commit while this run was reading the one before. */
export const movedOn = (headSha) => `A new commit reached this pull request while this check was still reading the one before. The new commit gets its own check, and that one counts, so nobody needs to do anything here, unless ${headSha.slice(0, 8)} is still the last commit. Then GitHub was slow to answer, and running this check again settles it.`;
/** And when the file list isn't marked as the last commit's. If GitHub changes its answers, this is what every pull request says. */
export const UNMARKED = "GitHub's list of this pull request's files doesn't say that it's of the last commit, so this check can't rely on it. Running this check again may settle it. If not, Darko or Wright reads the pull request, approves its last commit and runs this check again. If every pull request is held for this, GitHub has changed its answers and this check needs updating: tell Wright.";

/** Does every listed file's own link name this commit? A removed file's names the commit it was removed from, so it isn't asked. */
const markedAs = (fileObjs, headSha) => fileObjs.every((f) => f.status === "removed" || /[?&]ref=([0-9a-f]{40})\b/.exec(f.contents_url ?? "")?.[1] === headSha);

/** Is the file list the judged commit's, and is it whole? `before` and `pr` are GitHub's pull-request object read before
 *  and after the list. The list names its commit too, so a branch that left and came back between the two is seen. Pure.
 *  Answers { moved: true } when the PR was at another commit, else { changed: <files it changes>, unlisted: <how many of
 *  them aren't listed>, unmarked: <the list isn't marked as this commit's> }. Files are counted by name, so one listed
 *  twice doesn't stand in for another. */
export function listCheck(fileObjs, pr, headSha, before = pr) {
  if (before?.head?.sha !== headSha || pr?.head?.sha !== headSha) return { moved: true };
  if (!Number.isInteger(pr.changed_files)) throw new Error("GitHub didn't say how many files this pull request changes");
  return { changed: pr.changed_files, unlisted: Math.max(0, pr.changed_files - new Set(fileObjs.map((f) => f.filename)).size), unmarked: !markedAs(fileObjs, headSha) };
}

/** Reads until the list is the judged commit's and whole, or the tries run out: right after a push GitHub can still answer
 *  with the commit before it, and that alone must not hold anybody's work. No files at all is read again too: GitHub can
 *  say so before it has worked the change out. */
export async function settledList(read, headSha, { tries = 4, waitMs = 5000 } = {}) {
  for (let i = 1; ; i++) {
    const { before, listed, pr } = read();
    const c = listCheck(listed, pr, headSha, before);
    if ((!c.moved && !c.unlisted && !c.unmarked && listed.length) || i >= tries) return { listed, ...c };
    await new Promise((r) => setTimeout(r, waitMs));
  }
}

// maxBuffer: a big pull request's paginated files-with-patches overran the default 1 MB (ENOBUFS on World #517).
const gh = (path) => JSON.parse(execFileSync("gh", ["api", "--paginate", "--slurp", path], { encoding: "utf8", maxBuffer: 1 << 28 })).flat();
const ghPage = (path) => JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", maxBuffer: 1 << 28 }));

/** The arrival, from the log of the repository the branch is in (a fork's is public). Asked again while GitHub doesn't
 *  have it yet, as the list is; only the newest page, because the last commit is the branch's newest arrival. A log
 *  GitHub won't give is no record: gh prints why, and the check holds with NO_ARRIVAL. */
async function arrival(head, headSha, waitMs, tries = 4) {
  if (!head?.repo?.full_name || !head.ref) return null; // the fork is gone
  for (let i = 1; ; i++) {
    let at = null;
    try { at = arrivalOf(ghPage(`repos/${head.repo.full_name}/activity?ref=${encodeURIComponent(`refs/heads/${head.ref}`)}&per_page=100`), headSha); } catch (e) { console.error(`canon-review: the activity log couldn't be read: ${e.message}`); }
    if (at || i >= tries) return at;
    await new Promise((r) => setTimeout(r, waitMs));
  }
}

/** The PR's review_dismissed events: who withdrew which review. A record GitHub won't give is none: gh prints why. */
function withdrawalsOf(repo, pr) {
  try { return gh(`repos/${repo}/issues/${pr}/events?per_page=100`).filter((e) => e.event === "review_dismissed"); }
  catch (e) { console.error(`canon-review: the pull request's events couldn't be read: ${e.message}`); return []; }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { REPO, PR, HEAD_SHA } = process.env;
  if (!REPO || !/^\d+$/.test(PR ?? "") || !/^[0-9a-f]{40}$/.test(HEAD_SHA ?? "")) { console.error("canon-review: REPO, PR and HEAD_SHA are required"); process.exit(2); }
  const waitMs = Number(process.env.CANON_REVIEW_WAIT_MS ?? 5000);
  let head;
  const { listed, moved, changed, unlisted, unmarked } = await settledList(() => {
    const [before] = gh(`repos/${REPO}/pulls/${PR}`);
    const listed = gh(`repos/${REPO}/pulls/${PR}/files?per_page=100`);
    const [pr] = gh(`repos/${REPO}/pulls/${PR}`);
    head = pr?.head;
    return { before, listed, pr };
  }, HEAD_SHA, { waitMs });
  if (moved) {
    console.log(`canon-review: held: ${movedOn(HEAD_SHA)}`);
    process.exit(1);
  }
  const files = changedPaths(listed);
  const reviews = gh(`repos/${REPO}/pulls/${PR}/reviews?per_page=100`);
  const judge = (withdrawals) => canonVerdict(files, reviews, HEAD_SHA, APPROVERS, { changed, unlisted, unmarked, withdrawals });
  let v = judge(null);
  // only a pass asks who withdrew a review, and asks again while GitHub doesn't have it yet, as for the arrival
  if (v.withdrawn) for (let i = 1; !(v = judge(withdrawalsOf(REPO, PR))).ok && i < 4; i++) await new Promise((r) => setTimeout(r, waitMs));
  if (v.approvedAt) v = arrivalVerdict(v, await arrival(head, HEAD_SHA, waitMs));
  console.log(`canon-review: ${v.ok ? "ok" : "held"}: ${v.why}`);
  process.exit(v.ok ? 0 : 1);
}
