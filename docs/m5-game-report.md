# M5 game logic: wait mode, A-B loop, hidden pieces, playback rate

Code: `src/game/judge.ts`, `wait.ts`, `loop.ts`, `index.ts` (re-exports everything). Tests: `src/game/practice.test.ts` (41) plus the unchanged `judge.test.ts`.

## Rate and latency
- Windows (35/70/120 ms) are REAL ms. Song time is chart seconds advancing at `rate`, so chart-time windows = ms/1000 * rate.
- `latencyMs` (input) and new option `outputLatencyMs` are real ms, scaled by `rate` the same way. Same sign convention: positive = hits arrive late.
- `JudgeEvent.deltaMs` is real ms (chart delta / rate), so the histogram and early/late tendency stay comparable across rates.
- `judge.setRate(r)` (clamped 0.05..4, invalid ignored) takes effect for later hits/updates. At rate 1 with no extras the behavior is bit-identical to before.

## Hidden pieces
- `judge.setHiddenPieces(set)` (or option `hiddenPieces`). Pending notes of hidden pieces get `state = NOTE_HIDDEN (3)`: not judged, not scored, never a miss, excluded from `total`.
- `judge.hit()` on a hidden piece returns `{kind: "stray", ignored: true}`: not counted, `onEvent` not fired.
- Notes already hit/missed before hiding keep their result. Un-hiding: future notes pending, passed notes `NOTE_SKIPPED (4)`.
- Renderers: `state` indexes the ORIGINAL note array. Either skip `NOTE_HIDDEN` (and `NOTE_SKIPPED` if desired) or use `judge.visibleNotes()` + `judge.visibleIndices()` (index map into original/state), or `filterNotes(notes, hidden)`.

## resetFrom, per-pass stats
- `judge.resetFrom(songTime, {passEnd?})`: with `passEnd` (loop end), still-pending notes before it become misses first so the finished pass is complete. Then the pass is frozen (`lastPass()`), pending notes before `songTime` become `NOTE_SKIPPED`, non-hidden notes at/after `songTime` become pending again (state and per-note result cleared), combo = 0, `passes++`.
- `judge.snapshot()`: stats of the current pass (incl. strays). `judge.lastPass()`: the pass just closed (null before first wrap), use for "last pass: 82%". `judge.statsSince(t)`: per-note results of the current pass for notes at/after t (no strays).
- Overall `summary()` is CUMULATIVE over passes: every judged event counts again; `total = events + still pending`; `accuracy` is over all events. Hit/miss history of earlier passes is not erased. Looped runs should not be ranked for best scores.
- Recommended loop wrap: `judge.resetFrom(loop.startSec, {passEnd: loop.endSec})`, read `judge.lastPass()`.

## Wait mode
- `createWaitMode({chordWindowMs=60, graceMs=120, leadMs=25})` returns `{update, reset}`.
- `update(songTime, judge.pendingNotes(), hitsSince)` returns `{action, requiredPieces, holdAtSec, completed}` (`completed` is an additive field).
- Head = first pending note; group = notes within chordWindowMs of it. Hold when `songTime >= head - leadMs` and group incomplete; `holdAtSec = head.timeSec` (park the transport there). Hits count if piece is in the group and (hit songTime >= head - graceMs, or currently holding). Other pieces and stale hits are ignored, no penalty, no reset. Any order, across calls. Leftover hits in the same call carry on to the next group.
- UI must call `judge.resolveWaited(piece, timeSec)` for each `completed` note (scores perfect, `waited: true`, no timing data so histogram/mean delta unaffected). Wait mode wants `new Judge(notes, {mode: "wait"})`: `update()` never misses, `hit()` is only a stray (feed hits to WaitMode instead). Call `waitMode.reset()` and `judge.resetFrom()` on restart/seek/loop wrap. Completed notes are remembered, so a slow UI does not double count.
- Early hits within graceMs complete the group before any hold happens (song never pauses for a player who is on time).

## Scoring and best-score bookkeeping (UI/storage owner action)
- `JudgeSummary` now has `mode: "play" | "wait"` and `waited`. Wait-mode accuracy is 100 by construction (every note hit); the Results screen should show a "Wait mode" badge and not a grade as an achievement.
- `src/storage` was not touched. Required: best-score records must be keyed or tagged by `mode` (and ideally rate 1.0, no hidden pieces, no loop). Suggested rule: only `mode === "play"`, `rate === 1`, no hidden pieces, no loop are eligible for `setBestScore`.

## Loop helpers
- `normalizeLoop(a, b, duration, minLenSec = 1)`: orders, clamps to [0, duration], returns null if shorter than min or invalid.
- `snapLoopToBeats(a, b, duration, tempoMap?, {unit: "beat"|"bar", beatsPerBar, minLenSec})`: snaps both ends to the nearest beat/bar of the tempo map (bars counted from the first point, tempo-change beats restart at the change). `beatTimes()` is exported. `loopForSection` was not built.
- Also added: `judge.pendingNotes(max=64)` (visible pending, time order).

## Unverified
- Nothing exercised with the real UI/transport yet; hold pause precision depends on the transport's seek/pause granularity (leadMs 25 is a guess).
- Whether latency offsets should include output latency in `Judge` or stay folded into song time by the transport: if Play already subtracts output latency from songTime, do not also pass `outputLatencyMs`.
- Renderer behavior for the new state values 3 and 4 is up to the UI agent.
- Bars in `snapLoopToBeats` ignore time-signature changes.
