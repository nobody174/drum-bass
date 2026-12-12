# Redesign backlog

- ~~Clean up `shadowBlur` and per-frame radial gradients in `src/render/kitView.ts` and `src/ui/kit/draw.ts` (phase 6; sprites).~~ Done in Block C.
- Extend the check script to the Home, Progress and first-run routes as they appear; add the portrait "rotate" card check (phase 3/4).
- Measure input-to-flash latency in the check (needs a virtual input hook) so the "timing path unchanged" claim is numeric.
- ~~Run the check on the phone's real frame rate (remote debugging) once phase 5 lands.~~ Done in Block C (phone-blockc.json); worth turning into a script in `scripts/`.
- Consider a `pull_request` check job that runs `check:ui` in CI (needs Chrome on the runner; ubuntu-latest has it).

## Added in phase 1
- Play hit line is still `#e5232b` red in `src/render/lanes.ts` (phase 4/5: hit line becomes `--reward`).
- Combo spark uses amber `#ffb830` in lanes; review against the no-orange rule in phase 5.
- ~~Judgement shapes for PERFECT (star), GOOD (tick), OK (dot)~~: done in lanes (Block B) and kit view (Block C).
- Colour literals still live in `lanes.ts`, `kitView.ts`, `judgeStyle.ts`; move to a token module in phase 2.
- Existing saved kit presets keep the old snare/tom 3 colours; decide in phase 6 whether to offer "apply new colours".
- ~~Backup/restore must include new `drumbass.` keys when they exist (phase 9); see `storage-rules.md`.~~ Done in Block G (`progress.json`; look and navigation keys stay on the device by rule).
- The "Learn all pads" button stays at the top of the Kit panel (also reachable from the wizard); the design wants it under Tools in phase 3/7.
- Dock paragraph / pad row / approach pill removals belong to phase 4.

## Added after the phone run
- Decide how the preview should be installed: shortcut only (now), or a standalone app by serving it outside `/drum-bass/` (second Pages repo).
- Lanes view: the "Kit view" button overlaps the top-right kick note (phase 4 layout).
- ~~Kit view: several "× MISS" labels overlap when many notes are missed at once (phase 5/6).~~ Done in Block C.
- ~~Monitor screen still uses a red "Connect MIDI" button (not Play; restyle in phase 2/3).~~ Done in Block C (cyan).

## Added in phase 2
- Canvas renderers read the theme when created; a theme change while Play is open applies on the next open (acceptable for a settings switch).
- Existing screens still use the old classes (`.btn`, `.seg`, `set-switch`); migrate them to `src/components` while building phases 3 to 9, then delete the old rules.
- ~~`kitView.ts` still uses `shadowBlur` and a radial gradient (phase 6); `ui/kit/draw.ts` (kit editor) too.~~ Done in Block C.
- The gallery has no automated visual test; the stage theme is covered by unit contrast tests only, check:ui audits the default theme.

## Added in phase 3
- Home: streak chip (phase 9), "Practice a part" and goals strip (phases 8 and 9 / curriculum), first-run journey button (phase 7).
- Hero art is gradient and SVG only; owner-generated key art (`home-hero.webp`) is optional later.
- The hero's corner cut clips its border at the cut; draw a diagonal edge in phase 10 if it bothers.
- Portrait "rotate your phone" card (design 8.7) is not built; the rail becomes a bottom bar instead.
- Rail labels are sentence case Oswald (the old nav was uppercase).

## Added in phase 4
- Practice drawer is not a full focus trap (focus on open, Escape, close button only).
- Drawer content below the loop controls (pieces, approach) needs a scroll at 360 px height; consider two columns.
- ~~Kit view: several "× MISS" labels at 36 px still overlap when many notes are missed together (phase 5/6).~~ Done in Block C.
- ~~Grade "F" shows at 0 score after the first miss~~: done in Block B (grade after 8 resolved notes).
- Pad row cannot be forced on while a kit is connected (only after a disconnect); add a toggle if wanted.
- ~~Results screen still uses the old classes and colours (phase 6).~~ Done in Block C.
- ~~The pad row and Results/PrePlay still read `--accent*` tokens (orange in Stage); only Play's own UI was moved off orange.~~ Done in Block C (the Library still uses the classic `.btn.accent`; Phase 8).

## Added in polish sprint Block B (phase 5)
- ~~Kit view (`src/render/kitView.ts`) still uses blurred shadows, a radial gradient and centred "× MISS" text; move it to the sprites in `render/sprites.ts` in Block C (phase 6).~~ Done in Block C.
- Backup/restore does not include `drumbass.theme` or `drumbass.playLook` yet (storage rule 6; phase 9).
- ~~Frame times are measured in headless desktop Chrome, capped at 60 Hz: measure the Highway on the Note20 Ultra.~~ Done in Block C: 60 fps, p95 16.7 ms in a Chrome tab. Chrome ran at 60 Hz; real headroom (CPU time per frame) is still unmeasured.
- Judgement words: on 8 narrow lanes a word can shrink to 16 px; check readability at 70 cm with the nephew's kit layout.
- Choose the default (Highway or Flat) after the nephew has tried both (design doc 2, "Lanes: perspective or flat?").
- The "Tap to try again" path is checked with a faked stuck audio context only; the original phone bug was not reproduced.
- Classic theme: the highway's neon edges and next-lane edge use Classic's amber `alive` colour (orange-ish in Play). Stage (default) is cyan. Add a playfield edge token if Classic stays.

## Added in polish sprint Block D (art)
- ~~Block C (kit view and Results) is still to do; Block D was done first on the owner's request.~~ Done.
- The header logo mark is a 32 px badge; on a 1x screen the outline blurs into the sticks. Check on the phone; a simpler small-size mark (no outline) is an option.
- check:ui skips contrast for text on images; the hero was measured with a one-off script (numbers in progress.md). Consider adding that pixel measurement to check:ui.
- ~~The preview build still ships its own tinted icon set (assets/preview-icons); regenerate it from the sticks icon if the preview build is used again.~~ Done in Block D.
- The sticks logo reads as an X at small sizes (owner review of Block D); left as is unless there is time at the end.

## Added in polish sprint Block C (phase 6)
- The phone run was in a Chrome tab (viewport 808x331 because of the URL bar), not the installed app; check the installed app full screen.
- ~~A normal (ranked) run still shows its grade letter, also an "F 0.0%" when nothing was hit~~ (Block E: a run without hits shows no letter; a run with hits still does); the bible only removes the letter for practice runs. Decide whether a normal run under 1 star (or under some accuracy) should hide it too.
- Results has no "Next up" button yet (needs the curriculum, M9); it offers Try again and Songs.
- Lanes: notes are now clipped at the top of the label band, so a passed (missed) note disappears just under the hit line. Judge by feel whether that reads well.
- Kit view: a piece's label hides while its judgement word shows and returns 150 ms after the word fades. With many quick notes on one piece the label may stay hidden for long stretches; that is intended (the word carries the piece's state).
- PrePlay's offset slider shows "5 ms" for +5 (the Slider component prints the raw value; the old screen printed "+5 ms").
- MIDI monitor: Pause is a toggle chip (pressed state) next to buttons; it is a little smaller than the buttons beside it.
- Frame times are vsync-capped both on desktop and on the phone; a CPU-time-per-frame number (Performance panel trace) would show the real headroom.

## Added in polish sprint Block E (phase 7)
- The Learn wizard and the calibration section inside the journey still use the classic kit-editor and settings styles (`ke-btn`, `.btn`); restyle them with the tokens (the bible asks for "restyled"). check:ui only sees step 1, 2 and 5 of the journey.
- The first groove saves its practice settings for the demo song (75%, wait mode, hidden pieces), like any practice run; opening the demo later starts with those. Decide whether the journey should clear them afterwards.
- Connect: there is no device picker in the journey; with several MIDI inputs it shows the selected or first connected one. Kit > Monitor has the picker.
- Check signal only proves that notes arrive and which piece they map to; it does not check velocity or double triggers.
- The hi-hat repair runs once per device. If the real kit turns out to send a splash note after all, learn it again (the repair dropped 44 from the splash slot).
- Kit view stretch is capped at 1.5x; on a very wide screen the kit stays centred with space either side. Revisit after the owner sees it at 70 cm.
- The journey walk (desktop, fresh profile, virtual input) and the phone run are one-off scripts in the session scratchpad; move them into `scripts/` (with the phone serial and URLs as arguments, never in the repo).
- Kit view: approach rings still pass over neighbouring pieces while they shrink (by design); only the pieces, lit rims and flashes keep the 20 px gap.

## Added in polish sprint Blocks G and F (phase 9, phase 8 light)
- Home streak chip and goals strip (phase 3 list) can now read `drumbass.progress`; not wired yet.
- Progress keeps the "today" it had when opened; a screen left open past midnight shows yesterday's streak until reopened.
- Deleting a song keeps its runs in "Last runs" and its bests in storage (not counted in stars once the song is gone). Decide whether Delete should also drop them, or Progress should mark them "deleted".
- Progress has no per-piece or accuracy-over-time view yet (phase 10 / curriculum coach).
- Song start (PrePlay) was not redone in Block F; the rest of phase 8 (song card art, sorting, search) is open.
- The Songs choices are cards with a short explanation; a real drag-and-drop zone on desktop is not built (phone first).
- The phone script for Block G (in the session scratchpad) saves and restores the owner's progress around the run; fold it into the `scripts/` phone runner suggested in Block E.

## Added after the real-kit session (2026-12-11)
- Latency calibration wizard has no countdown: the clicks start at once, so the player misses the first ones. Add a visible "get ready" (3-2-1) before click 1, and consider rejecting or flagging a run whose hits are spread over more than one click period (see `docs/m3-kit-verification.md`). Calibration code is frozen, so this needs an explicit go-ahead.

## Added after the showcase (2026-12-11)
- **Make your own groove (note editor):** the nephew asked to place drum notes on the lines himself and play the result. Full plan in `docs/reviews/groove-editor-plan.md`. Not started; wait for the owner's go after the freeze. Shares its chart-to-song function with the M9 lesson generator.
  - Feasibility check done 2026-12-11: `docs/reviews/groove-editor-feasibility.md` (feasible without touching `src/audio`, `src/game` or `src/midi`). Planned blocks, **not started**, waiting for the owner's go:
    1. Chart builder and song record: `src/groove`, `format: "editor"` in `ChartFormat` and the backup `FORMATS`, `saveEditorSong` (create / update by id / reset bests), Play ranked rule for audio-less songs. Tests and a phone check with a generated backup.
    2. Tap grid and preview: route `groove` (full screen), 8th/16th grid, tempo, bars, undo/redo, clear/copy bar, loop preview. Tests and a phone check (48 px targets, 60 fps).
    4. (built) Record from the kit/keyboard with count-in; still open: on-screen pads in the editor for recording without a kit, real-kit check.
    3. Save, list, edit, delete and backup: "Mine" badge, Edit, restore, kit change safe; **light backups must also carry grooves** (done in G3 with a scoped Replace rule). Tests and a phone check.
    4. Record from pads and kit: count-in, overdub, quantize. Tests and a real-kit check.
