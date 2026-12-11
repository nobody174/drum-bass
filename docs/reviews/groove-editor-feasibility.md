# "Make your own groove": feasibility check against the code

Date: 2026-12-11. Read-only check of `docs/reviews/groove-editor-plan.md` against `main` (b6ab687). Nothing was built or run; every answer below comes from reading the code. Verdict: **feasible without touching `src/audio`, `src/game` or `src/midi`**, in 4 small blocks. Five plan assumptions need changing (marked **Fix**).

## 1. Can an audio-less song be saved, listed, played, scored and backed up today?

| Step | Today | Evidence |
|---|---|---|
| Save | Yes. `saveImported` accepts `audio: []`; the record gets `stems: []`. | `src/storage/songs.ts` |
| List | Yes. The summary carries `stems`, `difficulties`, `format`. | `src/storage/db.ts` `summarizeRecord` |
| Play | Yes. With no stems Play loads a silent WAV and runs the click from `meta.tempoMap` / `startBpm`. PrePlay shows "No audio is stored ... metronome click". | `Play.tsx:480-483`, `PrePlay.tsx:198`, `silentWav.ts` |
| Score | **Runs, but never ranked.** No stems makes the default mix "click only" (`params.ts:82`), and `ranked = mix !== "clickonly"` (`Play.tsx:519`). Results then shows the "practice" chip, no grade, no best, and Progress stores `practice: true`. **Fix:** a one-line UI rule in `Play.tsx`: ranked also when the song has no audio (or `format === "editor"`). `src/game` is not involved. |
| Back up | Probably, by reading `backup.ts`: export loops over `rec.stems` (none), the validator accepts 0 stems. But `format` is a strict list (`FORMATS` at `backup.ts:564`): an unknown value rejects the whole file. **Fix:** add the new value there. The validator also rebuilds each record from known fields only, so any new field (for example `source`) would be silently dropped on restore. |
| Tests | **None exist** for an audio-less song in storage, backup or Play (grep found none). Block 1 adds them. |

**Fix to the plan:** do not add a `source` field. Add `"editor"` to `ChartFormat` (`src/chart/types.ts`) and to `FORMATS` in `backup.ts`; the Songs list already receives `format`, so "Mine" needs no new field. Old backups stay valid. A backup holding an editor song would not import on a build older than this change (one phone: low risk).

## 2. What can build a chart from a grid

Charts are canonical `NoteEvent { timeSec, piece, velocity }` with a tempo in `meta` (`startBpm`, `tempoMap`, `beatsPerBar`, `lengthSec`). `remapToKit` already moves pieces the kit lacks at play time, so saving the **piece id** (not a MIDI note) is already the design; a kit change cannot corrupt a groove (plan check 3 holds).

Reusable as is: `NoteEvent`/`ImportedSong` types, `sortNotes`, `dedupeNotes`, `PIECE_SORT` (`laneMap.ts`), `songTempo` (reads `meta`), `remapToKit`, `saveImported`, `playHit`, `createTransport`, `setClickTrack`.
Not usable: `lanePiece` (Clone Hero lanes), `createTempoMap` (MIDI ticks).

Missing (all new, pure, testable):
1. `gridToNotes(grid, bpm, beatsPerBar)` and `notesToGrid(notes, meta)` (edit by reading notes back; no extra stored state if times sit exactly on the 16th lattice and `meta.lengthSec = bars * barSec`).
2. `buildEditorSong(draft): ImportedSong` with `format: "editor"`, `audio: []`, `delayMs: 0`, one difficulty.
3. `SongStore.saveEditorSong(draft, id?)`: create, and **update by id**. Today `saveImported(..., replaceDuplicate)` matches by title and artist, so a rename would create a copy. An edit must also clear that song's `bestByDifficulty` (the score scale changes with the notes).
4. A preview player (see risks) and, in block 4, a quantizer for recorded hits.

**Fix:** the grid cannot offer hi-hat closed / open / pedal rows. A chart note has only `piece: "hihat"`, and the zone is chosen by the player's hit. One hi-hat row; open hi-hat needs a chart and judge change, out of scope.

## 3. Route, shell and the 800x360 fit

- **Route:** new `groove` id in `ROUTE_IDS` (`routes.ts`), a `case` in `app.tsx`, `navIdFor("groove") = "library"`, and treat it as full screen like `play` and `start` (no rail, a Back button). Entry: an "Make a groove" choice under Songs > Add songs (`Library.tsx`). `routes.test.ts` and `shell.test.ts` change.
- **Width:** without the 64 px rail the screen is 800 wide. Label column 64 + padding 32 leaves 704 px, so **14 cells of 48 px**. A 16-step bar (768 px) does not fit; an 8-step bar (384 px) does, with the next bar peeking in.
- **Height:** 331 to 360 px. A 48 px toolbar row leaves about 270 px, so 5 rows of 48 px. The real kit has 8 pieces (384 px).
- **Fix:** a 16th-note grid with 48 px cells does not fit in either direction. Recommended layout: tools in a 56 px side column; bar numbers as a pinned top row; **8th-note grid by default** (one bar, no scrolling), a 16th toggle that scrolls horizontally inside the bar with the labels pinned; rows ordered kick, snare, hi-hat, toms, crash, ride, scrolling vertically for the last two. A rock beat needs only the first three rows. Needs a phone check in block 2.
- **Too short:** a 2-bar groove at 120 BPM lasts 4 s, so a run ends before it starts. Plan the editor for up to **16 bars** with "copy bar to next" and "repeat pattern to N bars" (the plan said 1 to 4).

## 4. Files that change

New: `src/groove/` (grid, buildSong, preview, record), `src/ui/GrooveEditor.tsx` plus `src/ui/groove/*`, `src/styles/groove.css`, their tests.
Edited: `src/chart/types.ts` (one union member), `src/storage/backup.ts` (`FORMATS`), `src/storage/songs.ts` (`saveEditorSong`), `src/routes.ts`, `src/app.tsx`, `src/ui/Library.tsx` (button, "Mine" badge, Edit), `src/ui/Play.tsx` (ranked rule), maybe `src/ui/PrePlay.tsx` (hide the difficulty badge for "Mine"), `scripts/check-ui.mjs` (new route), `docs/reviews/storage-rules.md` (a note, no new key).
**`src/audio`, `src/game` and `src/midi`: no change needed.** The editor only calls their exported functions (`playHit`, `createTransport`, the drum-input subscription) and produces ordinary songs. Storage rules hold: no key, store or DB version change.

## 5. Blocks (all planned, not started)

1. **Chart builder and song record.** `src/groove` grid/notes/buildSong, `format: "editor"` in types and backup, `saveEditorSong` (create, update, reset bests), the Play ranked rule. Tests: grid-to-notes round trip, tempo meta, remap on another kit, audio-less save/list/delete, backup export/import with an editor song, ranked rule. Phone check: import a generated backup zip containing a sample groove, play it with the pads, see grade and best.
2. **Tap grid and preview.** Route, screen, 8th/16th toggle, tempo and bars, undo/redo, clear and copy bar, loop preview with click (clock from the transport, hits from `playHit`). Tests: grid reducer, routes, shell. Phone check: build a 2-bar rock beat, 48 px targets, one-hand use, 60 fps (check:ui p95 under 20 ms at 4x throttle).
3. **Save, list, edit, delete, backup.** Name field, "Mine" badge, Edit loads notes back into the grid, delete as today. Tests: update keeps the id, edit clears the best, restore keeps the groove, kit change does not break it. Phone check: save, play to 100%, reload, backup, clear, restore, change the preset.
4. **Record from pads and kit.** Count-in loop, overdub, quantize to the grid from the existing drum input. Tests: quantizer. Real-kit check.

## 5b. Found while building block 1: light backups carry no songs

"Kits and settings only" exports no songs (`sums = mode === "everything" ? ... : []`), so grooves made in the editor are saved only in an "Everything" backup. They are tiny and cannot be re-imported, so this should change in block 3. It is not a one-line fix: a light file that suddenly contains songs would make **Replace** delete every imported song and keep only the grooves. Block 3 needs a rule (for example: light backups include editor songs, and Replace only replaces songs of the kinds the file carries) with tests, and the Data screen text must say so. Until then the Data screen should tell the player to use "Everything" to keep grooves. The test in `backup.test.ts` documents the current behaviour.

## 6. Risks and open questions (with recommendation)

Risks: preview timing uses a timer-driven lookahead (a few ms jitter; not scored; Play stays exact). Editing resets that song's best, and Progress keeps stale best rows for it. Notes on a piece the kit lacks are remapped at play time, so two notes can land on one piece at the same time; the editor should show only the kit's pieces and mark extras. A one-hit-per-lane run could farm stars (irrelevant on a private tool).

| Question | Recommendation |
|---|---|
| Record from pads, or tap only first? | Tap only first (blocks 1 to 3); record is block 4. |
| Time signatures and swing? | 4/4 only. 3/4 later (`beatsPerBar` exists). No swing in v1. |
| Count towards Progress, or "free play"? | Count as a normal ranked run (grade, stars, best, streak), labelled "Mine". A practice chip on his own song would feel wrong. |
| Maximum length? | 16 bars, with copy and repeat tools (not 4). |
| Grid resolution? | 8th by default, 16th toggle. |
| Hi-hat zones? | One hi-hat row; open hi-hat is a later chart change. |
| Artist and difficulty on the record? | Artist "My groove"; a single difficulty "medium"; the Songs card shows "Mine" instead of the difficulty badge. |
| Does an edit reset the best? | Yes, with a one-line warning before saving. |
| Where does it start? | Songs > Add songs > "Make a groove"; a Home shortcut later. |
