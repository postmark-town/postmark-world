// done-line.mjs: does a ready pull request say which issue it finishes? It reads the pull request's own text and asks nobody.
// It can't tell whether the issue exists.
//
//   node .github/scripts/done-line.mjs <event.json>     exit 0 fine, 1 the line needs fixing, and says how
//
// The reading is the one our Linear handler has (handler-core.mjs § doneLine, takesMain, isJoin, AUTHORS).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const KEY = "((?:POS|WLD|CORE|CON|QUA|UI)-\\d+)", SEP = "\\s*[·|:-]\\s*";
const LINES = [["closes", new RegExp(`^\\s*closes\\s+${KEY}\\s*$`, "i")], ["unsure", new RegExp(`^\\s*unsure${SEP}${KEY}\\s*$`, "i")], ["part", new RegExp(`^\\s*part\\s+\\d+\\s+of\\s+\\d+${SEP}${KEY}\\s*$`, "i")]];

/** Who owes a line: the handler's own authors. Nobody else's pull request moves an issue. */
const AUTHORS = ["rivet-starforge[bot]", "bevel-starforge[bot]", "jetto-starforge[bot]", "facet-starforge[bot]", "alance-starforge[bot]", "wright-starforge"];

/** What is wrong with the done line of GitHub's pull request `p`, or null. Pure. */
export function wrongWith(p) {
  const head = String(p.head?.ref ?? "");
  if (p.draft || p.state === "closed") return null;                                // not ready, or over
  if (!AUTHORS.includes(p.user?.login) || p.head?.repo?.full_name !== p.base?.repo?.full_name) return null; // a guest owes no line
  if (/^take-main\//i.test(head) || /^train\/\S+ takes main at \S+$/i.test(String(p.title ?? "").trim())) return null; // a train taking main
  if (/^project\/\S+$/.test(head) && /^train\//.test(String(p.base?.ref))) return null; // a Project joining a train
  const found = new Set();
  for (const raw of String(p.body ?? "").replace(/<!--[\s\S]*?(?:-->|$)/g, "").split(/\r?\n/)) { // a hidden line doesn't count
    const line = raw.replace(/^\s*(?:[-*>]\s+)?/, "").replace(/`/g, "");
    for (const [kind, re] of LINES) { const m = re.exec(line); if (m) found.add(`${kind} ${m[1].toUpperCase()}`); }
  }
  if (!found.size) return 'there is none. Add one line of its own: "closes WLD-51", or "unsure · WLD-51"';
  if (found.size > 1) return `there are ${found.size} different ones (${[...found].join(", ")}). Keep one`;
  const [kind, key] = [...found][0].split(" "), branch = new RegExp(`^${KEY}(?:-|$)`, "i").exec(head)?.[1].toUpperCase();
  if (kind === "part") return `"part N of M" isn't taken. Give this piece an issue of its own and say "closes" with its number`;
  if (branch && branch !== key) return `it names ${key}, but the branch names ${branch}. Fix one of them`;
  return null;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wrong = wrongWith(JSON.parse(readFileSync(process.argv[2], "utf8")).pull_request);
  console.log(wrong ? `done line: ${wrong}` : "done line: fine");
  if (wrong) process.exitCode = 1;
}
