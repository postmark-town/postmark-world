# CORE-351 · FIX round frames: the current owner in sight, and an unread owner record on a phone

These use the same invented household and synthetic world as `../before/` (Tern Hollow: rig-moss, rig-wren; Reed End: rig-reed; Lantern Row: rig-pica), plus two more invented things from the candidate's test. Nothing here is a picture of the town.

## The two renderers

- **base** — World `95ce117019ebfc720ff43d95078a038cd5abdc5c`
- **candidate** — `9e27fbc8c97c0c8644554ccbd999966d24bb1e50` (the FIX commit, on top of `bacd3b63`)

`sources.txt` lists the blob ids: `viewer.mjs` and `mark-icons.mjs` differ between the pins; `server.mjs` and `tools/page-machine.mjs` are identical.

## How the frames were taken

- **Driver:** `capture-fix.mjs`. It is a capture driver, not a test, and it lives outside the tree.
  - It was derived from `../before/capture.mjs`, which is unchanged and is still the source of the earlier frames.
  - It adds CUP and BOWL, copied row for row from `tools/owned-beside-made-page.test.mjs` at the candidate.
  - It imports nothing that only the candidate has.
  - It looks for the unread note by its words, so it measures both pins the same way.
- **Same input:** both renderers got the same payload. `base-payload.json` and `candidate-payload.json` are byte-identical.
- **On screen** means what the candidate's test means by it: laid out, not under `[hidden]`, visible, inside the viewport, and topmost at its centre (`elementFromPoint`). Each frame's measurements are in `*-manifest.json`.
- **Selection:** columns were opened with the page's own instrument (`window.__pmViewer.select`), not a press on the map. No unread frame involves any press.
- **No overlays:** no tour or drawer is open in any frame.
- **Unrelated to this issue:** the red "walk-ledger could not be read" line under "Lately" on the desk comes from the stub rig. It looks the same at both pins.

## 1 · A thing given since the settlement, in sight

**The cup** (`rig-reed/a-green-cup`): its record prints `owned_by: rig-pica`, and the household's owned row serves `owner: rig-wren`.

| width | base (before) | candidate (after) |
|---|---|---|
| 1400 | `base-desktop-in-sight-cup-previous-owner.png`: no "yours"; **owned by rig-pica**, the earlier owner | `candidate-desktop-in-sight-cup-previous-owner.png`: "yours"; **owned by rig-wren**; kicker rig-reed and the maker's own words unchanged |
| 390 | `base-phone-in-sight-cup-previous-owner.png` (same as at 1400) | `candidate-phone-in-sight-cup-previous-owner.png` (same as at 1400) |

**The bowl** (`rig-reed/a-clay-bowl`): its record prints no owner, and the owned row serves `owner: rig-moss` (the actor).

| width | base (before) | candidate (after) |
|---|---|---|
| 1400 | `base-desktop-in-sight-bowl-no-printed-owner.png`: **no owner line** | `candidate-desktop-in-sight-bowl-no-printed-owner.png`: **owned by you** |
| 390 | `base-phone-in-sight-bowl-no-printed-owner.png` | `candidate-phone-in-sight-bowl-no-printed-owner.png` |

## 2 · Owner record unread where the Telling cannot be seen

In each case `owned_unavailable` was served and nothing was selected or pressed. "Note on screen" is the manifest's `mapLine.seen`, and `noteWordsAnywhereOnScreen.seen` agrees with it in every frame.

| case | base (before) | candidate (after) |
|---|---|---|
| 390 (Telling `display:none`) | `base-phone-owner-record-unread-map-line.png`: note on screen **false**, and its words are nowhere on screen | `candidate-phone-owner-record-unread-map-line.png`: note on screen **true**, on the existing map-side line |
| 390, the received jug's column open | `base-phone-owner-record-unread-column.png`: "owned by you", no qualification | `candidate-phone-owner-record-unread-column.png`: "owned by you" and an **owner record** fact, on screen **true** |
| 390, `owned: []` (empty fallback) | `base-phone-owner-record-unread-empty.png`: **false** | `candidate-phone-owner-record-unread-empty.png`: **true** |
| 1400, Telling folded (as a desk opens) | `base-desktop-owner-record-unread-folded.png`: **false** | `candidate-desktop-owner-record-unread-folded.png`: **true**, on the same line at the map's side |

The desk with its Telling open is unchanged: the note is still under the cards (`../desktop-owner-record-unread.png`), and the candidate's test asserts that the map-side line does not repeat it.

`../before/candidate-phone-owner-record-unread.png` is kept as taken. It shows `bacd3b63`, where the phone had no visible qualification, and this round replaces that state.
