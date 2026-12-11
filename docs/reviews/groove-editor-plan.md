# Plan: "Make your own groove" (note editor)

Status: **backlog, not started.** Idea from the nephew on 2026-12-11, while playing the showcase build. Build only after the freeze ends, with the owner's go. Do not touch the showcase tag `show-2026-12-11`.

## What he asked for
He looked at the lines (lanes) where the notes fall and asked whether he could place drum notes there himself, to make his own song and play it.

## Goal
Let the player build a short groove or song by tapping notes onto a grid, preview it, save it, and then play it like any other song (Results, Progress, practice tools, wait mode, loop, speed).

## MVP scope
- New screen "Make a groove" (entry from Songs and Home). Landscape, phone-fit at 800x360 CSS px minimum.
- Grid: one row per drum piece of the current kit (kick, snare, hi-hat closed/open/pedal, toms, crash, ride), 16th-note columns, 1 to 4 bars, 4/4 only at first.
- Tap a cell to add a note, tap again to remove it. Touch targets 48 px; if the grid is too dense, scroll horizontally per bar and keep the row labels pinned.
- Tempo (40 to 200 BPM), number of bars, and a loop playback preview with the existing drum sounds and the metronome click.
- Tap the on-screen pads or play the real kit to **record** notes into the grid (optional second step, after tap entry works).
- Bar tools: clear bar, copy bar to next, undo and redo.
- Save with a name. The saved item appears in the Songs list with a "Mine" label and plays through the normal Play flow. Edit and delete from the Songs list.

## Data and architecture
- Store as a normal chart in the existing song store (IndexedDB), generated in memory in the same internal chart format the importers produce. No audio stems; play with the click track only, the same path as the "Click only" choice on Song start. Verify first that a song without audio plays end to end.
- Reuse `src/chart` types and the lane mapping; the editor writes notes via the same kit-to-lane map, so a kit change does not corrupt saved grooves (store the piece id, not the MIDI note).
- Included in backup and restore (songs.json / song records), no new storage rule needed; check `docs/reviews/storage-rules.md`.
- Mark origin as `source: "editor"` in the song record so the Songs list can label it and the importer paths stay unchanged.

## Hard constraints
- Do not change timing, judge, transport, calibration or MIDI code (`src/audio`, `src/game`, `src/midi`). The editor only produces charts and plays them through the existing path.
- Use the design tokens and components. No orange or red UI outside CTAs. No `shadowBlur` or per-frame gradients in `src/render/`. Text 14 px minimum (16 px where it is read at distance). Contrast 4.5.
- English UI only. No copyrighted content. Everything stays on the device.

## Acceptance checks
1. A 2-bar rock beat built by tapping appears in Songs, plays, and scores 100% when played back exactly with the virtual pads.
2. Reload and reinstall (backup and restore) keep the groove.
3. Changing the kit preset does not break an existing groove.
4. Runs at 60 fps on the phone while the grid is open and while playing a saved groove (p95 under 20 ms at 4x CPU throttle in `check:ui`).
5. `npm run build`, `npm test` and `npm run check:ui` pass; timing code diff is empty.

## Open questions for the owner
- Record from the pads and kit as well as tapping, or tapping only for the first version?
- Time signatures other than 4/4 and swing: later or never?
- Should a made groove count towards Progress and streaks, or be marked "free play"?

## Relation to the plan
Close to master-plan M9 (curriculum and lesson generator, sections 6 and 8): the editor and the generator both produce synthetic charts, so share one "synthetic chart to song record" function. Suggested order: editor MVP first (tap entry, save, play), then record-from-pads, then hook the generator into the same screen as "start from a template".
