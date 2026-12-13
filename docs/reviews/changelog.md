# Redesign changelog (branch `redesign`; not released)

## Lesson backing (2026-12-13)
- Each exercise plays to a synthesized bass line and click (`src/lessons/backing.ts`), made when the lesson opens; no audio files. The bass is rich in overtones so a phone speaker can carry it. Speed, wait mode and "Click only" work as for any song.
- Tests: 817 -> 819. check:ui 0 new. Reviewer: no must-fix. With "metronome during play" on in Settings the click is doubled. **Not checked:** how it sounds.

## Lessons: the beginner ladder (M9, first block, 2026-12-13)
- Home and Songs > **Lessons**: 12 lessons, 2 exercises each, written as drum-tab text in `src/lessons/lessons.ts` (generator: `pattern.ts`). Each exercise is built into a groove-style song when opened (`lesson:<id>`, not stored in the library) and plays to the click through the normal Song start and Play.
- A lesson is comfortable after 2 normal runs of 90% or more on each exercise. Counts and best scores are in progress (`passes`, `scores`), so backups carry them; lesson stars and bests show on Progress.
- Differs from the master plan: lesson 10 is "Sixteenths", not "Open hi-hat accent" (charts have no open hi-hat note to score).
- Tests: 811 -> 817. check:ui 0 new (lessons list and a lesson's Song start added to the audit). Reviewer: no must-fix; four smaller ones applied.
- Not built yet: "Learn the groove" mode, coach (M10). **Not checked:** whether the patterns and tempos suit the learner.
- Phone check (Note20 Ultra, installed app, 808x387): Lessons list (12 cards, controls at least 48 px, no overflow), lesson Song start, a run through to Results; app data compared equal afterwards.

## Backing track on a groove (2026-12-13)
- A groove can carry an audio file you own (editor: **Track**, the grid's top-left corner). Mark where bar 1 starts, find the tempo (tap along, fine tune, or mark the first beat of a later bar), "Fit the song" sets the length (up to 200 bars, tempo with two decimals). The preview follows the track, plays once through from the selected bar, and recording works over it. Play uses the same audio; scoring and timing code are unchanged (`meta.delayMs` = where bar 1 sits in the audio).
- One steady tempo per song. Light backups carry no audio; Replace from one keeps the groove's audio. The draft of a not yet saved groove keeps notes and track settings, not the audio.
- Tests: 797 -> 811. check:ui 0 new. Reviewer: five must-fix (note limit could lose a long draft, short groove looped over the track, Copy to next jumped back, Fit could cut to 1 bar, false file error) and several smaller ones, all applied.
- Known limits: "Add" import of a backup skips a groove that exists even if its audio is missing (use Replace). **Not checked:** by ear (drum sounds against the track, recorded hit placement), with the real kit, with a real song.
- Phone check (Note20 Ultra, installed app, 808x387): added the demo audio as a track, Listen advanced, bar 1 and Fit worked, the preview playhead followed, save and Play reached the highway; controls at least 48 px, no overflow; app data compared equal afterwards.

## Song tiers, search and sort (phase 8, 2026-12-13)
- Each song and groove gets a Beginner / Intermediate / Hard badge worked out from its chart (`src/songs/tier.ts`; rules and open tuning in `song-tiers.md`). Songs (with two or more) has a search box, a tier filter and A-Z sorting; Song start shows the tier of the chosen difficulty.
- The tier is computed when the list opens (`songStore.getChart`, notes without audio); nothing new is stored.
- Tests: 787 -> 797. check:ui 0 new. Reviewer: one must-fix (two quick kicks in a short chart read as Hard) and minor ones, all applied. Phone check (Note20 Ultra, 808x387): badges, tier filter and search work, controls at least 48 px, app data compared equal afterwards.

## Song start redesign (phase 8, 2026-12-13)
- One card instead of a form: best stars and grade next to the title with Start (56 px), difficulty (only when the song has more than one), speed 50/75/100, view Highway/Flat/Kit, and "Practice tools". A line beside it names what the tools have changed and says when a run is practice.
- "Practice tools" is a drawer (Escape, close button or a tap outside; Tab stays inside): speed slider, wait mode, pieces, audio mix, count-in, audio offset, ring approach time (kit view).
- The kit name moved into the kit remap notice; the "tap once more to unlock audio" paragraph is gone.
- Difficulty and audio mix are now remembered per song (optional fields in `drum-bass.practice.<songId>`; the Play drawer keeps them). Tier chips on this screen wait for the tier logic.
- Tests: 782 -> 787. check:ui 0 new. Reviewer: no must-fix; four minor ones applied (drawer style lost the cascade, focus trap, offset error hidden behind the drawer, 360 px portrait).
- Phone check (Note20 Ultra, installed app, 808x387): card and drawer fit, controls at least 48 px, best stars shown, wait mode + 75% reached Play; app data compared equal afterwards. **Not checked:** one-hand feel and readability at 70 cm.

## Groove editor: phone check of G2 to G4 and the pads (2026-12-12)
- Note20 Ultra, installed app, landscape 808x387, over adb. All grid controls at least 48 px; 16 bars in 16th view p95 16.7 ms playing and 16.8 ms while swiping; Chrome opened an audio stream during the preview (not checked by ear).
- Save, Play it through to Results, reload, Edit with the Back question and the reset-best warning, "Kits and settings only" export, Delete and Replace from that file (groove came back). On-screen pads by real touch: 6 taps, 6 notes, one Undo removed the take. The phone's app data compared equal to the snapshot afterwards.
- Fixed: in the 16th view the "Bar N" names scrolled out of sight (they now follow the scroll); while recording the fifth tool button was cut by 5 px.
- **Not checked:** the real kit (timing feel, latency direction, hi-hat zones), sound by ear, a ranked groove score with hits on the beat, changing the kit preset under a groove (only one preset on the phone).

## Groove editor: on-screen pads for recording (2026-12-12)
- While Rec is on, a pad row (the Play screen's `PadRow`: one 48 px pad per kit piece, same order and words as the grid rows) appears under the grid and the grid shrinks to fit; a tapped pad goes through the same input bus, latency correction and quantizer as a kit hit, so the phone can record without the kit. The count-in note shows only during the count-in; the tools column scrolls when space is short (Save stays first).
- Tests: 781 -> 782. check:ui 0 new, p95 16.8 ms. Reviewer: no must-fix. Left: pad and keyboard hits get the input-latency correction too, like the judge does (same sum for every source). Desktop check at 800x360 and 800x331: 8 pads, 6 pad taps recorded. Phone check: see above.

## Groove editor block G4 (2026-12-12, record from the kit)
- **Rec** chip in the tool row: one bar of count-in (click only), then the loop; every hit from the drum input (real kit, or the computer keyboard: Space kick, J snare, K hi-hat) is matched to a piece with the active kit, corrected by the calibrated input + output latency (same sum the judge uses), snapped to the nearest step of the current grid view (8th view = 8ths, 16ths chip = 16ths) and added. Overdub only adds; tap a square to remove. One pass is one undo step. Tempo and bars are locked while recording; Stop or Rec again ends it. The 8th/16th Segmented became a "16ths" chip to make room.
- `src/groove/preview.ts`: count-in (`start(leadSteps)`), `positionAt(tMs)`, `quantizeStep`. `src/groove/editor.ts`: `record` action.
- Tests: 769 -> 781. check:ui 0 new, p95 16.8 ms. Frozen folders untouched. Reviewer: one real bug fixed (a hit shortly before the loop wrapped was dropped after the first pass); left: an early hit that snaps ahead of the playhead sounds twice (flam), a note mapped to two pieces records as the first, no on-screen pads in the editor (no room), so recording needs the kit or a keyboard (on-screen pads were added right after, see above).
- Desktop check (Chrome, 800x360): Rec, count-in label, 8 keyboard hits 600 ms apart landed on steps 4 apart; layout fits. **Not checked:** the real kit (timing feel, calibration sign, hi-hat zones), the phone.

## Groove editor block G3 (2026-12-11, save, edit, delete, backup)
- Editor: a Save button (top of the right column) opens a name dialog (default "My beat", up to 60 characters; the title is made unique among grooves). A new groove becomes a song; a later Save updates the same one. Songs > Edit opens `#/groove/<id>` with the notes, tempo and name read back; saving an edit resets that groove's best (record and the stars/grades in Progress; run history stays) and the dialog says so. Back asks before leaving unsaved edits of a saved groove. The draft (`drumbass.grooveDraft`) is for a new groove only and is removed once it is saved.
- Songs: a "Mine" badge replaces the difficulty badges, plus an Edit link next to Delete. Song screen copy for grooves says the run counts like any other.
- Backup: **light backups now carry the grooves** (tiny, no audio); imported songs still need "Everything". Manifest gets `includesGrooves: true`; `PreparedBackup.songScope` is `all`, `grooves` or `none`. Replace with a light file removes only grooves that are not in the file, never imported songs; an older light file (no flag) touches no songs. Add: the same groove id is skipped, a different groove with the same name is imported as "Name (2)" and its progress is not merged onto the other one. A light file cannot carry imported songs or groove audio (ignored with a note). Data screen texts updated. Storage rules: no new store, key or DB version; one new manifest field and the `editor` format.
- Tests: 753 -> 769. check:ui 0 new, p95 18.2 ms. Frozen folders untouched. Reviewer: no data-loss bug in Replace; applied: Add-mode name clash, id reuse by a light file, groove audio in a light file, no editing while a saved groove is loading or missing. Left: leaving the editor by Android Back, the nav or an app switch does not ask about unsaved edits of a saved groove (new grooves keep a draft); an old app version reading a new light file would treat its songs as a full set (use the current app).
- Desktop walk-through at 800x360 (Chrome, touch): tap a beat, Save as "Desk rock", song screen, Songs list shows Mine + Edit + Delete, Edit loads the notes, Back with unsaved edit is guarded, second Save updates in place. Phone check: see above (2026-12-12).

## Groove editor block G2 (2026-12-11, tap grid)
- New full-screen route `#/groove` (Songs > Add songs > "Make a groove"; no nav rail, Back arrow). 48 px tool row: Play/Stop, Undo, Redo, Tempo (40 to 200, hold to repeat), Bars (1 to 16), 8th/16th, Click. Grid: label column and bar row pinned, scrolls both ways, rows = the active kit's pieces (kick, snare, hi-hat first), one hi-hat row. Bar tools: Clear bar, Copy to next (adds a bar when on the last), Repeat to end, Clear all. A 16th note hidden in the 8th view shows as a small mark.
- Pure model `src/groove/editor.ts` (reducer with undo/redo, 100 steps; tempo and bar-count runs are one undo step) and `src/groove/preview.ts` (loop preview on a 10 ms timer, not the audio clock; sound through `playHit`; not scored). The groove is kept as a draft in localStorage `drumbass.grooveDraft` (this device only, not in backups). Saving to Songs is block G3.
- Tests: 715 -> 753. check:ui: 0 new findings, p95 18.2 ms at 4x throttle. Frozen folders untouched. Reviewer: no must-fix; applied: bar-count hold is one undo step, hold-repeat stops on release anywhere, playhead cell width read from the DOM, stale selected bar clamped. Left: cells are pointer-only (no keyboard), the whole grid re-renders per tap (fine at 2 bars, watch it at 16 bars in 16th view on the phone).
- Desktop check (Chrome, 800x360 touch): 2-bar rock beat tapped in, copy to next, 16th view, playhead moves. Phone check: see above (2026-12-12).

## Groove editor block G1 (2026-12-11, no UI yet)
- New chart format `editor` (no audio): `src/groove/grid.ts` (16th-note step grid <-> notes, tempo, bars, validation) and `src/groove/buildSong.ts` (`buildEditorSong`). `SongStore.saveEditorSong` creates or updates a groove (unique title, an edit drops its bests). Backups accept the `editor` format. Runs of editor songs are ranked even though they play to the click (`isRankedRun`); imported songs in Click only stay practice.
- Known gap (for G3): a "Kits and settings only" backup carries no songs, so grooves are only in an "Everything" backup.
- Tests: 688 -> 715. check:ui: 0 new findings, p95 16.8 ms at 4x throttle. Frozen folders (audio, game, midi) untouched.
- Phone check (Note20 Ultra, installed app, deployed build): a generated backup with one 8-bar, 100-note groove imported with "Add"; it showed in Songs as "My groove - medium", opened with the click-only notice, played to the click; Results graded it (F 4.8% from a few keyboard hits) with "NEW BEST!", and Progress listed it under Last runs and Personal bests (not marked Practice). The phone was then returned to its earlier state (IndexedDB and localStorage compared equal to the snapshot).
- Seen, not changed: the song screen still says "Practice runs do not change your best score" next to the click-only notice; for grooves it is misleading (copy fix in G2).

## After the freeze (2026-12-11, docs only)
- README: live link, install steps for current Chrome, back up / update / reinstall section, what a backup does and does not hold; Block I screenshots.
- Reinstall on the phone with the new icon and a full data restore logged in `final-checklist.md`; storage rules note the active kit and latency restore.
- GitHub repo About: website link, description and topics.
- Offline cold start of the installed app checked on the phone (network blocked for Chrome); logged in `final-checklist.md`.

## Polish sprint Block I (final fixes)
- Kit view and kit editor: piece labels always fit inside the piece (smaller text, then the first letter); "KICK" is no longer cut to "KICI".
- Practice drawer: the playfield moves beside it and re-fits, so no lane or piece is covered; speed shows once (presets 50%, 75%, Normal); the drawer ends above the pad row and fades where it scrolls.
- MIDI monitor: one truthful status: "No kit connected yet" in grey, or "Kit connected: <name>" in green.
- Progress: with no recorded runs it shows the "No runs yet" card with Play the demo song; best rows show only with a grade and stars.
- Song start: the four audio choices are an even two-by-two block; Start stays at the top.
- Stage theme follows the design bible: selected choices cyan, the selected Settings tab marked in magenta, cyan switches and sliders, neutral Test sound buttons, cyan Learn all pads. Classic unchanged; Stage was already the default.
- Tests: 674 -> 688. Findings: 36 unique, none new.

## Polish sprint Block H (freeze preparation, docs only)
- README rewritten as a short showcase; CLAUDE.md status and next work updated; `final-checklist.md` for the phone and the kit, with the visual findings of the final phone pass.

## Polish sprint Blocks G and F (Phase 9 Progress, Songs list), on main
- Progress screen: days in a row with the last 7 days, total stars, days played, the last 5 runs with grade and date, personal bests per song and difficulty. With no runs yet: "Play the demo song".
- Runs are saved on this device only and go into backups (`progress.json`); restoring merges or replaces them. A run with no hits is not counted.
- Songs: one "Add songs" button opens Song folder, Files or zip, and the demo song. Delete is small and asks first. Each song shows its difficulties and a "Best grade" chip.
- Kit view: the lowest piece (kick) and its glow stay clear of the pad row.
- Tests: 643 -> 674. Findings: 36 unique (was 48), none new.

## Polish sprint Block E (Phase 7 first-run journey, hi-hat fix, Block C review fixes), on main
- Kit view: the kit fills the playfield height and spreads into the free width between the HUD gutters; at least 20 px between pieces; judgement words have no plate.
- Phone (Note20 Ultra over adb): kit view and Highway at 60 fps, p95 16.7 ms.
- Results after a run with no hits: "No hits detected. Is the kit connected?" with Kit, Monitor, Try again and Back; no stars, grade, tip or best. The empty timing chart is gone when there is no timing.
- First-run journey (`#/start`): Connect, Check signal, Learn pads, Calibrate, First groove (demo song, 75%, wait mode, hi-hat and kick only). Skip, Back and Close on every step. Offered on Home on a fresh start; Kit can run it again.
- Hi-hat: Learn all pads can no longer lose closed or pedal (optional steps cannot take a required note; hints about the pedal; defaults restored on Finish); saved kits are repaired once.
- Tests: 615 -> 643. Findings: 48 unique, none new.

## Polish sprint Block C (Phase 6: kit view and Results), on main
- Kit view restyled with tokens and sprites: flat piece bodies with a soft highlight, ring halo sprite, no blurred shadows or gradients (also in the kit editor stage).
- One judgement word per lane or piece, never overlapping: lanes put it in the label band under the hit line (notes clipped above it), kit view on the piece; the label hides while the word shows. Under 16 px only the shape is drawn.
- A miss no longer flashes (no light block behind MISS); hits flash with a soft lane-shaped fade in the lane colour.
- HUD: SCORE label, number and GRADE row with padding from the top edge.
- New Results: 1 to 3 stars with a one-time burst, encouraging headline, grade letter only for normal runs of 8+ notes, "Practice run: not saved as best" chip, one tip, Try again and Songs. Preview at `#/dev/results`.
- PrePlay, MIDI monitor and the pad row moved to the design tokens and components; no orange except the Start button.
- Phone (Note20 Ultra over adb): Highway, Flat and kit view at 60 fps, p95 16.7 ms.
- Tests: 589 -> 615. Findings: 48 unique (was 89), none new.

## Polish sprint Block D (art)
- Owner art wired: Home hero key art with scrim (srcset, phone variant), brushed-metal texture on Home tiles and Settings panels (Stage).
- New app icon (crossed sticks badge): PWA 192/512, maskable, apple-touch, favicon; logo mark in the header; empty-songs art.
- `scripts/build-art.mjs` (headless Chrome) builds all derived art; originals stay out of the repo.
- Preview build icons redrawn from the sticks (blue badge).
- Tests: 581 -> 589. Findings: 89 unique, none new.

## Polish sprint Block B (Phase 5: Highway renderer), on main
- Highway (light perspective, far end 62%, depth linear in time) is the default lanes look; Flat stays as a toggle (Settings > Appearance, Play drawer).
- Lanes renderer rebuilt: static layer drawn once per layout, notes and glow as pre-rendered sprites, 5 px hit line, alive edge on the next lane.
- Judgement words in their own lane with a shape (PERFECT star, GOOD tick, OK dot, MISS cross), 60 ms in, 400 ms out.
- Reduced effects setting (no glow, sparks or spotlight). New key `drumbass.playLook`.
- "Tap to play": audio unlocked inside the tap; a start that never begins shows "Tap to try again", then Reload.
- HUD grade appears only after 8 resolved notes.
- check:ui: `--lanes highway|flat`, stuck-audio scenario. Tests: 547 -> 581. Findings: 89 unique, none new. Frame p95 16.8 ms (4x throttle), unchanged.

## Phase 4: Play layout
- Full-bleed playfield; HUD in two gutters (combo, score and grade, Pause, view switch, Practice).
- Practice dock became a 320 px drawer; pad row only without a connected kit; disconnect card; larger count-in; judgement text 36 px.
- No orange or red UI in Play (READY heading, Tap to play, wait prompt, progress and loop colours).
- Renderers share `laneBox` and a `gutter` option; combo moved from canvas to DOM.
- check:ui: strict budget passes (share 86.7%, 100% with kit), mocked-kit scenario with disconnect card. Tests: 541 -> 547. Findings: 98 -> 89 unique, none new.

## Phase 3: shell and Home
- Stage is the default theme (Classic stays in Settings).
- Icon rail (64 px, 14 px labels, reward marker) replaces the old nav; same five items.
- New Home: hero Continue card (last opened song or newest), Play button, kit status chip, Songs and Kit tiles, empty state.
- New components: LinkButton, StatusChip, Logo, HeroArt. New key `drumbass.lastSong`.
- check:ui: `--theme classic|stage`. Tests: 527 -> 541. Findings unchanged: 98 unique, none new.

## Phase 2: foundation
- One token module (`src/tokens`) for colours, type, spacing, radii, motion, touch sizes; CSS variables are generated from it.
- `theme-classic` (default, identical look) and `theme-stage` (Direction A colours) switch; Settings > Appearance > Theme, key `drumbass.theme`.
- All colour literals removed from CSS and canvas code; judgement colours read from the tokens; guard test added.
- Base components with all states and the hidden gallery at `#/dev/components`.
- check:ui reads `color-mix()` colours and audits the gallery; `scripts/png-diff.mjs` compares screenshot sets.
- Tests: 512 -> 527. Check findings 101 -> 98 unique, none new.

## Phase 1: fixes and cuts
- Preview workflow patches the classic service worker so it no longer captures `/drum-bass/redesign/` (found on the phone).
- Preview identity: "Drum Bass Preview" / "DB Preview", tinted icons, title; classic build unchanged.
- Home is the default route (placeholder); Progress placeholder; nav is Home, Songs, Progress, Kit, Settings (labels 14 px).
- Pads and Monitor moved to Kit > Tools (hash routes still work).
- MISS is neutral grey with a cross in lanes and kit view; Results miss count no longer red.
- New default snare and tom 3 colours (stored presets untouched).
- Removed the Ready overlay's "Tap to unlock audio..." paragraph.
- Storage guard test and `storage-rules.md` for the shared origin.
- Tests: 494 classic, 497 end of phase 0, 512 now. Check findings 131 -> 101 unique, none new.

## Phase 0: safety and checks
- Tag `rock-v1-m5`, `DRUMBASS_BASE`, Pages preview workflow, `npm run check:ui`, baseline.
