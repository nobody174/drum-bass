# Open real-world tests

Tick a line when tested and note the result; the first line of the next phase prompt carries the summary.

## Phase 0 (preview and safety), accepted with limits
Reviewer checked the live preview in desktop Chrome. Still open from the phone:
- [ ] PWA install of the preview; offline use of preview and classic; touch.

## Phase 1 (fixes and cuts), run on the phone by Claude over adb (Galaxy Note20 Ultra, Chrome 158)

- [~] Name and icon: Chrome's install dialog showed "Drum Bass Preview" with the blue/cyan icon, but **the preview cannot be installed as its own app**: the classic
      WebAPK's scope (`/drum-bass/`) covers `/drum-bass/redesign/`, so Chrome says "This app is already installed". A home-screen **shortcut** was created
      instead ("Drum Bass Preview", blue icon; opens in Chrome, not standalone). Still to check by eye: both icons side by side on the home screen.
- [x] Opens on **Home**; nav shows Home, Songs, Progress, Kit, Settings; all labels readable (landscape).
- [x] Kit > Tools (scrolled panel): On-screen pads and MIDI monitor open by touch; Kit stays highlighted in the nav. Latency calibration link present
      (not opened). All three are 48 px tall.
- [x] Play (Synthetic Demo Rock, no hits): missed notes show grey "× MISS" in **kit view and lanes**; no red text.
- [x] Saved kit keeps its old colours (snare darker red); the on-screen pads use the new brighter snare. Expected.
- [x] Ready screen: only "Ready", Tap to play, Back.
- [x] Your song (Synthetic Demo Rock) and kit are present in the preview (shared data).
- Found and fixed during this run: the classic service worker served the classic app for the preview URL (see progress.md, phase 1 notes).
- Side effect of the test: the play-view setting was switched to lanes and put back to kit; no score was saved (run paused and left).
- Still open for you: touch feel with sticks, readability at 70 cm, and the home screen with both icons.

## Phase 2 (foundation), for the phone

- [ ] Default look: open the preview; Home, Songs, Kit, Play, Settings look exactly like phase 1 (no colour shift, nothing missing).
- [ ] Settings > Appearance > Theme: switch to Stage; the app turns blue/magenta accents on a bluer black. Reload; the choice is kept. Switch back to Classic.
- [ ] Open `#/dev/components` (type it in Chrome, or add it to the shortcut URL): buttons, chips, switches, slider, rows, badges all readable at arm's length; tap each to feel the press.
- [ ] In Stage theme open Play on a song: notes, judgement words and the grey "× MISS" still read; note any unreadable text.
- [ ] Classic still opens untouched at /drum-bass/ and keeps its own settings.

### Phase 2 phone run by Claude over adb (Note20 Ultra, Chrome 158, preview build)
- [x] Classic (default) Settings > Look looks as before; the new Theme choice (Classic / Stage) is there.
- [x] Stage: orange/cyan/magenta accents on a bluer black in Settings, Home, Songs, Song start, Play. Grey "× MISS" in kit view, magenta progress bar.
- [x] Gallery at `#/dev/components` renders all states in both themes. Found two overflows in portrait (cards, then the inline dialog sample); both fixed.
- [x] Theme put back to Classic and auto-rotate restored after the run.
- Still yours: touch feel and readability at 70 cm, Stage Play with lanes view and real hits.

## Phase 3 (shell and Home), for the phone

- [ ] Home opens first. The hero shows Continue with your last song, one Play button; tap it, it opens the song's Start screen.
- [ ] Open a different song, go Home: Continue now shows that one.
- [ ] Kit chip says "Kit: not connected" without the kit, and "Kit: connected" with the kit plugged in (needs the kit); tapping it opens Kit.
- [ ] Rail: all five labels readable at arm's length, the selected item has a clear marker, every item is easy to hit with a thumb. Landscape and portrait.
- [ ] Settings > Look > Theme: Stage default; Classic still works for Home and the rail.
- [ ] Fresh install or cleared data: Home says "Let's get you playing" and "Add a song" goes to Songs.

## Phase 4 (Play layout), for the phone

Claude ran the layout checks over adb on the Note20 Ultra (Stage theme): READY overlay, count-in, running lanes with grey MISS, kit view with MISS, practice drawer in both views.
Screenshots: `docs/img/redesign/phone-p4-*.png`. Still yours:
- [ ] Play a real groove with the sticks: combo (left) and score (right) readable at 70 cm without looking for them; PERFECT / MISS words readable.
- [ ] Practice drawer while playing: speed, set A and B by touch, drag a handle, close it with the X. Nothing jumps or restarts the song.
- [ ] Kit connected (needs the kit): pad row disappears, the playfield uses the full height; unplug the cable mid-song: Play pauses and the card appears; pads return.
- [ ] Pause, Resume, Restart, wait mode (the "Hit:" prompt is now a panel, not a coloured bar), Kit view <-> Lanes switch.
- [ ] Anything that feels slower or later than before (timing code is unchanged; judge by feel).
- [ ] Portrait: Play is still usable (not a design target).

## Polish sprint Block B (Phase 5 Highway, start fix, grade), for the phone

No phone was attached in the build session: nothing below was checked on the Note20 Ultra. Screens from the desktop check: `docs/img/redesign/phase5-*.png`.
Update (Block C phone run over adb, Chrome tab): the Highway and Flat looks and smooth motion (60 fps, p95 16.7 ms) and grey MISS words were seen on the phone; hits, Reduced effects, the start path and the kit were not.
- [ ] Lanes look like a lit highway (far end narrower), notes readable at 70 cm, kick bar and diamonds clear; the notes move smoothly with no stutter.
- [ ] Settings > Appearance > Lanes: Flat, then open a song: straight lanes. Switch back to Highway from the Play drawer (Practice > View) while paused.
- [ ] Reduced effects on: no glow at the hit line, no sparks; notes still clear.
- [ ] Judgement words appear in the lane you hit: PERFECT (star), GOOD (tick), OK (dot), MISS (grey cross). Readable at 70 cm, not red.
- [ ] Score shows no grade for the first notes; the grade letter appears after about 8 notes.
- [ ] "Tap to play" starts the count-in every time, also after leaving the app in the background and coming back. If it ever says "Sound did not start", tap "Tap to try again"; note whether it then started, and whether other Drum Bass tabs were open.
- [ ] With the kit: hit along with a groove; the flash and word land in the right lane, nothing feels later than before (timing code unchanged).

## Polish sprint Block C (kit view, Results, MISS fixes), for the phone

Checked by Claude over adb in a Chrome tab on the Note20 Ultra (live deploy, demo song, no input): Highway, Flat and kit view render as in `docs/img/redesign/blockc-phone-*.png` and run at 60 fps (p95 16.7 ms); the Results screen appears at the song end. Not checked: the installed app (full screen), the kit, real hits (PERFECT, GOOD, OK words and flashes were only seen in tests and on desktop).
- [ ] Play the demo and hit some notes: one word per lane under the hit line (PERFECT star, GOOD tick, OK dot, grey MISS cross); words never cover notes or each other; the lane label comes back after the word.
- [ ] Miss a few notes: no light block appears behind MISS.
- [ ] HUD: SCORE, the number and GRADE sit clear of the top edge; the grade appears after about 8 notes without moving the score.
- [ ] Kit view: words sit on the pieces on a dark plate, one per piece, readable at 70 cm; no "MISS" spills onto a neighbour piece. The ring glow looks soft (no hard edge).
- [ ] Results after a normal run: stars, headline, grade, tip; Try again restarts, Songs goes back. After a practice run (speed 75% or wait mode): the "Practice run: not saved as best" chip and no grade letter.
- [ ] Song screen (PrePlay): Difficulty, Audio, View and Count-in buttons; offset and speed sliders; Wait mode switch; piece chips toggle; Start opens Play with those settings.
- [ ] Kit > Tools > Monitor: Connect MIDI (cyan), Demo pattern, Pause, Clear, Copy log all work; with the kit, hits show in the log.
- [ ] Pad row (virtual play): each pad shows its colour edge, shape and word; tapping a pad hits that lane.

## Polish sprint Block D (art), for the phone

No phone was attached. Screens: `docs/img/redesign/blockd-*.png` (desktop Chrome).
- [ ] Home in landscape: the stage art fills the hero, the drum kit is visible right of the title, title and Play button read easily at 70 cm.
- [ ] Home in portrait: the art is a band above the title.
- [x] (2026-12-11, reinstalled: new icon shown, see `final-checklist.md`) Update the app: the home-screen icon becomes the orange crossed sticks on a dark badge, and Samsung's launcher crop does not cut the sticks. (An installed PWA can take a while to refresh its icon; uninstall and reinstall to force it. Back up first: Settings > Data.)
- [ ] Settings in Stage: panels show a faint brushed metal; no visible tile repeat.
- [x] (2026-12-11, network blocked for Chrome, see `final-checklist.md`) Offline: open the app with flight mode on; the hero and icons still show.

## Polish sprint Block E (first-run journey, hi-hat, kit view fit, Results without hits), for the phone and the kit

Checked by Claude over adb in a Chrome tab (live deploy, demo song, no input): kit view and Highway at 60 fps (p95 16.7 ms), Results without hits, journey steps 1, 2 and 5, and the hi-hat repair of the saved "(real kit)" preset (closed 42, open 46, pedal 44, half-open 23). Not checked: the kit, real hits, the installed app full screen, a full journey on the phone (Learn, Calibrate and the groove start were run in desktop Chrome only).
- [ ] Kit > Presets: "Alesis Nitro Max" (not the real-kit one) has hi-hat closed and pedal both on 42 (an older conflict). Fix it with Learn all pads or delete that preset if it is not used.
- [ ] Fresh start (or Kit > Run first-time setup again): Connect with the kit plugged in shows "Kit connected: Alesis Nitro Max"; Check lights the piece you hit; Learn all pads; Calibrate; First groove opens the demo at 75% with wait mode, only hi-hat and kick to play. Skip, Back and Close work on every step.
- [ ] Learn all pads, hi-hat: closed with the pedal pressed down gives 42, open gives 46, pressing the pedal alone gives 44. If the splash step hears 44, the box offers only Keep; keep and skip. The summary shows closed 42 and pedal 44.
- [ ] After the update, Kit shows the hi-hat zones of "Alesis Nitro Max (real kit)" as closed 42, open 46, pedal 44, half-open 23 (the one-time repair). Play: closed hi-hat hits and pedal chicks count (no stray hits).
- [ ] Kit view at 70 cm: pieces fill the height, none overlap, the MISS and PERFECT words read well on the pieces without a plate.
- [ ] Play the demo without touching anything: Results says "No hits detected. Is the kit connected?" with Kit and Monitor; no stars, no grade, no tip, no chart.

## Polish sprint Blocks G and F (Progress, Songs list, kit view kick), for the phone

Checked by Claude over adb in a Chrome tab (live deploy before the review fixes, demo song, no input): Songs list with chips, Add songs choices, the delete question (Keep), kit view at 60 fps with the kick clear of the pad row, Progress after a run. Your own progress was saved first and put back after. Not checked: a real import through the new choices on the phone, a run with real hits (stars, grade and best on Progress), backup and restore with progress on the phone, the installed app full screen.
- [ ] Progress with no runs: "No runs yet" and "Play the demo song" opens the demo's start screen.
- [ ] Play the demo with hits (pads or kit). Progress shows 1 day in a row, today's dot lit, the run with grade and stars, and a personal best for that difficulty; Songs shows "Best grade X" on the card.
- [ ] Play the demo without touching anything: Progress does not change (a run without hits is not counted).
- [ ] A practice run (speed 75% or wait mode) shows a Practice chip in Last runs and does not change the personal best.
- [ ] Next day: play once; days in a row goes to 2.
- [ ] Settings > Data: export a backup, check that "Clear everything" empties Progress, then restore; Progress comes back.
- [ ] Songs > Add songs: Song folder and Files or zip open the same pickers as before and import a Clone Hero song; Import demo song appears only when the demo is not in the list.
- [ ] Songs > Delete on a song: the question shows Delete and Keep; Keep leaves it; Delete removes it.
- [ ] Kit view at 70 cm: the kick and its glow are fully visible above the pad row.
