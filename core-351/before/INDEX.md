# CORE-351 · before and after frames

Every frame shows the same invented household (Tern Hollow: rig-moss, rig-wren; Reed End: rig-reed; Lantern Row: rig-pica) on the same synthetic world and stub office. The ground is a blank stub sheet. These are not photos of the town.

## The two renderers

- **base** — World `95ce117019ebfc720ff43d95078a038cd5abdc5c`
- **candidate** — `bacd3b636b8aff09f308ac3bd6605436bebed6fe`

Source hashes are in `sources.txt`: `viewer.mjs` and `mark-icons.mjs` differ; `server.mjs` and `tools/page-machine.mjs` are identical.

## How the frames were taken

- **Driver:** `capture.mjs`, a capture driver, not a test, kept outside the tree. It uses the tree's own playwright, `tools/page-machine.mjs` and `spectator/server.mjs`. Its fixture is the candidate's (copied from `tools/owned-beside-made-page.test.mjs` at bacd3b63), and it imports nothing that only the candidate has.
- **Same input for both:** both renderers were handed the same payload (`*-payload.json`), including the `owned` shelf, which the base ignores.
- **What each frame shows:** read off the page into `*-manifest.json` (the column's kicker, icons, meanings and facts, and `iconsOf` for each thing).
- **Selection:** each column was opened with the page's own selection instrument (`window.__pmViewer.select`), not a press on the map.
- **No overlays:** no tour or drawer is open in any frame.

## The after frames

The candidate's after frames are the earlier set at `../` (from commit ed82aec6), and are reused unchanged:

- `desktop-received-owned-by-you.png`, `phone-received-owned-by-you.png`
- `desktop-given-owned-by-other.png`, `phone-given-owned-by-other.png`
- `desktop-owner-record-unread.png`

## Before at base, beside after at candidate

| case | base (before) | candidate (after) |
|---|---|---|
| **Received, not made** (the blue jug, on `owned`) at 1400 | `base-desktop-received.png`: the thing icon only, no "yours". "owned by you" comes from the record's own print, because the jug is in the read's sight. | `../desktop-received-owned-by-you.png`: wears "yours" ("your household made it, or owns it now"), "owned by you" |
| Received at 390 | `base-phone-received.png` (as at 1400) | `../phone-received-owned-by-you.png` |
| **Made, given away** (the reed chair, on `published`) at 1400 | `base-desktop-given.png`: "yours" in the old words ("your household's mark"), "owned by rig-pica" | `../desktop-given-owned-by-other.png`: "yours" in the new words, "owned by rig-pica" |
| Given at 390 | `base-phone-given.png` | `../phone-given-owned-by-other.png` |
| **Owner record unread** (`owned_unavailable` served) at 1400 | `base-desktop-owner-record-unread.png`: the Telling, opened by a real click on its toggle, ends with no note | `../desktop-owner-record-unread.png`: the note is under the cards |
| Unread at 390 | `base-phone-owner-record-unread.png` | `candidate-phone-owner-record-unread.png` |

**The 390 unread pair:** these show the limit, not a difference. Below 720px the viewer hides the Telling (`.wv-nav, .wv-view { display:none }`) at both pins. At the candidate the note is in the page but not on a phone's screen (`candidate-manifest.json`: `noteInDom: true`, `noteOnScreen: false`). No control was added to reach it.

## Not pictured, asserted only in the candidate's test

- The received thing out of sight (the far bell): not drawable at the base, which has no row for it.
- The kept lamp: unchanged.
- The backed arch: not "yours" at either pin.

## Added in the FIX round (candidate `9e27fbc8`)

Everything above stays exactly as it was taken. The FIX round's evidence is in `../fix/` (see `../fix/INDEX.md`), with the same pins method and an identical input for both renderers:

- **In sight, given since the settlement:** the cup prints an earlier owner and the bowl prints none, against the owner the household's row serves. Both are shown at 1400 and 390.
- **Owner record unread where the Telling cannot be seen:**
  - at 390 on the map line, in an open column, and with an empty shelf;
  - at 1400 with the Telling folded.

`candidate-phone-owner-record-unread.png` above shows the state at `bacd3b63` and is kept as taken. At `9e27fbc8` the phone shows the qualification on screen: see `../fix/candidate-phone-owner-record-unread-map-line.png`.
