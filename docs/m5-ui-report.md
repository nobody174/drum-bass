# M5 UI report: practice controls (speed, A-B loop, wait mode, hide pieces)

Files: `src/ui/Play.tsx`, `PrePlay.tsx`, `Results.tsx`, `src/ui/play/{practice.ts,practice.test.ts,PracticeDock.tsx,params.ts,params.test.ts,PadRow.tsx}`, `src/render/{lanes.ts,kitView.ts,kitGeometry.ts}`, `src/styles/play.css`. Screenshots (800x360 headless, synthetic demo only): `docs/img/m5-*.png`. No edits in `src/audio`, `src/game` or `src/storage`.

## What it does
- **Pre-play** "Practice" panel: speed slider 25-120% (5% steps, big value, 50/75/100 presets), Wait mode checkbox ("The song waits for you to hit the next note"), "Practice only these pieces" checklist (pieces of the song after remap, kit order; unchecked = not shown, not scored; the last piece cannot be unchecked). Remembered per song in `localStorage drum-bass.practice.<songId>` (try/catch). Play link carries `r=` (rate), `w=1`, `h=a,b` (hidden); old links without them mean 100%, no wait, nothing hidden.
- **Play dock** (above the pad row, shown in ready/playing/paused): `-` / value / `+` speed (5% steps, live, no interruption: `transport.setRate` + `judge.setRate`); tapping the value or "Practice" opens a drawer with 50/75/100 presets, "Set A here / Set B here / Clear" and a chip per piece (tap = hide/show live, `judge.setHiddenPieces`, renderers drop the lane/rings and dim the piece). Progress bar with draggable A and B handles (48 px hit area, pointer capture, arrow keys nudge 0.5 s, shift 2 s), playhead and loop region. Both renderers also draw the loop region on their top progress bar.
- **Loop**: commit snaps to beats via `snapLoopToBeats` (min 1 s, toast otherwise). When the loop is set and the playhead is outside it, the transport seeks to A. Each wrap is detected synchronously in `tick()` (see review fixes) and the toast "Pass N: 91%" comes from `judge.lastPass()`. Pause menu shows "Finish" while a loop is active or in wait mode.
- **Wait mode**: fixed per run (judge `mode: "wait"`). Each frame `createWaitMode().update(songTime, judge.pendingNotes(), hits)`; `completed` notes go to `judge.resolveWaited`; on `hold` the transport is paused (and seeked to `holdAtSec` if more than 5 ms off), a red "Hit: kick + hi-hat" pill shows, required pieces pulse (kit view: pulsing ring + fill; lanes: highlighted lane + white box at the hit line); on `run` the transport resumes. Pause/Resume/loop wrap/Restart reset the hold state.
- **Persistence across Pause/Resume/Restart**: speed, hidden pieces and loop live in refs that survive a rebuild; they are re-applied (rate before play, loop, hidden) on every run build. Live changes are written to localStorage and to the address bar (`history.replaceState`, no rebuild).
- **Results**: loop/wait sessions show cumulative totals plus the last pass; "Practice run: Speed 75% - Wait mode - 4 loop passes - hidden: snare. Not recorded as a best score."
- **Renderers**: new `setHidden(flags)`, `setLoop(a,b)`, `setRequired(flags)` (flags are read live, no copies). Notes with judge state 3 (hidden) / 4 (skipped) are not drawn (also fixed in `selectRings`, tested). Hot loop stays allocation-free; reduced motion gives static highlights, no pulse.
- Hit timing: a MIDI event's receipt delay (real seconds) is multiplied by the rate before it is subtracted from song time (chart seconds). `outputLatencyMs` is NOT passed to the judge (Play already subtracts it via the transport).

## Best scores (storage owner action)
Any run that used speed != 100%, wait mode, a loop, or hidden pieces is NOT recorded as a best. `bestByDifficulty` is keyed by `Difficulty` only and the backup importer (`src/storage/backup.ts`) drops unknown keys, so suffix keys (e.g. `easy-wait`) would silently vanish from backups and Library. To get separate practice bests the storage owner must add e.g. `bestPractice?: { wait?: number; slow?: Record<Difficulty, number> }` to `SongRecord`, `setBestScore(id, score, difficulty, kind)`, the backup validator, and `displayBest`. Then Results can call it with `practice.wait` / `practice.minRate < 1`.

## Verified
- `npx tsc --noEmit` clean; `npx vitest run`: 494 tests in 33 files pass (new: `practice.test.ts` rate steps, hidden set, per-song parse, handle math, snap, practice flag; params tests for r/w/h and old links; kitGeometry test for states 3/4).
- Headless Chrome (own port, synthetic demo): Pre-play practice panel with per-song memory (localStorage `{"rate":0.75,"wait":true,"hidden":["snare"]}`), Play URL carries `r=0.75&w=1&h=snare`, wait mode held and showed "Hit: kick + hi-hat" in lanes and kit view, Set A / Set B created a beat-snapped loop (2.0 s - 4.0 s), a wrap produced the toast "Pass 1: 0%", hide chip struck through and dimmed the pad and lane, kit view and lanes switched live, Results show the practice line and no best saved, no console errors, no horizontal overflow at 390x800 (Play and Pre-play).

## NOT verified
- Real audio at other speeds (headless audio is silent); pitch/position continuity is the audio agent's part.
- Touch dragging of handles (mouse/keyboard logic only; pointer capture + `touch-action: none` are in place), and frame rate on a phone.
- Wait mode with real hits: only synthetic pad taps; the hold-at-note feel and the resume latency (pause is applied on the next animation frame, up to ~16 ms before the note) are untested by a player.
- Count-in beat numbers at rates != 100% (beat length is the chart tempo; the audio engine decides the real count-in length).
- When A and B are close (< ~1 s of a long song) the two 48 px handles overlap; use the Set A/B buttons or nudge with keys.

## Review fixes (round 2)
1. **Loop scoring**: `tick()` reads the transport's synchronous `loopWraps` counter (fallback: songTime jumping back more than 0.25 s while a loop is active; helper `detectWrap`). On a wrap it calls `judge.resetFrom(loopStart, {passEnd: loopEnd})` in the same frame, re-reads songTime (post-wrap) and only then runs wait mode and `judge.update`, so no note of the new pass can be missed with the old time. `onLoop` is no longer used; the "Pass N" toast is raised in the same place. Test: simulated wrap sequence in `practice.test.ts`.
2. **Speed**: `changeRate` awaits `transport.setRate`, which resolves with the effective rate; `judge.setRate`, the min/max practice flags, the saved rate and the shown value follow only then. While rendering the speed buttons and presets are disabled and the value shows "Rendering...". If the device limits the speed (`transport.rateLimit`), a one-line notice appears in the drawer and as a toast; the initial rate of a run is corrected the same way. A refused rate is never applied.
3. **Wait hold + loop commit**: `waitTransportAction(action, holding, transport.state, resuming)` makes `runWait` resume whenever wait mode says run but the transport is not playing (also after a loop commit cleared the hold), so the song cannot freeze. Tested.
4. **Finish**: new `Judge.finishAt(songTime)` resolves only pending notes up to the last played position; Pause > Finish uses it (natural song end still uses `finish()`). Results shows "Session totals over all passes played; notes after your last position are not counted", the last pass, and "-" instead of a grade F when nothing was played. The old "remaining notes become misses" text is gone.
5. **Wait strays**: in wait mode `Judge.hit()` is ignored (no stray count, no event); Results says timing and strays are not measured in wait mode. Test updated.
6. **Handles**: commit only when the pointer moved at least 4 px; a tap does nothing; `pointercancel` reverts; with only A set, dragging moves the A marker (no loop is fabricated) via `onMoveA`; handles use a ref so a fast tap cannot leave a stuck drag; minimum handle distance in seconds is derived from the bar width (`minLoopForHandles`), and the A hit area extends left, the B hit area right, so they never stack.

## Review fixes (round 3)
1. **Wait + loop**: `judge.pendingNotes(max, beforeSec)` (new optional arg); while a loop is active Play passes `loopB - 1e-6`, so wait mode never sees a note on or after B and never parks the transport at B (which disarmed the loop). Safety net in `checkWrap`: if the playhead is already >= B + 0.1 s with a loop active, Play seeks to A, re-sets the loop and closes the pass. Tested with a note exactly on B.
2. **Arming with output latency**: `loopInside(heard, a, b, latencySec, rate)` = heard >= a and heard < b - latency x rate (the transport arms from its audio position). Otherwise Play seeks to A. Boundary tested with 100 ms.
3. **Rate notice**: shown whenever effective differs from requested by more than 0.4 points, in either direction (`rateNoticeText`, includes `rateLimit.reason`).
4. **Coalesced taps**: each +/- steps from the pending target, buttons stay enabled, only the newest request's result is applied; the pending value is shown with "Rendering...". Headless check: ten "-" taps from 100% end at 50%.
5. **Initial rate**: no `setRate` at load when the transport already is at the wanted rate; a refused initial rate is persisted (URL and saved settings) once known.
6. **Hits after a wrap**: the input handler runs the same `checkWrap` as `tick()` before `judge.hit`.

## Phone checklist
1. Pre-play: drag the speed slider, tap 50/75/100, check the big value; toggle Wait mode and uncheck a piece; go Back and into the song again: settings are remembered.
2. Play at 75%: music slows without pitch change and without a gap; `-`/`+` change speed live while playing; the notes still reach the line on the beat.
3. Tap Practice: Set A at one bar, Set B 2-4 bars later; the loop starts, the toast shows "Pass N: xx%" on every wrap; drag the A and B handles with a finger (48 px targets, no page scroll); Clear removes the loop and the song carries on.
4. Hide the snare chip mid-song: its lane/ring disappears, pad is dimmed, no misses are counted for it; unhide brings it back.
5. Wait mode: song parks at the note, "Hit: ..." pill and highlighted lane / pulsing ring; hit it and the song resumes; chords need every piece.
6. Combine: wait + loop + 50% + hidden pieces, switch Lanes/Kit view, Pause, Resume, Restart: all settings stay.
7. Results: practice line shown, "Not recorded as a best score"; a normal 100% run still records New best.
8. Portrait: dock wraps to two rows, no horizontal scroll; rotate back to landscape.
9. Reduced motion (Android accessibility setting): no pulsing prompt or rings.
10. Settings > set a nonzero Output latency (e.g. 120 ms), then loop a section: passes 2+ must NOT show a wall of misses (first notes of each pass are judged normally).
11. Change speed while playing: the value shows "Rendering..." and +/- are disabled until done; no rate is applied before the new audio is ready. On a low-memory phone a "device limits the slowest speed" notice may appear.
12. Tap a loop handle without dragging: nothing changes. Drag with a finger, and cancel by dragging off the screen edge: loop reverts. With only A set, dragging A just moves A.
13. Wait mode, hold at a note, then Set A/B (loop commit): the song must continue, not freeze.
14. Pause > Finish in a loop session: Results show session totals and the last pass, not an F.
15. Wait mode ON with a loop whose end falls on a note: the loop keeps wrapping, the note on B is only played in the next pass, passes count up.
16. Set an output latency (e.g. 100 ms), then press "Set B here" close to the end of a section: the loop still arms (the song jumps back to A).
17. Tap speed "-" many times quickly: the value jumps to the final target with "Rendering...", then settles; no dropped taps.
