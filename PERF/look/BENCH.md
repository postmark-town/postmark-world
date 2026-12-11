# The cost of a look: benches and two prototypes

*Branch `campaign-scale-look`. Evidence from the Scale campaign (POS-1523), which is the same ground as POS-1315. **Prototypes, not builds: nothing here is for merge as it stands.***

## What was measured

All of it on the engine alone (`openYourEyes` called directly on the published world), one core of a Windows desktop, Node 25, on 10 December 2026, against `origin/main` at `9e99814b9` (3,582 marks). **Read the milliseconds as ratios.** None of it has run inside an Office.

| What | A look | Against | Answers |
|---|---|---|---|
| The engine as it is, today's world | about 1.0 to 1.4 s (run to run) | | |
| The same engine, the world's first 553 marks | about 75 to 95 ms | 6.5 times fewer marks | the look costs the mark count to a power of 1.4 to 1.6 |
| **The early stop** (`f4fc76dad`): a first look | 631 ms | 946 ms in the same run | identical in 69 of 69 looks |
| **The kept sight line** (`91b9b22d9`): a second look from the same point | 43 ms | about 1,000 ms | identical in 69 of 69 looks |
| The kept sight line: a first look from a new point | no gain | | identical |
| Both together | first look 606 ms; repeat look 39 ms | | identical |
| The terrain as a 5 m grid (wrapped from outside, no engine change) | 87 ms for a new look, once the grid near it is filled | about 1,360 ms | the same 12 marks told in 48 of 48 looks; the telling word for word the same in 31 |
| **Skipping the sight line for a mark fog already hides** (scratch edit, not committed) | 430 ms | 523 ms (with the early stop on) | **the same 12 marks told in 24 of 24 looks; the telling the same in only 7** |

One look makes about 280,000 `elevationAt` calls to tell 12 marks. A profile put about 80% of the time in `elevationAt` and the two closures it calls.

## Why the fog skip is not answer-identical

`fieldOfView` walks the sight line for every mark in range, fog-hidden or not, and records `occluded: !los.visible` on its row. The counts then split the unseen marks by that flag: `counts.occluded` counts every row that is `occluded` and not a signal, and `counts.fogHidden` counts only rows that are unseen **and not occluded**. A mark hidden by both fog and land is counted "behind the ground". Skip its sight line and it moves to "lost to fog". `renderTelling` prints both numbers. One look, skip off then on:

    (1141 marks in view of 1968 in range · 743 behind the ground · 84 lost to fog)
    (1141 marks in view of 1968 in range · 325 behind the ground · 502 lost to fog)

So the skip is exact for **which marks are told** and changes **a line the telling prints**. Whether that line may change is a design call. To keep it exact, the counts would have to stop telling the two apart, or the line would have to be walked anyway. The early stop already takes the land-hidden marks' share of that walk.

## The two prototypes, and what a build would add

- **`f4fc76dad`, the early stop.** `lineOfSight` takes `firstBlock` and stops at the first sample that blocks the line. `fieldOfView` asks for it only when the explain read is off and the mark is not a signal, because those are the two places `clearance` and `occludeAt` are reported. `LOS_EARLY=0` switches it off.
- **`91b9b22d9`, the kept sight line.** `lineOfSight` keeps its answer per heightfield object (a `WeakMap`), then per standpoint (the last 256), then per target. `LOS_MEMO=0` switches it off. It helps only a look from exactly the same point as an earlier one. It rests on two conventions that nothing enforces yet: no one changes a heightfield in place after it is built, and no caller alters the remembered answer (it is returned by reference). **A build should freeze the answer, pin both in a test, and reason about the memory** (my estimate is up to about 45 MB a thread at 256 standpoints).
- With both on, the 14 test files that touch `lineOfSight`, `fieldOfView` or `openYourEyes` ran 207 tests: 199 passed, 8 skipped, none failed.

## Running them again

From the repo root. Each script reads `origin/main`'s world out of git, writes nothing and uses one core for a few minutes.

    LOS_MEMO=0 LOS_EARLY=0 node PERF/look/look-bench.mjs . 24     # the engine as it is, at seven sizes of the world
    LOS_MEMO=0 LOS_EARLY=0 node PERF/look/look-anatomy.mjs .      # what a look spends its lookups on
    for v in 0 1; do LOS_MEMO=0 LOS_EARLY=$v node PERF/look/look-memo.mjs . 24; done   # the early stop, off then on
    LOS_MEMO=0 node PERF/look/look-memo.mjs . 24; node PERF/look/look-memo.mjs . 24      # the kept sight line, off then on
    LOS_MEMO=0 node PERF/look/look-grid.mjs . 48                  # the terrain as a grid

`look-memo.mjs` prints a hash of every radial and telling it produced; equal hashes across two runs mean identical answers.

`look-fogskip.mjs` needs one scratch line in `fieldOfView`, in front of the `lineOfSight` call:

    const los = (fogHidden && !why && process.env.LOS_FOGSKIP === "1") ? { visible: true, clearance: Infinity, occludeAt: null, dist: distM } : lineOfSight({ ... });

    LOS_MEMO=0 node PERF/look/look-fogskip.mjs . 24

## Not shown

- What share of an act's look on prod these take away. Prod's own reading on 24 November was a 2.0 s median, which includes the wait for a worker, orient and the Office's work around the engine.
- How often two looks share a standpoint to the float.
- The grid's real cost inside the engine (it was tried as a wrapper).
