# M3 real-kit verification (Alesis Nitro Max)

Template for the first session with the physical kit. Fill it in on the phone or afterwards; commit the result. Reference: `docs/reference/nitro-max-kit.md` (notes come from the manual text and are NOT yet verified).

## Session

| Field | Value |
|---|---|
| Date | |
| MIDI device name (as shown in the app) | |
| Phone / Android / Chrome version | |
| Cable chain (USB-B to OTG, hub?) | |
| App build / commit | |
| Kit module firmware (if shown) | |

## How to run it (about 5 minutes)

1. Connect the kit, open the app, go to **Monitor**, tap Connect MIDI and pick the Nitro Max. Hit every pad once and watch the notes arrive (channel should be 10).
2. Go to **Kit**. Optionally press **Reset to Nitro Max default** in Presets so the start state is the manual defaults.
3. Press **Learn all pads**. For each step the target piece is highlighted on the stage. Hit that pad (or press a key / tap a virtual pad when testing without the kit). The wizard saves the note, shows a short confirmation and moves on.
   - Optional steps (hi-hat half-open, hi-hat splash) can be skipped.
   - If a note was already learned for another zone you get a warning: keep the earlier zone, or replace it.
   - Hits repeated within about 150 ms on the same note are ignored (double trigger).
   - Hi-hat pedal: press the foot controller. It arrives as a normal note-on (expected 44). CC4 is only shown, not required.
4. At the summary, check the "differs from manual" badges, redo any wrong row, then press **Copy report** and paste it under "Learn-all-pads report" below. Press **Finish**; the kit autosaves.
5. Back on **Monitor**, play each pad hard and soft and note anything odd (see tables below).

## Learn-all-pads report

Paste the Markdown from **Copy report** here (it includes date, device, CC4 line and the table).

```
(paste here)
```

## Notes: expected vs observed

Expected values are from the manual (`nitro-max-kit.json`). Fill "Observed" from the wizard report or the Monitor.

| Piece / zone | Expected | Observed | Matches? | Comment |
|---|---|---|---|---|
| Kick head | 36 | | | |
| Snare head | 38 | | | |
| Snare rim (rimshot / cross-stick) | 40 | | | |
| Tom 1 head | 48 | | | |
| Tom 2 head | 45 | | | |
| Tom 3 head | 43 | | | |
| Hi-hat closed | 42 | | | |
| Hi-hat open | 46 | | | |
| Hi-hat pedal (foot controller chick) | 44 | | | |
| Hi-hat half-open (optional) | 23 | | | |
| Hi-hat splash (optional) | 21 | | | |
| Crash bow (choke?) | 49 | | | |
| Ride bow | 51 | | | |
| Ride bell / edge (expected: none) | - | | | Does the ride send anything different on the bell? |

## Hi-hat and CC4

| Question | Observation |
|---|---|
| Does the hi-hat send CC4 (foot controller position)? Values seen (min..max) | |
| Does CC4 change while the pedal is pressed slowly, or only on the chick? | |
| Does the hi-hat pad send 42 for closed and 46 for open from the pedal position alone, or is half-open (23) used? | |
| Pedal chick note and velocity (expected 44) | |
| Pedal hit while the pad is open: any extra notes? | |
| Hi-hat splash 21: how do you trigger it? | |

## Crash choke

| Question | Observation |
|---|---|
| Does grabbing the crash send polyphonic aftertouch / channel pressure / a note-off / a CC? | |
| Does the app need a choke mapping? | |

## Latency and reliability

| Item | Observation |
|---|---|
| Perceived latency, kit to app flash (ms, rough) | |
| Latency with audio playing (Play screen) | |
| Dropped or doubled hits (the wizard ignores same-note repeats within 150 ms; did it fire?) | |
| Velocity range seen (min..max) and whether soft hits register | |
| Cross-talk (hitting one pad triggers a neighbour) | |
| Bluetooth audio on at the same time? Effect on MIDI | |
| USB reconnect behaviour (unplug / replug while the app is open) | |

## Open questions (from `docs/reference/nitro-max-kit.md`)

- [ ] Confirm the notes with MIDI learn on the real kit (manual text was parsed from a PDF). See the report above.
- [ ] Does the hi-hat send CC4 for openness? The manual does not say.
- [ ] Is the on-stage layout (positions in the reference file, kick and hi-hat pedal estimated) close enough, or must pieces be moved? Lock the final layout afterwards.
- [ ] Do the empty expansion inputs (CYM 2, TOM 4) matter? The app assumes no 4th tom and no 2nd crash.
- [ ] Does the snare send separate notes for head, rim and cross-stick? Is there a third zone?

## Follow-ups

List code or default-kit changes needed after this session (update `createDefaultPreset`, `starterMap.ts`, tests).

-

## Session 2026-12-06: Learn all pads (read from the phone's IndexedDB over Chrome remote debugging)

Phone: Samsung SM-N986B, Android 13, Chrome 158, USB-OTG to the Nitro Max. App: redesign preview (Phase 4 build, 66e6d5b). MIDI permission granted, input shown as "Alesis Nitro Max". Wizard ended with "Learn all pads finished. Notes are saved." Saved preset: "Alesis Nitro Max (real kit)". Latency calibration was NOT run yet.

| Piece / zone | Expected (manual) | Learned | Matches? |
|---|---|---|---|
| Kick head | 36 | 36 | yes |
| Snare head | 38 | 38 | yes |
| Snare rim | 40 | 40 | yes |
| Tom 1 | 48 | 48 | yes |
| Tom 2 | 45 | 45 | yes |
| Tom 3 | 43 | 43 | yes |
| Hi-hat open | 46 | 46 | yes |
| Hi-hat half-open | 23 | 23 | yes |
| Hi-hat splash / pedal | splash 21, pedal 44 | one zone saved as **44** (splash slot) | differs: 44 is the foot-controller chick, so the pedal was probably learned into the splash slot, or the kit sends 44 for the splash step. Re-check |
| Hi-hat closed | 42 | not stored in the preset zones | unclear: closed (42) is missing from the saved zones. Check how the hi-hat default zone is kept |
| Crash bow | 49 | 49 | yes |
| Ride bow | 51 | 51 | yes |

TODO next session: hit the hi-hat closed, pedal and splash on the Monitor to settle the three open rows, record CC4 behaviour, crash choke, and run Settings > Calibration.

### Latency calibration (2026-12-06, same session)

Run twice on the phone, result applied: **input latency 73 ms**, output latency 0 ms (read from `drum-bass.settings.app` on the phone). Single value after two runs, so the run-to-run spread was not recorded; re-run once on another day to see if 73 ms is stable. Kit-to-sound path: Nitro Max over USB-OTG, phone speaker/audio as at the dinner.

## Session 2026-12-11: latency calibration retest (installed app, kit on USB-OTG)

Phone: Samsung SM-N986B, Android 13, Chrome 158. App: installed app, build `index-DdMzYWh0.js` (tag `show-2026-12-11`). Web MIDI listed the input as "Alesis Nitro Max" (connected). Runs started from Settings > Calibration by Claude over adb; a second player (not the owner) hit the pads. Same sound path as 2026-12-06 (phone audio, no change).

Six runs of the 16-click wizard (90 BPM), nothing applied between them. Input latency stayed at the stored value.

| Run | Hits used | Median | Mean | Spread (SD) | App verdict |
|---|---|---|---|---|---|
| 1 | 3 of 4 | +136 ms | +136 ms | 30 ms | too few hits |
| 2 | 11 of 11 | -11 ms | -5 ms | 37 ms | noisy |
| 3 | 8 of 15 | -15 ms | -18 ms | 15 ms | good |
| 4 | 10 of 15 | +65 ms | +61 ms | 16 ms | good |
| 5 | 7 of 13 | +249 ms | +250 ms | 12 ms | good |
| 6 | 8 of 11 | -11 ms | -9 ms | 14 ms | good |

Findings:
- The kit and MIDI path work: every run counted pad hits.
- The runs do not agree. Medians range from -15 to +249 ms, and runs 3, 4, 5 and 6 are all marked "good" although they differ by up to 264 ms. Runs 2, 3 and 6 cluster at about -11 to -15 ms; runs 1, 4 and 5 are far off. The "good" verdict only checks that hits are evenly spaced, not that they are tied to the right click (a steady offset of one or more clicks' worth of timing looks the same).
- Only about half the hits were used in runs 3 to 6, so many hits landed far from a click.
- The -11 ms cluster would change the input latency from +73 to -11 ms (84 ms later). A player who hits ahead of the beat also gives negative numbers, so it was not trusted.

**Decision (owner): keep the input latency at 73 ms** (set 2026-12-06), output 0 ms. Judge it by feel on the first groove with real hits and nudge in steps of 5 ms if needed.

Three more runs the same evening, after the second player said the wizard starts without warning (no countdown, the first pling comes suddenly, so the first hits are missed):

| Run | Hits used | Median | Mean | Spread (SD) | App verdict |
|---|---|---|---|---|---|
| 7 | 6 of 7 | +277 ms | +278 ms | 39 ms | noisy |
| 8 | 11 of 15 | +26 ms | +21 ms | 20 ms | good |
| 9 | 7 of 13 | -8 ms | -5 ms | 14 ms | good |

Nine runs, no stable result; the input latency stays at 73 ms.

Finding: **the calibration wizard has no countdown or "get ready" step.** The clicks start at once after Start, so the player cannot join the first clicks, which probably explains the low hits-used counts and the wild medians. Fix idea (not done, the calibration code is frozen): a visible 3-2-1 or "Hit along when the clicks start" before click 1, and show the click number on screen (it already shows "CLICK n / 16").

Open:
- [ ] Repeat with the owner hitting, one pad only (snare), exactly on each click, at least two runs that agree within 15 ms.
- [ ] Consider making the wizard reject a result whose hits are spread across more than one click period, or show the per-hit offsets, so a shifted run is not marked "good" (idea only, no code change made).
- [ ] Rest of the kit checklist (Learn all pads, hi-hat zones, first groove, results on Progress) not done in this session.


### Learn all pads (2026-12-11, same session, after the calibration runs)

Run on the phone by a second player; Claude read the saved preset back from the phone's IndexedDB. The wizard ended with "Learn all pads finished. Notes are saved." Preset "Alesis Nitro Max (real kit)" (updated 20:42):

| Piece / zone | Manual | Learned | Matches? |
|---|---|---|---|
| Kick | 36 | 36 | yes |
| Snare head | 38 | 38 | yes |
| Snare rim | 40 | 40 | yes |
| Hi-hat closed | 42 | 42 | yes |
| Hi-hat open | 46 | 46 | yes |
| Hi-hat pedal | 44 | 44 | yes |
| Hi-hat half-open | 23 | 23 | yes |
| Hi-hat splash | 21 | not stored (step skipped) | intended |
| Tom 1 / 2 / 3 | 48 / 45 / 43 | 48 / 45 / 43 | yes |
| Crash 1 bow | 49 | 49 | yes |
| Ride bow | 51 | 51 | yes |

Closes the two open rows of 2026-12-06: closed (42) is stored and the pedal is 44, separate from closed. The same values were on the phone before the run (the one-time repair), so this confirms them on real hits. The Monitor's last captured note was 44, velocity 77, channel 10.

Still open: the older preset "Alesis Nitro Max" still has hi-hat closed and pedal both on 42 (and tom 2 on 47, tom 3 on 45); fix with Learn all pads or delete it. CC4 for hi-hat openness, crash choke, snare cross-stick, first groove with real hits, and Results/Progress after a real run are not done yet.

### First groove with real hits (2026-12-11, same session)

First-run journey > First groove on the phone: demo song at 75% with wait mode, only hi-hat and kick to play (snare, toms, crashes and ride hidden). Second player at the kit; Claude read the screen over adb.
- The kit drove the run: the "HIT:" prompt showed HI-HAT, KICK and KICK + HI-HAT as the pads were hit, the combo and score climbed steadily, the grade showed S.
- Results: **GREAT RUN, 100.0%, 3 stars, 184 PERFECT, 0 GOOD, 0 OK, 0 MISS, combo 184, score 67,900**, "Practice run: not saved as best", tip about wait mode. Per piece: kick 100%, hi-hat 100%. Run time about 2 min 10 s.
- Wait mode means timing is not measured ("the song waited for each note"), so this run says nothing about latency or audio sync. A normal run at full speed without wait mode is still needed for that.
- Progress: 1 day in a row, 1 day played, the run under Last runs with "Today, Easy, 100%, Practice"; no personal best and 0 stars total, as designed for a practice run (stored with 3 stars, no grade).
- Minor oddity: the Results per-piece list also shows hidden pieces (snare, tom 1) as "0% no hits", although they were hidden and not part of the run.
- Not confirmed: that closed hi-hat and pedal chicks cause no stray hits (wait mode would hide a stray hit); ask the player, or check in a normal run.

Next: play a normal run (no wait mode, 100% speed) on the demo or a real song to judge the feel of the 73 ms latency and the audio sync.

### Normal run at full speed with real hits (2026-12-11, same session)

Demo song, Easy, 100% speed, wait mode off, all pieces visible, count-in 4, lanes view (Highway). Second player at the kit; input latency 73 ms, output 0 ms.
- Results: **grade B, 77.4%, score 25,225, combo 21, 2 stars, NEW BEST**. 153 PERFECT, 49 GOOD, 17 OK, 37 MISS. "2 stray hits (not counted)".
- Timing: the histogram is centred on zero and the summary says "on time". Per piece: kick 71%, 12 ms early; hi-hat 81%, on time; snare 78%, 9 ms late; tom 1 75%, on time. The early kick and late snare roughly cancel, so **73 ms looks about right for this player**; no reason to change it. (This is real playing, unlike the calibration wizard, which gave no stable number.)
- Progress after the run: 1 day in a row, 2 stars, the run under Last runs with "77% B" (above the practice run), and a personal best row "Easy 25,225 B" with grade and stars.
- The 2 stray hits were not counted, so closed hi-hat or pedal chicks did not add stray scoring (at most 2 hits outside any note window in the whole run).
- Audio sync was judged by the run feeling normal to the player; not measured. Still to try: a real Clone Hero song with the full mix, and a harder difficulty.

Open: ask the player whether the sound felt early or late against the notes; if it did, nudge the input latency by 5 ms steps in Settings > Calibration and replay.

### Old preset deleted (2026-12-11, same session)

The older preset "Alesis Nitro Max" (hi-hat closed and pedal both on 42, tom 2 on 47, tom 3 on 45) was deleted on the phone at the owner's request (Kit > Presets > Delete > Confirm delete). Only "Alesis Nitro Max (real kit)" remains and is active; its notes are unchanged (kick 36, snare 38 / rim 40, hi-hat closed 42 / open 46 / pedal 44 / half-open 23, toms 48 / 45 / 43, crash 49, ride 51). The backup `drum-bass-everything-2026-12-11.zip` made earlier that day still contains the old preset. Closes the hi-hat preset conflict.

Real song: none was available (no Clone Hero files on the phone or in `fixtures/local/`); waiting for the owner to provide one. Songs are user-imported only.
