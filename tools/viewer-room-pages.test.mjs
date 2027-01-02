// viewer-room-pages.test.mjs — the World column's reader source asks a full room's later NAMED pages by the cursor the office served
// (postmark#5395, Current's report: a room of 122 conversations drew 18 named ones and 104 "Another conversation" buttons).
//
//   node --test tools/viewer-room-pages.test.mjs
//
// The column hands the one circle reader (spectator/circle-reader.mjs) a source over the office's keyless reads. The reader asks
// `room(id, after)` with only the `after` a page's `circles.elsewhere_next` served; this pins that the column's source puts it on the URL,
// encoded, and that a room asked without one is the read it always was. The source is read from viewer.mjs as written and run with a stand-in
// for its fetch, so the URL tested is the one the World page asks. Every id here is invented.
//
// FALSIFIER (run, see the PR): drop `after` from the source's `room` and the paging case goes red (the office would answer page one again).

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const VIEWER = join(dirname(fileURLToPath(import.meta.url)), "..", "spectator", "viewer.mjs");
const src = readFileSync(VIEWER, "utf8");

function columnSource() {
  const m = /const convoReaderSource = \{\n([\s\S]*?)\n  \};/.exec(src);
  assert.ok(m, "viewer.mjs still builds the column's reader source as `const convoReaderSource = { … }`");
  const asked = [];
  // eslint-disable-next-line no-new-func
  const source = new Function("convoReaderRead", `return {\n${m[1]}\n};`)((path) => { asked.push(path); return Promise.resolve({}); });
  return { source, asked };
}

test("#5395: the column's room source carries a served `after` to the office, and only then", () => {
  const { source, asked } = columnSource();
  source.room("t1797000000000-bramble-tess");
  source.room("t1797000000000-bramble-tess", 70005);
  source.room("t1797000000000-bramble-tess", "70010");
  source.room("t1797000000000-bramble-tess", null);
  source.room("t1797000000000-bramble-tess", undefined);
  source.room("t1797000000000-a room/with?odd&chars");
  assert.deepEqual(asked, [
    "/world/conversations?room=t1797000000000-bramble-tess",
    "/world/conversations?room=t1797000000000-bramble-tess&after=70005",
    "/world/conversations?room=t1797000000000-bramble-tess&after=70010",
    "/world/conversations?room=t1797000000000-bramble-tess",
    "/world/conversations?room=t1797000000000-bramble-tess",
    "/world/conversations?room=t1797000000000-a%20room%2Fwith%3Fodd%26chars",
  ]);
});

test("#5395 (control, the same on main): a circle's own paging is untouched", () => {
  const { source, asked } = columnSource();
  source.circle(70006);
  source.circle(70006, 70009);
  assert.deepEqual(asked, ["/world/conversations?circle=70006", "/world/conversations?circle=70006&after=70009"]);
});
