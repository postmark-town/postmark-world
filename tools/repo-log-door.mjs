// repo-log-door.mjs — the office's GET /repo/log, for the tests that stand a town up without an office.
//
// THE LIVE DOOR'S SHAPE, as it answered on 30 December 2026 and as the office writes it (`repoLogCommit` and `repoLogPage` in its
// `src/queries.mjs`; the filter in `repoLog`, `src/town-index-store.mjs`): the time is `committed_at` and nothing else, a stake's subject ends
// in "(via api)", `path` is a prefix, and `next_offset` is there only when there is more. A stand-in that also carried `date`, and no
// "(via api)", kept every stake test green while the live page showed no stake at all (POS-2109). When the door changes, change this file.

export const STAMP_LEDGER = "WHITE_PAGES/stamp-ledger.md";

let made = 0;
/** One commit as the log holds it. A stake writes the stamp ledger, and so do other acts with stamps in them. */
export const logCommit = (committed_at, subject, path = STAMP_LEDGER) =>
  ({ sha: (++made).toString(16).padStart(40, "0"), committed_at, author: "rig", subject, files: [{ op: "M", path }] });
export const stakeCommit = (committed_at, handle, mark, n = 1, via = "api") => logCommit(committed_at, `stake: ${handle} -> world-mark/${mark} · ${n} (via ${via})`);

/** What the door answers to this query, from these commits. */
export function repoLogAnswer(commits, query) {
  const limit = Math.min(Math.max(Math.trunc(Number(query.get("limit"))) || 30, 1), 200), offset = Math.max(Math.trunc(Number(query.get("offset"))) || 0, 0);
  const path = query.get("path") ?? "";
  const match = commits.map((c) => ({ ...c, files: c.files.filter((f) => f.path.startsWith(path)) })).filter((c) => !path || c.files.length)
    .sort((a, b) => (a.committed_at < b.committed_at ? 1 : a.committed_at > b.committed_at ? -1 : a.sha < b.sha ? -1 : 1));
  const page = match.slice(offset, offset + limit), next = offset + page.length, complete = next >= match.length;
  return { total: match.length, shown: page.length, count: page.length, limit, offset, complete,
    ...(complete ? {} : { next_offset: next, more_note: `${match.length - next} further commits match this filter — call again with offset: ${next} (limit up to 200)` }),
    note: "the town's own history, from the town's own door", commits: page };
}
