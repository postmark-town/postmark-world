# The cost of a look: the kept sight line and the early stop

*POS-1523 (the same ground as POS-1315). The benches in this folder, and what they measured on the build.*

A look (`openYourEyes`) walks a sight line over the ground to every mark in range, about 2,000 of them, to tell 12. Two changes in `tools/world-engine.mjs` take that walk down without changing an answer: a repeat look from the same place loses nearly all of it, and a first look about half (279,479 terrain lookups to 139,008).

- **The kept sight line.** `lineOfSight` keeps each answer it has walked: per heightfield object, then per standpoint, then per target. A second look from the same place asks the ground almost nothing. A first look from a new place gains a little too: about a fifth of its lines are to a point and a top that an earlier mark in the same look already had (marks that share a place), and those are answered from the line the first of them kept.
- **The early stop.** `lineOfSight` takes `firstBlock` and stops at the first sample that blocks the line. `fieldOfView` asks for it only when the explain read is off and the mark is not a signal, the two places where the closest call (`clearance`, `occludeAt`) is told.

The condition on both was identical answers. `tools/sight-lines-identical.test.mjs` holds it.

## What was measured

**All of it is the engine alone** (`openYourEyes` or `fieldOfView` called directly on the published world), on one core of a Windows desktop, Node 25, on 10 December 2026. The world is `WORLD/world-state.json` as of `500253176` (3,582 marks, 2,188 with a place); the engine's code is as of `aaba03b7c` (what has changed in it since is comments). **Read the milliseconds as ratios between rows.** None of it has run inside an Office.

`look-memo.mjs`, 23 standpoints, medians. The four ways are taken in turn at every standpoint, in one process:

| Way of looking | A first look | A second look, same place | Same place, next crossing | Answers |
|---|---|---|---|---|
| The whole walk (nothing kept, no stop: the engine as it stood) | 608 ms | 660 ms | 639 ms | |
| The early stop alone | 361 ms | 404 ms | 392 ms | identical |
| The kept line alone | 513 ms | 14 ms | 16 ms | identical |
| **Both (the build)** | **347 ms** | **16 ms** | **19 ms** | identical |

"Identical" is one hash over every radial and telling of a way's 69 looks, equal across the four ways. The kept line alone is quicker on a first look too (513 ms against 608 ms), and that is a gain, not noise: of the lines a look asks for, about a fifth repeat a target the same look has already walked. So the build's first look owes most of its saving to the early stop and a share of it to the kept line; the lookups below split it.

Terrain lookups (`elevationAt` calls), 24 looks, means per look (`fieldOfView` alone). `look-anatomy.mjs` prints the first, fourth and fifth rows; the second and third are from a scratch probe that counts the same way from the same standpoints, each way on a world of its own:

| | Terrain lookups | Of the whole walk |
|---|---|---|
| The whole walk | 279,479 | |
| A first look, the early stop alone | 170,087 | 61% |
| A first look, the kept line alone | 231,345 | 83% |
| A first look, the build | 139,008 | 50% |
| A repeat look, the build | 1,677 | 0.6% |

A look there asked for a mean of 1,676 sight lines, 1,365 of them different, and told 12 marks. A repeat look's lookups are the ones `fieldOfView` makes itself: one for each mark's own height and one for the standpoint.

`look-bench.mjs`, 24 looks per row, medians. Each row is the published world cut back to the marks dated on or before a date:

| Marks dated on or before | Marks | The whole walk | A first look, the build | A repeat look, the build |
|---|---|---|---|---|
| 15 August | 553 | 39 ms | 27 ms | 3 ms |
| 15 September | 1,141 | 71 ms | 40 ms | 3 ms |
| 15 October | 1,543 | 135 ms | 82 ms | 5 ms |
| 1 November | 2,630 | 301 ms | 150 ms | 8 ms |
| 15 November | 2,866 | 439 ms | 205 ms | 13 ms |
| 1 December | 3,321 | 580 ms | 311 ms | 16 ms |
| 10 December | 3,582 | 663 ms | 350 ms | 19 ms |

The whole walk costs the mark count to a power of about 1.5 across these rows (6.5 times the marks, 17 times the look). The build takes between a third and a half off a first look at every size (the early stop's saving and, inside it, the kept line's share for marks that share a place), and a first look still grows faster than the marks do. A repeat look grows about in step with them (3 ms to 19 ms).

**What the kept lines cost in memory.** The lines are counted in the memory itself (a scratch copy of the engine with the memory exposed; the engine has no such export), not taken from a look's own counts. The heap is read after a forced collection with each look's result let go, beside a control with nothing kept, which moved it by 0.01 MB.

| From one standpoint | Lines asked | Lines kept | Heap they hold | A kept line |
|---|---|---|---|---|
| A look | median 1,968, the most 1,974 | median 1,598, the most 1,603 | median 0.39 MB, the most 0.57 MB | about 260 bytes |
| An explain read from the same standpoint, on top (every line asked again without the stop) | the same | median 1,591 more | median 0.31 MB more, the most 0.50 MB | about 220 bytes |

A look keeps fewer lines than it asks for because marks that share a point and a top share a line: the world's 2,188 placed marks stand at 1,771 different points.

One heightfield keeps at most 60,000 lines (`SIGHT_LINES_KEPT`). At 260 bytes a line that is 15.6 MB, and at 220 bytes 13.2 MB. Measured with the budget full: 15.2 MB after plain looks (58,758 lines held) and 13.3 MB after explain reads alone (58,650 lines). A full budget held 42 standpoints of plain looks: about 37 at 1,600 lines each, and more where a standpoint out of town sees fewer marks. The standpoint longest unlooked-from goes first, whole; a standpoint that alone fills the budget keeps what it has and walks the rest. Why the budget counts lines and not standpoints is in the comment above the constant.

**The budget is per heightfield object, per isolate.** The engine's memory is its own in every worker thread and every browser tab. The Office keeps one assembled world per ref and runs read workers, each its own isolate, so its ceiling is about 15 MB times (workers + 1) for each ref, not one 15 MB (read in the Office's source, not measured there).

**Beyond the test.** The test compares this engine with its seam off against the same engine with it on, so it cannot see a change the seam does not switch. That gap was checked from outside, twice, against `origin/main`'s own engine at `500253176`:

- By the builder: 132 looks (24 standpoints at two crossings, a first and a repeat look each, plus explain reads, looks with no budget and looks under moved dials). All identical in the marks told and their order, the radial, the telling and the whole field of view.
- By an independent reviewer: 386 looks (the explain read in both orders, actors, an entered stack, budgets, every dial) and 12,000 sight lines asked directly. No difference.

## Two trials that were not built

Measured on 10 December 2026 against earlier trial code (world as of `9e99814b9`), same desktop, and not run again on the build. Ratios only.

| Trial | A look | Against | Answers |
|---|---|---|---|
| The terrain as a 5 m grid (`look-grid.mjs`: a wrapper from outside, no engine change) | 87 ms for a new look, once the grid near it is filled | about 1,360 ms | the same 12 marks told in 48 of 48 looks; the telling word for word the same in 31 |
| Skipping the sight line for a mark fog already hides (`look-fogskip.mjs`, with a scratch edit) | 430 ms | 523 ms (with the early stop) | **the same 12 marks told in 24 of 24 looks; the telling the same in only 7** |

Neither gives identical answers. The grid shifts wording and is a design call. The fog skip is the next section.

## Why the fog skip is not answer-identical

`fieldOfView` walks the sight line for every mark in range, fog-hidden or not, and records `occluded: !los.visible` on its row. The counts then split the unseen marks by that flag: `counts.occluded` counts every row that is `occluded` and not a signal, and `counts.fogHidden` counts only rows that are unseen **and not occluded**. A mark hidden by both fog and land is counted "behind the ground". Skip its sight line and it moves to "lost to fog". `renderTelling` prints both numbers. One look, skip off then on:

    (1141 marks in view of 1968 in range · 743 behind the ground · 84 lost to fog)
    (1141 marks in view of 1968 in range · 325 behind the ground · 502 lost to fog)

So the skip is exact for **which marks are told** and changes **a line the telling prints**. Whether that line may change is a design call. To keep it exact, the counts would have to stop telling the two apart, or the line would have to be walked anyway. The early stop already takes the land-hidden marks' share of that walk.

The build keeps the walk, and `tools/sight-lines-identical.test.mjs` holds it there: on invented ground, a mark hidden by fog and by land must still count behind the ground.

## Running them again

From the repo root. Each script reads the published world from `WORLD/`, writes nothing and uses one core. They switch the two savings through the engine's own test seam (`__sightSeam`), in one process; the engine reads no environment.

    node PERF/look/look-memo.mjs . 24       # the four ways of looking, side by side (about 1.5 minutes)
    node PERF/look/look-anatomy.mjs . 24    # what a look spends its terrain lookups on (about half a minute)
    node PERF/look/look-bench.mjs . 24      # a look at seven sizes of the world (about 1.5 minutes)
    node PERF/look/look-grid.mjs . 48       # the terrain as a grid: a trial, not built (a few minutes)

`look-fogskip.mjs` needs one scratch, uncommitted line in `fieldOfView`, in place of the start of the `lineOfSight` call:

    const los = (fogHidden && !why && globalThis.LOS_FOGSKIP) ? Object.freeze({ visible: true, clearance: Infinity, occludeAt: null, dist: distM }) : lineOfSight({ ... });

    node PERF/look/look-fogskip.mjs . 24

## Not shown

- What share of an act's look on prod these take away. Prod's own reading on 24 November was a 2.0 s median, which includes the wait for a worker, orient and the Office's work around the engine.
- How often two looks share a standpoint to the float. Past the marks that share a place within one look, the kept line helps only then.
- How long a heightfield object lives in an Office worker, which is how long its kept lines can help. A door that assembles its world afresh for every call keeps nothing from one call to the next.
- What the kept lines hold in a real Office: the figure above is one heightfield in one isolate.
- The grid's real cost inside the engine (it was tried as a wrapper).
