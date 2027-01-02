// viewer-shell-css.test.mjs — the 2D viewer's shell CSS is exported in three
// slices, and the page still emits the same bytes it always did (WLD-144, W2;
// WLD-105: "Where the World exports a thing, import it").
//
// The 3D view kept a copy of three slices of 2D's `STYLE` string: the `.wv` root
// rule, the `.wv-extent*` rules and the `.wv-enter` rules, and its copy drifted.
// `spectator/viewer.mjs` now exports each slice (WV_ROOT_CSS, WV_EXTENT_CSS,
// WV_ENTER_CSS) and `STYLE` interpolates it at the slice's original place. These
// tests hold that nothing 2D emits moved:
//
//   1. The STYLE text 2D actually emits is obtained through the real emission
//      path: `mountViewer` assigns `styleTag.textContent = STYLE` and appends the
//      tag to its host; a minimal DOM stub captures that text at the append and
//      aborts the mount there. (Nothing is reconstructed from the source.)
//   2. Its sha256 is compared with a digest pinned from main's emitted STYLE,
//      computed at the base commit by a separate route (below).
//   3. Each constant appears in the emitted STYLE exactly once, between the
//      neighbours it sat between.
//   4. Importing the viewer in node touches no browser global.
//
// No resident data is read here.
//
// THE PINNED DIGEST. A changed CSS byte, a changed comment or whitespace, or a
// reordered interpolation changes the digest and fails test 2. A future,
// INTENDED change to STYLE must update the pin knowingly: recompute it the way
// the provenance below says and say why in the PR.
//
// One thing is masked before hashing. STYLE also interpolates HOME_COLUMN_CSS
// (spectator/home-column.mjs) and MARK_ICON_CSS (spectator/mark-icons.mjs).
// Those belong to other modules and other lanes; hashing their bytes would make
// this test red for an edit to them. Each is replaced, at its place, by a fixed
// token before hashing, so a moved, dropped or doubled interpolation of either
// still fails, but their own CSS is theirs to change.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import test from "node:test";

import { mountViewer, WV_ROOT_CSS, WV_EXTENT_CSS, WV_ENTER_CSS } from "../spectator/viewer.mjs";
import { HOME_COLUMN_CSS } from "../spectator/home-column.mjs";
import { MARK_ICON_CSS } from "../spectator/mark-icons.mjs";

// PROVENANCE. sha256 of the masked STYLE that main's `spectator/viewer.mjs`
// emitted at base commit 82e2353250d4946e538225353ade9afd36a9dd21 (viewer.mjs
// blob sha256 c905811c…), 106507 bytes (UTF-8). Computed by a one-off script
// that was not this test's code: it wrote `git show 82e23532:spectator/viewer.mjs`
// to a scratch file beside symlinks to the real spectator/ and tools/, ran that
// file's own `mountViewer` under a stub DOM that captured `styleTag.textContent`
// at `appendChild`, masked the two foreign interpolations as below, and hashed.
// A second route agreed byte for byte: cutting the `const STYLE = \`...\`` literal
// out of that file's text and evaluating it with the real HOME_COLUMN_CSS and
// MARK_ICON_CSS. (Unmasked, the same text was 123904 bytes with sha256
// 1a92f751f9ab748dca13dc6c3effaaf00902e4446636d76f62a45edea85880e3; it is not
// asserted, because it moves with the other two modules' CSS.)
//
// RE-PINNED IN THE WLD-144 BATCH (PR #356), because main moved. Main 3cc1d218 (POS-823, the outsider-lens note)
// added the `.wv-lens-note` rules to STYLE, 628 bytes, so the digest above no longer describes main. The pin below is
// sha256 of the masked STYLE that main's OWN `spectator/viewer.mjs` emits at 3cc1d218b0adc250ba423b139ff7d97a920294e9,
// 107135 bytes, measured by the same one-off route as above (the file written beside symlinks
// to the real spectator/ and tools/, its own `mountViewer` under a stub DOM). The same script run on the base
// 82e23532 reproduced the old digest, and run on the batch head gave this digest too: the batch emits main's STYLE
// byte for byte.
//
// RE-PINNED IN POS-779 (World #306, the conversation badge), an INTENDED change to STYLE: the branch adds the badge's CSS
// (a two-line comment and five `.wv-convo-disc` / `.wv-convo-badge` rules, 7 lines, 433 bytes, nothing removed or changed)
// between the existing rules. The pin below is sha256 of the masked STYLE that `spectator/viewer.mjs` at c78042ec8d915e970f7e70f6edf830543c6ebdab
// (blob bb9a2e3d14390161f7ae378cb29d6f1d3a9a0c30) emits, 107568 bytes, measured by the same one-off route as above (the commit's
// `viewer.mjs` written to a scratch file beside symlinks to the real spectator/ and tools/, its own `mountViewer` under a stub DOM,
// the two foreign interpolations masked, hashed): not this test's code, and not computed from the code under test at run time.
// That route, run on main 8a2c13d834d6a7d1475367ff6346ff936b90d3df and on 3cc1d218 above, reproduced the 107135-byte digest
// 94d56a4157be8427e46c0a1854ae319b1aea22cfea64978538491f2b410361a7; a line diff of the two masked texts is exactly those 7 added lines.
//
// RE-PINNED IN POS-779 (World #306, review W1), an INTENDED change to STYLE: the dead rule `.wv-convo.is-aboard` (the class sits on the badge
// wrapper, so it matched nothing) becomes `.wv-convo-badge.is-aboard .wv-convo`, with a one-line comment: 143 bytes added, nothing else moved.
// The pin below is sha256 of the masked STYLE that `spectator/viewer.mjs` at 690822c0df87822eaccbe3963e11100df9b6e3cb (blob
// c442c0bf9f500ddbf37423c8e36780875d6ecad3) emits, 107711 bytes, by the same one-off route (the commit's file written beside symlinks to the
// real spectator/ and tools/, its own `mountViewer` under a stub DOM, the two foreign interpolations masked, hashed), not this test's code.
// The same script reproduced both digests above on their commits: 94d56a41… (107135 bytes) on main 8a2c13d8 and d50d860c… (107568 bytes)
// on c78042ec.
//
// RE-PINNED FOR POS-945 ("In town by mail", the list beside the map), knowingly, over this main (the pin above): STYLE gains the
// `.wv-bymail*` rules, a one-line comment and six rules over 7 lines, 8 added lines in all, 819 bytes (107711 -> 108530), nothing removed or
// changed. The pin below is sha256 of the masked STYLE that `spectator/viewer.mjs` of the POS-945 branch merged with main emits, by the same
// one-off route (the file written beside symlinks to the real spectator/ and tools/, its own `mountViewer` under a stub DOM, the two foreign
// interpolations masked, hashed), not this test's code and not computed from the code under test at run time. That route reproduced the three
// digests it is checked against: 94d56a41… (107135 bytes) on the POS-945 merge-base, ed771ead… (107711 bytes, the pin above) on this main,
// and 37ddf8f8… (107954 bytes, the pin the reviewed head 6f4c906a carried) on that head. A line diff of the masked texts, main to the merge,
// is exactly the 8 `.wv-bymail*` lines and none removed, the same 8 lines the reviewed head added over its own base.
// RE-PINNED IN CORE-127 (World viewer filters, PR #417), an INTENDED change to STYLE: the display-filter opener, its desktop popover and
// its 390 px sheet (`.wv-filters-open`, `.wv-dpanel`, `.wv-dstrip`, `.wv-dfilter-host`) add 4075 bytes of CSS and nothing else moved (a line
// diff of the masked texts, main 6928feab to the head, is added lines only).
// CORE-54's account, as main carries it (Darko 2026-11-20, "4. Small targets"), knowingly, an INTENDED change to STYLE over the pin above: the phone/touch hit-area
// rules (the round map controls and root mark, the tour's three buttons and step dots, the mark bubble's close) and the touch-reach constants' CSS
// neighbours: 1877 bytes added (108530 -> 110407), nothing removed or changed; then the chooser row's 44 px reach (`.wv-choose-row`, one media rule,
// 190 bytes, 110407 -> 110597) when the crowded press's choices joined the phone column (Wright 16:57Z). The digest below was measured by this test's own masked-emission route
// on the CORE-54 branch (the same route the earlier pins' last paragraph names), not by an independent script, and is checked by the test below that the pin
// can fail; the base digest 31265315… (108530 bytes) is what main emitted before the branch.
// RE-PINNED AGAIN FOR CORE-54, knowingly, after merging main 50fbbaf7: the chooser row's media rule MOVED (same bytes, 110597 still) from between CREATURE_CSS
// and `.wv-choose-row.is-convo` to after `.wv-choose-row.is-creature`, because viewer-creature-nameplate pins CREATURE_CSS's neighbours. Only that one line's
// position changed (e6974c7c… -> faa58492…); no rule was added or removed.
// RE-PINNED A THIRD TIME FOR CORE-54 (lead fix, 2026-11-20 20:01Z): the 390 px tour foot FIT. The published 0dae4132/c300 tour frame showed "next" spilling past the card (the 8 step dots at
// 20 px plus skip/back/next at 192 px did not fit the ~160 px beside them). One media block gains 6 lines / 571 bytes (110597 -> 111168), nothing removed or changed: the foot may wrap, the
// actions sit 4 px apart and right-aligned, skip's padding 6 px and back/next 8 px a side (each still at least 44 px wide and 44 px tall). Measured by this test's own masked-emission route.
// RE-PINNED FOR WLD-220 (Wright 2026-11-21 06:17: the tour's last step links /docs/), knowingly, AFTER merging main 01e29a17 (which carries CORE-54's pin above): the WLD-220 branch's ONE added rule,
// `.wv-tour-body a` (the card's blue, underline offset, and a comment), 196 bytes, on top of main's STYLE (111168 -> 111364), nothing removed or moved. Measured by this test's own masked-emission
// route on the merged WLD-220 branch (the same route the pins above name). Alone on its old base the rule was 108530 -> 108726 (955f7eb3...); main has since moved to CORE-54's 111168.
// RE-PINNED FOR THE WLD-220 VISUAL REBUILD (Darko 2026-11-21 18:14/18:15 EST: use the actual visuals; the join flow's theme; fewer, larger words), knowingly, an INTENDED change to STYLE over the pin
// above: the tour's own rules only, every one under `.wv-tour` / `.tv-*` (the join-flow headline, soft text, paper picture panel and progress dots, the picture classes, the control row), +2779 bytes
// (111364 -> 114143), nothing outside the tour touched. Measured by this test's own masked-emission route on the WLD-220 branch (the same route the pins above name).
// RE-PINNED FOR THE WLD-220 FIX (containment of tall cards, the Look around picture): +1410 bytes (114143 -> 115553), again only .wv-tour / .tv-* rules (the card as a bounded
// flex column, its scrolling area, the short-screen reflow, the pointer mark). Whole account over the prior tour's 111364 (main's 111168 plus the earlier 196-byte docs rule): +4189 (2779 + 1410).
// RE-PINNED FOR THE WLD-220 NARROW-SHORT FIX: +134 bytes (115553 -> 115687): the side-by-side reflow's media query gains `and (min-width:640px)` and its comment now names the narrow
// short phone (a 360 x 560 phone keeps one column); nothing else in STYLE moves. Whole account over the prior tour's 111364: +4323. The earlier "+2634" figure here and
// "113998" in tools/viewer-creature-nameplate.test.mjs were stale intermediate measurements (111364 -> 113998 is +2634; the pin that landed was 114143, +2779).
// RE-PINNED FOR THE WLD-220 REAL-PAGE CORRECTION (Darko 2026-11-21 22:01 EST: "the tour needs to take assets directly from the actual world page"): the tour no longer draws pictures, so
// every `.wv-tour-visual` / `.tv-*` rule (the paper panel, the labels, the controls row, the pointer) and the short-screen two-column reflow are REMOVED, and the short-screen block
// is a plain tightening at every width: -2411 bytes (115687 -> 113276). Whole account over the prior tour's 111364: +1912 (the join-flow theme, the bounded scrolling card and the
// compact short-screen block, less the removed picture rules). Only .wv-tour rules move; measured by this test's own masked-emission route.
// RE-PINNED FOR CORE-54 / WLD-220's TOUR ICONS (Darko 2026-11-22 00:31: the card shows the map's own house and resident), knowingly, an INTENDED change to STYLE: the card's icon rows (.tour-line, .tour-slot,
// .tour-ic, all under .wv-tour-body and a comment), +442 bytes (113276 -> 113718), nothing else moved. Measured by this test's own masked-emission route.
// MAIN'S OWN ACCOUNT, kept (CORE-127, refreshed at main 1054c91d): main's pin was d8d98631… at 111168 bytes; CORE-127's STYLE adds 4075 bytes of added lines on top (the merge was line-clean in STYLE),
// so main's count is 111168 + 4075 = 115243 (digest 9966505163…).
// RE-PINNED FOR THE MERGE OF main f4e12a54 (CORE-127 and WLD-211 over this branch): the tour's own net change over main's old 111168 is +2550 bytes (113718 - 111168), all under .wv-tour / .wv-tour-body;
// main's CORE-127 STYLE adds 4075 on top of 111168 (115243). The merge is line-clean in STYLE, so the expected count is 115243 + 2550 = 117793.
// RE-PINNED IN CORE-147 (the icon dropdown, Darko 2026-11-21; accepted pin 6aaf9552), an INTENDED change to STYLE over main's 117793 (digest 932bbdbe…): the icon switches' CSS (`.wv-dlayers`, `.wv-dlayer*`,
// the phone sheet's three columns) adds 1276 bytes of added lines (the 💬 button was markup, not STYLE): 117793 + 1276 = 119069 expected (the merge of main b4e1fa53 is line-clean in STYLE). The digest below is
// the one this test's own masked-emission route printed for the merged tree (run through run-heavy on b4e1fa53 + this branch; full output /var/tmp/core-147-integrate/measure.out); not copied from either side.
// RE-PINNED FOR #5056 (opie: the Telling cards' names are real buttons), knowingly, an INTENDED change to STYLE over main's 119069 (fad76d8d…): two added rules,
// `.wv-pick` (a bare, unstyled button that inherits the card's type) and `.wv-pick:focus-visible` (its keyboard ring), placed after `.wv-card .cname > .wv-chip`;
// +265 bytes of added lines (119069 -> 119334), nothing removed or moved. The digest below is the one this test's own masked-emission route printed for the branch.
// RE-PINNED FOR POS-1563/a (Darko 2026-12-12: the walker's own route colour "with contrast protection"), knowingly, an INTENDED change
// to STYLE over main's 119334 (1f2ffdcd…): one added rule, `.wv-walk-path-halo` (the light halo under each personal route), with its
// two-line comment, placed after `.wv-walk-path`; +352 bytes of added lines (119334 -> 119686, ad4ec134…), nothing removed or moved. The digest
// was the one this test's own masked-emission route printed for the branch (run through run-heavy on c1fd904d + this branch).
// RE-PINNED FOR POS-1380 (Darko 2026-12-05: "Yellow just gets changed to gold everywhere"), knowingly, an INTENDED change to STYLE over main 140c1981's 119334
// (1f2ffdcd…): the market's edge in the darker gold its footprint already wears, `color-mix(in srgb, var(--pm-gold) 78%, #000)`, where a market card,
// relation line or attribute wore --amber-dark. Added after each base rule: a 3-line comment and `.wv-card:where(.t-market)` + `:hover` (480 bytes),
// `.wv-rnode:where(.t-market)` (164), `.wv-attribute:where(.t-market)` (168). Two comments reworded: the tour's "Amber is" -> "Gold is" (-1) and the pips'
// "Amber stays the market default" -> "The market's gold stays the default" (+5). Net +816 (119334 -> 120150); nothing else moved. Measured by a separate
// one-off route (/var/tmp/pos-1380/measure-style.mjs: each tree's own mountViewer under a stub DOM, the two foreign interpolations masked, hashed), which
// reproduced 1f2ffdcd…/119334 on main 140c1981 itself; a line diff of the two masked texts is exactly those changes.
// RE-PINNED FOR THE MERGE OF train/2026-w53 3f60e75e INTO POS-1563 (World #498): both intended changes, POS-1380's gold (120150, 791e6713…)
// and POS-1563/a's halo rule. Measured by this test's own masked-emission route (/var/tmp/pos-1563-integrate/measure-style.mjs), which reproduced
// 791e6713…/120150 on the train itself; the merged tree's masked text is the train's plus exactly the halo rule and its two-line comment,
// +352 (120150 -> 120502, c9e6e937…), nothing else moved.
// RE-PINNED FOR #5342 (the Farsighted Flea: the World map zooms without a wheel), knowingly, an INTENDED change to STYLE over train/2026-w52's 119069 (fad76d8d…):
// two added rules and their comments, nothing removed or moved: `.wv-minimap > svg { touch-action:none; }` after `.wv-minimap`'s own rules (the map takes its
// own pinch), and `.wv-map-zoom` (the Zoom in / Zoom out pair's own flex group) after `.wv-mapctl-tools`; +498 bytes (119069 -> 119567). The digest below is the
// one this test's own masked-emission route printed for the branch. (On main, which also carries #5056's +265, the same two rules make 119334 -> 119832.)
// …AND AGAIN FOR THE #491 REVIEW (2026-12-12): one more added rule, `.wv-map-zoom .ctl[aria-disabled="true"]` (and its :hover), right after
// `.wv-map-zoom`: the glyph and the ring's border dim at the floor or the ceiling, the focus outline untouched; +203 bytes (119567 -> 119770),
// nothing removed or moved; the digest is again the one this test's own masked-emission route printed for the branch.
// RE-PINNED FOR THE #491 CARRY ONTO train/2026-w53 (POS-1616, a merge of lovelyloro's 369da57f into week 53 at 434dbcfd), knowingly: week 53's STYLE
// (120150, 791e6713…, the account above through POS-1380) plus #491's own three rules and their comments, exactly as accounted just above: the map's
// `touch-action:none` with its 2-line comment (+303) and the zoom pair's group with its comment and the dimmed-at-the-end rule (+398), +701 in all
// (120150 -> 120851), nothing else moved. Measured by a separate one-off route (/var/tmp/pos-1616-491/measure-style.mjs: each tree's own mountViewer under
// a stub DOM, the two foreign interpolations masked, hashed), which reproduced 791e6713…/120150 on week 53's tip 434dbcfd itself; a line diff of the two
// masked texts is exactly #491's added lines.
// RE-PINNED FOR THE MERGE OF train/2026-w53 d6600df1 (#510, the #491 carry) INTO POS-1563 (World #498): both features' STYLE, #491's zoom
// (120851, 86901aee…, just above) plus POS-1563/a's halo rule and its two-line comment (+352, accounted above). Measured by this test's own
// masked-emission route (/var/tmp/pos-1563-integrate/measure-style.mjs), which reproduced 86901aee…/120851 on the train at d6600df1 itself;
// the merged tree's masked text is the train's plus exactly the halo rule, +352 (120851 -> 121203), nothing else moved.
// RE-PINNED FOR THE FACE UNDER AN OPEN PILL (lovelyloro, tools/face-over-open-pill.test.mjs), knowingly, an INTENDED change to STYLE over
// main 05d2f0dd's 120150 (791e6713…): one rule added after `.wv-pill .wv-icw`, `.wv-pill-cap .wv-icw { pointer-events:none; cursor:inherit; }`
// (62 bytes with its newline), and its 2-line comment above it (223 bytes): the cap is the pip, so its icon stands down for a resident standing there.
// Net +285 (120150 -> 120435); nothing else moved. Measured by a separate one-off route (each tree's own mountViewer under a stub DOM, the two
// foreign interpolations masked, hashed), which reproduced 791e6713…/120150 on main 05d2f0dd itself.
// RE-PINNED FOR THE MERGE OF train/2026-w53 50707e20 INTO POS-1628 (World #517, which had taken main c7c66b79 with #521): both STYLE accounts
// above, the train's (121203, 862956cd…: #491's zoom and #498's halo) and #521's (+285, the cap rule and its comment). Measured by the same
// masked-emission route (/var/tmp/pos-1628/w53/measure-style.mjs), which reproduced 862956cd…/121203 on the train at 50707e20 and
// 53d7fceb…/120435 on main c7c66b79; the merged tree's masked text is the train's plus exactly #521's three lines, +285 (121203 -> 121488).
// RE-PINNED FOR THE MAP THAT MOVES WITHOUT A DRAG (lovelyloro, tools/map-moves-without-a-drag.test.mjs), knowingly, an INTENDED change to STYLE over
// train/2026-w53 fb9977d0's 121488 (977ac38d…): ten added lines right after the zoom pair's dimmed-at-the-end rule, nothing removed or moved: the move
// buttons' own flex group `.wv-map-move` and its dimmed-at-the-edge rule (dressed exactly as `.wv-map-zoom`'s), with their one-line comment, and the map's
// own focus ring, `.wv-minimap > svg:focus` (no outline for a click) and `:focus-visible` (the amber ring for a keyboard), with theirs; and the
// control row's empty space given back to the map, `.wv-mapctl { pointer-events:none; }` and `.wv-mapctl > * { pointer-events:auto; }`, with their
// two-line comment (a wrapped row's gaps were a dead strip over the map, and a second line of buttons made it taller). Ten added lines, +1004 bytes
// (121488 -> 122492). Measured by a separate one-off route (/var/tmp/map-move/measure-style.mjs: each tree's own mountViewer under a stub DOM, the
// two foreign interpolations masked, hashed), which reproduced 977ac38d…/121488 on the train at fb9977d0 itself; a line diff of the two masked
// texts is exactly those ten lines.
// RE-PINNED FOR THE LATELY RAIL BY KEYBOARD (lovelyloro, tools/lately-more-on-the-page.test.mjs), knowingly, an INTENDED change to STYLE over
// train/2026-w54 28a1dd0be's 122492 (982aa08e…): one selector, `.wv-act-more[disabled]` is `.wv-act-more[aria-disabled="true"]`, +12 bytes
// (122492 -> 122504), because a disabled button lets go of the keyboard. The names wear the cards' own `.wv-pick`, so they add no CSS. Nothing else moved.
// RE-PINNED FOR A PLACE'S OWN FOCUS RING (lovelyloro, tools/region-doors-by-keyboard.test.mjs), knowingly, an INTENDED change to STYLE over main's 122492
// (982aa08e…): `.wv-far-art-hit:focus-visible`'s one-line outline becomes a stroke in the place's own shape, with one rule that darkens the line under it
// and a two-line comment. +444 bytes (122492 -> 122936). Measured by this test's own masked emission; nothing else in STYLE moved.
// AND FOR THAT RING OVER A PART-FADED PICTURE (the same change, Truey's review): two rules on `.wv-art-fade` that leave the ring whole and the picture at its
// share, +141 bytes (122936 -> 123077). Measured the same way; nothing else in STYLE moved.
// WHERE THOSE TWO MEET, in week 54 (main's focus ring joins the train's Lately rail): both changes stand, 122492 + 12 + 585 = 123089 bytes. Nothing else in STYLE moved.
// RE-PINNED FOR THE LINE UNDER "MORE" (POS-2108), knowingly: two rules, `.wv-act-state` and `.wv-act-state:empty`, +103 bytes (122504 -> 122607),
// nothing else moved: the same route gives eb1cd9d4…/122504 on train/y1-w31 b6e4be731, and a line diff of the two masked texts is those two lines.
// WHERE THEY MEET, in the 10 January train (week 54's focus ring joins the line under "more"): every change stands, 122492 + 12 + 585 + 103 = 123192 bytes. Nothing else in STYLE moved.
// RE-PINNED FOR THE TELLING'S SWITCH IN WORDS (POS-2180, lovelyloro, tools/telling-card-names-on-the-page.test.mjs), knowingly, an INTENDED change to STYLE
// over train/y1-w32's 123192 (c7a216dd…): `.wv-nav .wv-telling-toggle` is as wide as the longer of its two wordings instead of a 2.1rem square, its comment gains two sentences,
// and two rules beside it lay both wordings in one cell and show the true one.
// +343 bytes (123192 -> 123535). Measured by this test's own masked emission; nothing else in STYLE moved.
// RE-PINNED FOR READABLE REFUSALS (POS-2176, tools/viewer-refusal-messages.test.mjs), knowingly, an INTENDED change to STYLE over main's 123077
// (3b3656fc…): only while the room plate's exit row holds a refusal or the dungeon's ask, the plate is two columns and a line under them and the row
// lends its children to it (four rules over six lines, and a four-line comment); and the walk's note gets its close (two rules over three lines, and a one-line comment). Fourteen
// added lines, none removed, +1773 bytes (123077 -> 124850). Measured as this test measures: each tree's own mountViewer emission under a stub DOM,
// HOME_COLUMN_CSS and MARK_ICON_CSS masked, sha256 of the result. On main at 7f972607 that gives 3b3656fc…/123077 (the pin it replaces), and a line
// diff of main's masked text against this change's is exactly those fourteen added lines.
// WHERE THESE MEET, in week 54 (main's readable refusals, +1773, join the train's Lately rail, +12): both changes stand, 123089 + 1773 = 124862 bytes. Nothing else in STYLE moved.
// AND IN THE 10 JANUARY TRAIN (week 54's readable refusals join the line under "more"): every change stands, 123192 + 1773 = 124965 bytes. Nothing else in STYLE moved.
// AND IN THE 17 JANUARY TRAIN (the 10 January train's readable refusals join the Telling's switch in words): every change stands, 123535 + 1773 = 125308 bytes. Nothing else in STYLE moved.
const PINNED_MASKED_STYLE_SHA256 = "591a2036f1e53be02859a8f4bd965cb31d02d9d4a092393e32bd493220d0a1fd";
const PINNED_MASKED_STYLE_BYTES = 125308;

const HOME_TOKEN = "\u0000HOME_COLUMN_CSS\u0000";
const ICON_TOKEN = "\u0000MARK_ICON_CSS\u0000";

// What mountViewer writes into its <style> tag, via the real path.
function emittedStyle() {
  const STOP = new Error("style captured");
  let captured = null;
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  globalThis.document = { createElement: (tag) => ({ tag, textContent: "" }) };
  const host = {
    classList: { add() {} },
    appendChild(el) {
      if (el.tag === "style") { captured = el.textContent; throw STOP; }
    },
  };
  try {
    mountViewer(host);
  } catch (e) {
    if (e !== STOP) throw e;
  } finally {
    if (had) Object.defineProperty(globalThis, "document", had); else delete globalThis.document;
  }
  assert.equal(typeof captured, "string", "mountViewer wrote a <style> text");
  return captured;
}

function mask(style) {
  let s = style;
  for (const [css, token] of [[HOME_COLUMN_CSS, HOME_TOKEN], [MARK_ICON_CSS, ICON_TOKEN]]) {
    const parts = s.split(css);
    assert.equal(parts.length, 2, `${token.slice(1, -1)} is interpolated exactly once`);
    s = parts.join(token);
  }
  return s;
}

const sha256 = (s) => createHash("sha256").update(s, "utf8").digest("hex");
const count = (hay, needle) => hay.split(needle).length - 1;

const STYLE = emittedStyle();
const MASKED = mask(STYLE);

test("emitted bytes: the STYLE 2D emits is byte-for-byte main's (pinned digest)", () => {
  assert.equal(Buffer.byteLength(MASKED, "utf8"), PINNED_MASKED_STYLE_BYTES, "same length as main's");
  assert.equal(sha256(MASKED), PINNED_MASKED_STYLE_SHA256, "same bytes as main's");
});

test("emitted bytes: the pin can fail (a changed byte, a reordered interpolation)", () => {
  const ok = (s) => sha256(s) === PINNED_MASKED_STYLE_SHA256 && Buffer.byteLength(s, "utf8") === PINNED_MASKED_STYLE_BYTES;
  assert.equal(ok(MASKED), true, "control: the real text passes");
  // one CSS byte
  assert.equal(ok(MASKED.replace("opacity:.8; }", "opacity:.9; }")), false, "a changed CSS byte is caught");
  assert.equal(ok(MASKED.replace("--amber:#e8c56a", "--amber:#e8c56b")), false, "a changed default is caught");
  // a comment, whitespace
  assert.equal(ok(MASKED.replace("/* the door, on the card it belongs to */", "/* the door */")), false, "a changed comment is caught");
  assert.equal(ok(MASKED.replace(".wv-enter:hover {", ".wv-enter:hover  {")), false, "a changed space is caught");
  // a reordered interpolation: swap the extent and enter slices at their places
  const swapped = MASKED.split(WV_EXTENT_CSS).join("\u0001E").split(WV_ENTER_CSS).join(WV_EXTENT_CSS).split("\u0001E").join(WV_ENTER_CSS);
  assert.notEqual(swapped, MASKED, "control: the swap changed the text");
  assert.equal(ok(swapped), false, "a reordered interpolation is caught");
  // the foreign interpolations too
  const home = MASKED.split(HOME_TOKEN).join("\u0001H").split(ICON_TOKEN).join(HOME_TOKEN).split("\u0001H").join(ICON_TOKEN);
  assert.equal(ok(home), false, "swapping HOME_COLUMN_CSS and MARK_ICON_CSS is caught");
});

test("slices: each constant appears in the emitted STYLE once, between its neighbours", () => {
  for (const [name, css] of [["WV_ROOT_CSS", WV_ROOT_CSS], ["WV_EXTENT_CSS", WV_EXTENT_CSS], ["WV_ENTER_CSS", WV_ENTER_CSS]]) {
    assert.equal(typeof css, "string", `${name} is a string`);
    assert.equal(count(STYLE, css), 1, `${name} appears exactly once`);
  }
  // the root rule is the very first thing STYLE says, and ends where the next rule starts
  assert.ok(STYLE.startsWith("\n" + WV_ROOT_CSS + "\n.wv * { box-sizing:border-box; }\n"), "root first, then `.wv *`");
  // the extent rules sit after `.wv-chip.dim` and before `.wv-cluster`
  assert.ok(STYLE.includes(".wv-chip.dim { opacity:.6; }\n" + WV_EXTENT_CSS + "\n.wv-cluster {"), "extent between chip.dim and cluster");
  // the door sits after the plaque's company rules and before the cross sheet
  assert.ok(
    STYLE.includes(".wv-int-plaque > .wv-int-company:first-child { margin-top:0; }\n" + WV_ENTER_CSS + "\n.wv-cross-sheet.is-far .wv-walk-enter {"),
    "enter between the plaque and the cross sheet",
  );
  const at = (css) => STYLE.indexOf(css);
  assert.ok(at(WV_ROOT_CSS) < at(WV_EXTENT_CSS) && at(WV_EXTENT_CSS) < at(WV_ENTER_CSS), "root, then extent, then enter");
});

test("slices: what each one holds", () => {
  // root: the one `.wv { … }` rule, comments and all
  assert.ok(WV_ROOT_CSS.startsWith(".wv { --night:#14171d;") && WV_ROOT_CSS.endsWith("min-height:100vh; }"));
  assert.equal(count(WV_ROOT_CSS, "\n.wv "), 0, "a single rule: nothing else selected on .wv");
  assert.ok(WV_ROOT_CSS.includes("/* ember — \"this is you\""), "its comments travel with it");
  assert.ok(WV_ROOT_CSS.includes("/* COMMONS MARKS WEAR POSTMARK GOLD"), "the gold comment travels with it");
  // extent: four rules
  assert.deepEqual(
    WV_EXTENT_CSS.split("\n").map((l) => l.slice(0, l.indexOf(" {"))),
    [".wv-extent", ".wv-extent svg", ".wv-extent svg rect, .wv-extent svg polygon", ".wv-extent-t"],
  );
  // enter: the comment line, the door, its hover, its disabled state
  assert.deepEqual(
    WV_ENTER_CSS.split("\n").filter((l) => !l.startsWith("  ")).map((l) => (l.startsWith("/*") ? l : l.slice(0, l.indexOf(" {")))),
    ["/* the door, on the card it belongs to */", ".wv-enter", ".wv-enter:hover", ".wv-enter[disabled]"],
  );
});

test("defaults: amber and gold stay as the defaults, on .wv; nothing seasonal is baked in", () => {
  // the defaults, exactly as main has them
  for (const decl of ["--amber:#e8c56a;", "--amber-dark:#b8964a;", "--pm-gold:#e8c48b;", "--pm-gold-bright:#f6dcae;", "--you:#e0654a;"]) {
    assert.equal(count(WV_ROOT_CSS, decl), 1, `${decl} is a default on .wv`);
  }
  // a host's season frame overrides these on the actual .wv: so no other rule in
  // the shell redefines them, and none of the three slices reaches for :root,
  // the calendar, or a media query
  for (const prop of ["--amber:", "--amber-dark:", "--pm-gold:", "--pm-gold-bright:"]) {
    assert.equal(count(STYLE, prop), 1, `${prop} is defined once in the whole emitted STYLE (the .wv default)`);
  }
  assert.equal(count(STYLE, ":root"), 0, "no :root promotion anywhere in the emitted STYLE");
  for (const css of [WV_ROOT_CSS, WV_EXTENT_CSS, WV_ENTER_CSS]) {
    assert.equal(/:root|@media|\bDate\b|\bnew Date|getMonth/.test(css), false, "no :root, media query or calendar logic");
  }
  // the extent and enter slices define no custom property of their own: they
  // read the root's, so the host's override reaches them
  for (const css of [WV_EXTENT_CSS, WV_ENTER_CSS]) assert.equal(/(^|[\s;{])--[\w-]+\s*:/.test(css), false, "reads the root's variables, defines none");
  assert.ok(WV_ENTER_CSS.includes("border:1px solid var(--amber-dark)") && WV_ENTER_CSS.includes("color:var(--amber)"));
});

test("import purity: spectator/viewer.mjs imports in node with no DOM and touches no browser global", () => {
  // A fresh process, with every browser global booby-trapped: reading one at
  // import time (even through `typeof`) records it. The three slices must come
  // out as plain strings with nothing read from a page.
  const VIEWER_URL = new URL("../spectator/viewer.mjs", import.meta.url).href;
  const probe = `
    const trap = ["window", "document", "navigator", "localStorage", "sessionStorage", "location",
      "requestAnimationFrame", "HTMLElement", "customElements", "history", "screen"];
    const touched = [];
    for (const k of trap) Object.defineProperty(globalThis, k, { configurable: true, get() { touched.push(k); return undefined; } });
    const m = await import(${JSON.stringify(VIEWER_URL)});
    process.stdout.write(JSON.stringify({ touched, kinds: [typeof m.WV_ROOT_CSS, typeof m.WV_EXTENT_CSS, typeof m.WV_ENTER_CSS, typeof m.mountViewer] }));
  `;
  const out = execFileSync(process.execPath, ["--input-type=module", "-e", probe], { encoding: "utf8", timeout: 60_000 });
  assert.deepEqual(JSON.parse(out), { touched: [], kinds: ["string", "string", "string", "function"] });
});
