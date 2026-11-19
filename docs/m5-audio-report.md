# M5 audio: tempo with pitch preserved + A-B loop

## API (src/audio/transport.ts, additive)

- `readonly rate` (1 = normal, clamped to 0.25..1.2), `readonly durationSec` (chart seconds, now on the interface).
- `setRate(rate): Promise<number>`: works while playing or paused and resolves with the EFFECTIVE rate (also `rate`). `songTime` stays in chart seconds and advances at `rate` chart-seconds per real second. Count-in clicks, the click-only metronome and `setMetronome` scale with it. Calls closer than 250 ms are coalesced (last wins) and every pending promise resolves with the same final effective rate. The effective rate is the request clamped to 0.25..1.2 and to the memory budget. It never rejects: after a failed render it resolves with the rate that is really playing. `load()` resets rate to 1 and clears the loop.
- `rateLimit: { minRate, budgetBytes, reason }`: slowest rate this device can render right now, with a user-facing sentence (`reason` is null when unlimited), e.g. "Slowest possible on this device: 40% (memory budget 600 MB)." While playing at a stretched rate the old copy counts toward the peak, so `reason` may say "Pause to change speed further".
- `loopWraps: number`: wraps since `setLoop` as seen by `songTime`. It increments at exactly the instant `songTime` wraps back (output latency included) and is readable synchronously each frame, so the UI should compare it with its last seen value instead of relying on `onLoop` timing.
- `createTransport(ctx, { tempoEngine, memoryBudgetBytes, rateDebounceMs })`: all optional.
- `setLoop(startSec | null, endSec?)`, `onLoop(cb({startSec,endSec,wraps})) => unsubscribe`.
- Extra on `createTransport(ctx, { tempoEngine })`: injectable engine (default WSOLA).

## Engine choice (evidence)

| Option | Verdict |
|---|---|
| (a) `AudioBufferSourceNode.playbackRate` alone | Rejected: pitch follows speed. Kept only at rate 1. |
| (b) `<audio>` + `preservesPitch` via MediaElementSource | Rejected. Each stem would be its own element with its own decoder clock: no sample-accurate start, no shared position, `currentTime` is coarse and drifts against `AudioContext.currentTime`. Four or five stems cannot be kept aligned to a few ms, and the click track could not be scheduled against them. This is reasoning from the platform model; it was not measured on a phone. |
| (c1) SoundTouch in an AudioWorklet | Rejected for now. The worklet cannot read AudioBuffers, so every stem's PCM must be copied into it (doubling memory) or fed through SharedArrayBuffer (needs COOP/COEP headers, not available on the current hosting). Per-stem worklets also drift apart. Also needs a dependency. |
| (c2) **Pre-rendered WSOLA buffers (chosen)** | Own implementation, no dependency. Stretched buffers play through the normal buffer-source graph, so stems, loop and click stay on the audio clock. |

Why stems stay sample-aligned: the splice plan is computed once from a mono reference (sum of all stems) and applied identically to every stem (`tempoEngineCore.ts`). Test: stem B = 0.5 x stem A gives output B == 0.5 x output A to 5 decimals, and an inverted channel stays inverted.

The engine sits behind `TempoEngine` in `tempoEngine.ts`; swapping it needs no transport change.

## How it behaves

- Not playing: old stretched copy is freed first, then the new one is rendered; `play()` waits for it.
- Playing: old speed keeps running while rendering, then a gapless swap: old sources `stop(T)`, new sources `start(T)` at the matching buffer offset, T = now + 50 ms on the audio clock. Position is continuous (tested). The metronome may lose at most one tick at the swap.
- Rate 1 uses the decoded originals; the stretched copy is released.
- Loop: native `AudioBufferSourceNode` loop (`loopStart/loopEnd`), wrapping sample-accurately on the audio thread, so it is truly gapless and all stems wrap together. `songTime` wraps by arithmetic on the heard position (`ctx.currentTime - outputLatency`). `loopWraps` and `onLoop` use the same heard position, so they flip when `songTime` wraps (an earlier version compared the raw clock and fired one output latency early). `onLoop` callbacks are still delivered from a 25 ms poll and can lag by up to that; `loopWraps` has no lag. The click track and count-in are scheduled on the audio clock like the buffers, so they carry no latency term and stay aligned with the audio; they also wrap with the loop.
- Seek inside the loop keeps looping; seek past the loop end plays on without wrapping; seek before it arms. `setLoop` while playing updates the live sources without restarting.

## Measurements (desktop Node, not a phone)

- Plan computation, 4 min at 50%: about 0.6 s (40k frames). Synthesis is cheaper per stem. Everything (similarity reference, plan, synthesis, final clamp) is time-sliced to 8 ms and yields via `setTimeout`; the reference is cached per loaded song, so rate taps no longer redo it. Measured on this desktop for a full render of 2 stereo groups x 240 s at 50%: 3.3 s total, longest synchronous slice 10.2 ms. Expect several times slower on a phone, still sliced.
- Pitch (zero-crossing) within 4 Hz of 440 Hz at 0.5, 0.75 and 1.2; RMS level within 5%.
- Click timing: energy centroid of isolated clicks within 8 ms of the ideal position at 0.5 and 0.75 (search tolerance 6 ms).

## Limits

- Memory (revised, see "Memory" below): the first version stretched every stem separately and needed far too much RAM. It now holds one buffer per mix group.
- Latency: a rate change takes the render time (about 1 to 3 s on desktop, unknown on a phone) before taking effect.
- WSOLA weaknesses: at strong slow-downs transients can smear or double (copies scatter by up to about +-12 ms at 50%); sustained bass can get slightly warbly. The 24 ms window is a transient-versus-bass compromise (`DEFAULT_WSOLA` in `tempoEngineCore.ts`, tunable).
- Timing error against the ideal map is bounded by 6 ms but is not zero; it does not accumulate.
- Loop assumes stems have equal length; a shorter stem would wrap at its own end.
- Output latency is subtracted in chart seconds as `latency * rate`; the calibration wizard was calibrated at rate 1.

## Memory (grouped buffers)

Correction: the first version of this report said the cost was "about 3x one stem". That was muddled. The real figure was about 3x the total of the originals (originals plus a per-stem stretched copy that is 2x as long at 50%).

Change: stems whose gain is identical in every mix mode (`groupStemsByMix` in `stems.ts`, using `planMix` semantics) are summed into one buffer at load. Typically that is two groups, drums and everything else; with a `full` stem present it is three. Mix switching only moves group gains, so per-role gains and mix changes behave as before. Each multi-stem group is soft-limited once at load (`softLimit`: identity up to 0.9, tanh knee that stays below 1), so rate 1 and stretched playback carry identical samples. Limits: the full mix is still drums group + backing group summed at the output, as before, so two loud groups can still clip there; single-stem groups are untouched. Stretching works on the group buffers directly (the splice plan comes from the sum of the groups, applied identically to both), so per-stem stretched copies never exist.

Estimate, 5 stems x 4 min stereo 44.1 kHz float32 (84.7 MB per stem; drums + 4 backing stems, so 2 groups):

| Situation | Before | After |
|---|---|---|
| Steady state, rate 1 | 5 x 84.7 = 423 MB | 2 x 84.7 = 169 MB |
| Steady state, 50% | 423 + 5 x 169 = 1270 MB | 169 + 2 x 169 = 508 MB |
| Steady state, 75% | 423 + 5 x 113 = 988 MB | 169 + 2 x 113 = 395 MB |
| Load peak | all stems + 1 decoded | 2 groups + 1 decoded stem (about 254 MB) |
| Playing 50% -> 75% swap (old and new stretched coexist briefly) | about 1900 MB | 169 + 338 + 226 = 733 MB |

Decision on freeing the originals while rate is not 1: not done. Keeping the 2 grouped originals costs 169 MB, but dropping them would force re-decoding all stems (and re-grouping) when the user goes back to 100%, which takes seconds on a phone and cannot be gapless. Going back to 100% instead swaps to the already-held original group buffers (tested: same buffer objects, no re-decode). The rate-1 originals are also grouped, so there is no separate per-stem copy anywhere. These are arithmetic estimates, not measurements on a phone.

## Memory budget and the slowest feasible rate

Stretched copies are length / rate, so 0.25 means 4x per group. The transport therefore refuses rates that do not fit a budget of decoded originals plus stretched copies (decimal MB; estimate = channels x frames / rate x 4 bytes per group):

- default 600 MB; 350 MB if `navigator.deviceMemory <= 4`; 200 MB if `<= 2` (chosen by me, tunable via `memoryBudgetBytes`).
- 5 stems x 4 min stereo (2 groups, 169.3 MB originals): lowest feasible rate 40% on the default budget (169 + 169/0.4 = 592 MB). On a 350 MB device: 169 + 169/r <= 350 gives 94%, so effectively no slow-down. On a 200 MB device nothing but rate 1 fits. 25% would need 169 + 677 = 846 MB and is refused by default.
- Not playing: if old + new stretched copies fit, the old copy is kept until the new one is ready (a failed render leaves the rate unchanged); otherwise it is freed first and a failure falls back to rate 1. Either way `rate` always matches the buffers in use and the promise resolves with it.
- Playing: the old copy cannot be freed before the swap (its sources keep reading it until the gapless swap time), so the peak orig + old + new is checked against the budget. A switch that does not fit is refused with the rate unchanged; going back to 100% is always allowed. A user at 40% therefore cannot step to 45% without pausing, and `rateLimit.reason` says so.
- If the engine throws (allocation failure) `setRate` swallows it and resolves with the rate that is actually playing.

## Main thread and Worker

All heavy loops are time-sliced; a Worker was not used. AudioBuffer data cannot be transferred out of an AudioBuffer (only copied with `copyFromChannel`), so a Worker would double the audio in memory during the render, which the memory work above is trying to avoid. The Vite worker plumbing also cannot be exercised in the vitest/jsdom setup, so it would ship untested. Revisit only if the phone shows frame drops during renders.

## Output clamp

The stretched output is clamped to [-1, 1] at the end of synthesis. Overlap-add with windows summing to 1 is a convex combination and cannot exceed the input peak (tested), but lossy-decoded stems can already exceed full scale, and the stretched path must not be louder than the DAC allows at rate 1 (where the same clamp happens at the output).

## Not verifiable headlessly

Sound quality, actual memory use and render time on the phone, and whether the loop wrap is click-free on real hardware.

## Listening checklist (demo song, on the phone)

1. Drums-only mix at 75%, then 50%: do hits sound like single hits, or do they flam/echo? This is the most revealing test.
2. Full mix at 75% and 50%: does the pitch stay the same as at 100%? Is bass steady or warbly? Any metallic or "underwater" tone on cymbals?
3. Change speed while playing (100 -> 50 -> 100): is there an audible glitch or jump, and does the falling-note display stay in sync?
4. No-drums mix at 50%, then switch mix: do stems stay in sync (no phasing between drums-only and backing)?
5. Count-in at 50%: clicks should be half as fast; the first note should land on beat 1.
6. Click-only mix at 50% and 120%: metronome follows the speed and stays on the notes.
7. A-B loop over 4 bars: is the wrap seamless, no click or gap, at 100% and 50%? Does the loop callback/UI marker flip right when the audio wraps (up to about 25 ms late is expected)?
8. Time the render: how long after dragging the speed does it take effect (paused and playing)? Note the phone model and whether the app is reloaded by the browser from memory pressure at 50% with all stems.

## Tests

- `src/audio/tempoEngine.test.ts` (7): pitch/level/length at 3 rates, multi-stem alignment, click timing, cancel, plan cost.
- `src/audio/transport.rate.test.ts` (24): time mapping at rate changes mid-song, gapless swap, supersede, count-in at 50%, metronome scaling, loop wrap/clamps/onLoop/seek during loop, rate swap inside a loop. Set up with `rateDebounceMs: 0`.
- `src/audio/transport.groups.test.ts` (11): grouping rules, soft limiter, 2 sources for 5 stems, per-group mix gains, 2 buffers stretched, alignment of stretched groups.
- `src/audio/transport.review.test.ts` (19): loopWraps/onLoop exact with 100 ms latency at rates 1 and 0.5 (first songTime after the counter flips is within one frame of the loop start), songTime monotonic across a swap with latency, memory budget (clamp, playing peak, failures), debounce/coalescing, analysis cache, yielding/cancel, output clamp, longest slice.

All with a fake clock; real audio sync is not verified.
