# The cost of a look: the kept sight line and the early stop

*POS-1523 (the same ground as POS-1315). The benches in this folder, and what they measured on the build.*

A look (`openYourEyes`) walks a sight line over the ground to every mark in range, about 2,000 of them, to tell 12. Two changes in `tools/world-engine.mjs` take most of that walk away without changing an answer:

- **The kept sight line.** `lineOfSight` keeps each answer it has walked: per heightfield object, then per standpoint, then per target. A second look from the same place asks the ground almost nothing. A first look from a new place gains nothing from it.
- **The early stop.** `lineOfSight` takes `firstBlock` and stops at the first sample that blocks the line. `fieldOfView` asks for it only when the explain read is off and the mark is not a signal, the two places where the closest call (`clearance`, `occludeAt`) is told.

The condition on both was identical answers. `tools/sight-lines-identical.test.mjs` holds it.

## What was measured

**All of it is the engine alone** (`openYourEyes` or `fieldOfView` called directly on the published world), on one core of a Windows desktop, Node 25, on 10 December 2026. The world is `WORLD/world-state.json` as of `500253176` (3,582 marks, 2,188 with a place); the engine's code is as of `aaba03b7c` (what has changed in it since is one comment). **Read the milliseconds as ratios between rows.** None of it has run inside an Office.

`look-memo.mjs`, 23 standpoints, medians. The four ways are taken in turn at every standpoint, in one process:

| Way of looking | A first look | A second look, same place | Same place, next crossing | Answers |
|---|---|---|---|---|
| The whole walk (nothing kept, no stop: the engine as it stood) | 608 ms | 660 ms | 639 ms | |
| The early stop alone | 361 ms | 404 ms | 392 ms | identical |
| The kept line alone | 513 ms | 14 ms | 16 ms | identical |
| **Both (the build)** | **347 ms** | **16 ms** | **19 ms** | identical |

"Identical" is one hash over every radial and telling of a way's 69 looks, equal across the four ways. A first look with the kept line alone is the whole walk plus the keeping, so read its 513 ms against 608 ms as this run's noise, not as a gain.

`look-anatomy.mjs`, 24 looks, means per look (`fieldOfView` alone):

| | Terrain lookups (`elevationAt` calls) |
|---|---|
| The whole walk | 279,479 |
| A first look, the build | 139,008 |
| A repeat look, the build | 1,677 |

A look there walked a mean of 1,676 sight lines and told 12 marks. A repeat look's lookups are the ones `fieldOfView` makes itself: one for each mark's own height and one for the standpoint.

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

The whole walk costs the mark count to a power of about 1.5 across these rows (6.5 times the marks, 17 times the look). The early stop takes between a third and a half off it at every size, and a first look still grows faster than the marks do. A repeat look grows about in step with them (3 ms to 19 ms).

**What the kept lines cost in memory** (the heap after a forced collection with each look's own result let go, beside a control with nothing kept, which moved it by 0.1 MB or less):

| | Lines kept from one standpoint | Heap they hold | A line |
|---|---|---|---|
| A look | median 1,967, the most 1,974 | median 0.42 MB, the most 0.55 MB | about 220 bytes |
| An explain read from the same standpoint, on top (every line asked again without the stop) | about as many again | median 0.35 MB, the most 0.50 MB | about 190 bytes |

One heightfield keeps at most 60,000 lines (`SIGHT_LINES_KEPT`), which measured 15.3 MB when full of plain looks and 13.3 MB when full of explain reads. On this world that is about the last 30 standpoints of plain looks. The standpoint longest unlooked-from goes first, whole; a standpoint that alone fills the budget keeps what it has and walks the rest. Why the budget counts lines and not standpoints is in the comment above the constant.

**Beyond the test, once:** the build was run beside `origin/main`'s engine (an untouched copy of `tools/` at `500253176`) over 132 looks: 24 standpoints at two crossings, a first and a repeat look each, plus explain reads, looks with no budget and looks under moved dials. All 132 were identical in the marks told and their order, the radial, the telling and the whole field of view.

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
- How often two looks share a standpoint to the float. The kept line helps only then.
- How long a heightfield object lives in an Office worker, which is how long its kept lines can help.
- The grid's real cost inside the engine (it was tried as a wrapper).
