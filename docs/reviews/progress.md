# Redesign progress

Branch `redesign`, tag `rock-v1-m5` = classic Rock look (main at the start). Phase plan: section 12 of
`2026-12-drum-bass-redesign.md`. Storage rules for the shared origin: `storage-rules.md`.

| # | Phase | Status |
|---|---|---|
| 0 | Safety and checks | **done** (accepted by the owner with limits: reviewer loaded the live preview in desktop Chrome and an 800x360 frame; not tested: PWA install, offline, touch, phone frame rate, kit) |
| 1 | Fixes and cuts | **done** (accepted; phone run over adb) |
| 2 | Foundation | **done** (reviewer: go; phone run over adb: both themes, gallery) |
| 3 | Shell and Home | **done** (reviewer: go; phone: Home renders in landscape over adb; rail thumb reach still to judge by hand) |
| 4 | Play layout | **waiting for real-world test** |
| 5 | Highway renderer | **waiting for real-world test** (polish sprint Block B; phone and kit not checked) |
| 6 | Kit view and Results | **waiting for real-world test** (polish sprint Block C; phone checked over adb in a Chrome tab; kit not checked) |
| 7 | First-run journey | **waiting for real-world test** (polish sprint Block E; fresh-install walk in desktop Chrome with virtual input; kit not checked) |
| 8 | Songs and Song start | **started** (polish sprint Block F, light: Songs list; Song start redone 2026-12-13; tier chips, tier filter, search and A-Z added the same day with estimated limits, see `song-tiers.md`; limits not tuned, no manual pin) |
| 9 | Progress | **waiting for real-world test** (polish sprint Block G; phone checked over adb in a Chrome tab; kit not checked) |
| 10 | Polish and switch | not started |

## Planned after the freeze: "Make your own groove" (note editor)

Feasibility check done 2026-12-11 (`groove-editor-feasibility.md`, plan in `groove-editor-plan.md`). Blocks G1 to G4 built; phone check done 2026-12-12 (see changelog); the real-kit check of recording is still open.

| Block | What | Status |
|---|---|---|
| G1 | Chart builder and song record (`format: "editor"`, `saveEditorSong`, Play ranked rule, backup format) | built 2026-12-11 (e4552af); phone-checked, see changelog |
| G2 | Tap grid screen and loop preview (route `groove`, 8th/16th grid, undo/redo, copy bar) | built 2026-12-11 (ae9fcd0); desktop-checked at 800x360, phone-checked 2026-12-12 |
| G3 | Save, list, edit, delete and backup (`Mine` badge, Edit, restore) | built 2026-12-11 (commit below in changelog); desktop-checked, phone-checked 2026-12-12 |
| G4 | Record from pads and kit (count-in, overdub, quantize) | built 2026-12-12; desktop-checked with the keyboard, pads phone-checked 2026-12-12, **real-kit check pending** |

## Phase 0 notes

- Tag `rock-v1-m5` on `origin/main` (`b6af75f`). Preview deploys from `redesign` (workflow `preview.yml`); `redesign` is allowed in the github-pages environment.
- Design doc corrections: 494 tests on classic (497 at the end of phase 0), not 672; a `main` push overwrites the preview.

## Phase 1 notes

- Preview build is named "Drum Bass Preview" / "DB Preview" with a cyan/blue icon set (`assets/preview-icons/`, made by
  `node scripts/generate-icons.mjs --preview`; since Block D made by `node scripts/build-art.mjs`: the sticks icon on a
  blue badge). The classic build output is unchanged.
- Nav: Home, Songs, Progress, Kit, Settings. Default and unknown routes open Home (placeholder). Progress is a placeholder.
  Pads and Monitor left the nav; they are links under Kit > Tools (`#/pads`, `#/monitor` still work).
- MISS is neutral grey with a cross ("× MISS") in lanes and kit view (`src/render/judgeStyle.ts`); no red judgement text.
- Snare `#e5322d` -> `#ff4b3e` and tom 3 `#9b5de5` -> `#a07bff` in the default preset, palette preview and theme tokens.
  Saved presets keep their stored colours (storage rule 5); "Reset to Nitro Max default" applies the new ones.
- Removed the always-on "Tap to unlock audio and start..." paragraph from the Play Ready overlay. The speed/wait/hidden
  summary line and the dock itself stay until phase 4.
- Design doc corrections found: the "today" snare and tom 3 colours in 8.1 are the old theme values, the real preset used
  `#e5322d` and `#9b5de5`; the doc's `drumbass.` key prefix differs from the existing `drum-bass.` keys (kept, new keys only);
  an IndexedDB version bump would break classic, so no new stores (storage rule 2).
- **Preview vs classic service worker (found on the phone):** the classic SW (scope `/drum-bass/`, from the tag) answered navigations to
  `/drum-bass/redesign/` with its precached classic index.html, so a phone with classic installed never showed the preview. Fix in
  `preview.yml`: `scripts/patch-classic-sw.mjs` adds a `navigateFallbackDenylist` for the preview path to the classic build made from the tag.
  Nothing on main or in the tag changed. A later push to `main` redeploys unpatched classic and breaks the preview again until the next
  `redesign` push.
- **Install limitation:** because the classic WebAPK scope contains `/drum-bass/redesign/`, Chrome offers no separate install for the preview (only a shortcut).
  If a standalone preview install is needed, serve the preview outside `/drum-bass/` (a second Pages repo), or accept the shortcut.
- Phase 1 verified on the phone over adb: Home default, 5-item nav, Kit > Tools, grey "× MISS" in both views, Ready screen. See open-tests.md.

## Phase 2 notes

- Tokens live in `src/tokens/tokens.ts` (colours per theme, drum colours, judgement colours, type scale, spacing, radii, motion, touch sizes).
  `applyTheme()` (called in `main.tsx`) injects the CSS variables and sets `theme-classic` or `theme-stage` on `<html>`. Default is **classic**,
  whose values are exactly the old CSS values. Choice is stored under the new key `drumbass.theme` (classic never reads it).
- No colour literals remain in CSS, `src/render`, `ui/kit/draw.ts` or the components; `src/tokens/tokens.test.ts` enforces it. Allowed exceptions:
  the colour-blind palette and saved/default kit preset colours (`kit/model.ts`, `kit/migrate.ts`, `storage/backup.ts`), which must keep stored values.
- `judgeStyle.ts` reads `JUDGE_TOKENS`. Canvas renderers read `colors()` once per renderer (a theme change applies the next time Play or Kit view opens).
- Base components in `src/components/` with `src/styles/components.css` (classes `ds-*`): Button (primary, secondary, ghost, danger), IconButton, Chip,
  Segmented, Switch, Slider, Card, Stat, ListRow, Badge, ProgressBar, Toast, Dialog. Gallery: `#/dev/components` (not in the nav; also a Theme switch).
- Existing screens still use their old classes; they switch colours with the theme because they read the tokens. Phase 3+ moves them to the components.
- Pressed state is a 2 px move, not a scale, so the touch target stays at 48 px (check:ui caught a 46 px target with scale).
- Classic-theme look compared with the phase 1 build at 800x360 (`scripts/png-diff.mjs`): 0.000% differing pixels on 9 of 10 screens; Monitor 0.18% (removed colour fallbacks).
- check:ui: now parses `color(srgb ...)` (what `color-mix()` computes to) and audits `dev/components`. 98 unique findings (101 before, 3 resolved), none new.
- Doc corrections: the design doc's 8.4 has no pressed state for the segmented control (added); test count in doc (672) was wrong, now 527.

## Phase 3 notes

- **Stage is now the default theme** (owner decision, after phase 2). A theme chosen in Settings is kept; Classic stays one tap away
  (Settings > Look > Theme). This differs from the phase 3 prompt text ("keep classic as default"); the owner's later message wins.
- Rail: `src/components/NavRail.tsx`, styles in `src/styles/shell.css`. 64 px wide in landscape, labels 14 px sentence case, selected item has a 3 px
  `--reward` marker, pressed uses `--panel-2`, focus is the cyan ring. Same markup is the bottom bar in portrait. Scratch/noise on the rail only under `.theme-classic`.
- Home: `HomeView` (presentational), `Home` (loads songs and MIDI state), `src/home/homeModel.ts` (pure: Continue target, kit chip, last-song key).
  Hero is a tier-3 surface (gradient, SVG stage lights and cymbal rings, angled corner cut, no raster art, no animation). One 56 px Play button.
  Empty state: "Let's get you playing" with "Add a song" to Songs. Kit status chip links to Kit and says the state in words.
- New storage key `drumbass.lastSong` (written when a song's Start screen opens). Classic never reads it. No other storage change.
- New components: LinkButton, StatusChip, Logo, HeroArt (gallery shows them).
- Design doc corrections: a 56 px rail cannot hold a 14 px "PROGRESS" label (about 62 px); using 64 px and sentence case. Home's "Practice a part", "Goals"
  and the streak chip need later phases (curriculum, tiers, Progress), so they are not built as dead buttons.
- Not touched: Play, judge, transport, calibration, MIDI input.

## Phase 4 notes

- **Layout:** Play is full-bleed. `.shell-main.bleed` removes the padding, the canvas fills `.pl-field`, the dock and the old buttons are gone.
  Playfield share is 86.7% at 800x360 with the pad row visible (48 px row) and 100% with a real kit connected.
- **Gutter HUD** (`ui/play/PlayHud.tsx`, 120 px gutters over the canvas edges, token `--gutter`): combo left (56 px), score and grade so far right (40 and 36 px),
  Pause, Kit view / Lanes and Practice buttons (48 px). Numbers are written to text nodes from one RAF loop, so a hit never re-renders Play; score is polled at 10 Hz.
- **Renderers** take a `gutter` option and share `render/playfield.ts` (`laneBox`), so the phase 5 highway can replace the lanes renderer without touching the HUD.
  The combo is no longer drawn on the canvas. Judgement text is 36 px (token) with a dark outline. Count-in digits are larger (up to 120 px).
- **Practice drawer** (`ui/play/PracticeDock.tsx`): slides in from the left, 320 px, over the playfield; speed, presets, A-B loop with handles, Set A/B/Clear,
  show/hide pieces and (kit view) approach time. Mounted only while open; Escape and the X close it. Same handlers and behaviour as the old dock.
- **Pad row:** shown only without a connected MIDI input (`kitChip` state), or after "Use on-screen pads". Keyboard virtual input is unchanged.
- **Disconnect card:** if a connected kit drops during a run, Play pauses and shows "Kit disconnected" (pads come back at once); "Use on-screen pads" dismisses it.
  Only the connection state is read; MIDI handling is untouched. Checked with a mocked Web MIDI in `check:ui`.
- **No orange or red UI in Play:** READY heading is text colour, the primary button is `--alive` (`ds-btn-play`), wait prompt is a panel with an `--alive` border
  (its pulsing glow is gone), error text is plain text, progress and loop marks use `--alive` and `--loop-mark`. Drum colours stay on pads, notes and pieces.
- **Unchanged:** judge, transport, scoring, latency, MIDI input (`git diff` over `src/game`, `src/kit`, `src/midi`, `src/audio`, `src/storage` is empty).
  New golden test `ui/play/inputPath.test.ts` pins the recorded-input to judgement results (events, score, combo, grade).
- No new storage keys.
- **Design doc corrections:** 8.4 says the Primary button is `--primary` (orange) while 8.8 says no orange in Play; Play uses `--alive` for its one primary action.
  "Drawer ... focus trapped": implemented as focus-on-open, Escape and a close button, not a full trap (see backlog).

## Phase 4 real-kit smoke test (2026-12-06, phone + Nitro Max connected, adb-driven)

- Play with the kit connected: pad row hidden, lanes full-bleed, score and buttons in the right gutter, MISS grey with a cross, hit line in the stage token colour. Looks as designed.
- Observed once: "Tap to play" did nothing (the transport's `ctx.resume()` was called on each tap but never resolved, no console error) on a preview tab opened after many Chrome tabs and a prior session. Classic Play started fine; after opening classic Play once, a fresh preview Play tab started normally. Not reproduced on the clean tab. Suspected stale audio state in Chrome or an old tab, not a code regression, but not proven. If it comes back, check: other open Drum Bass tabs, Android audio focus, and whether the tab was restored from the background.
- Still to do by hand: hit the real pads during a song (judgements, latency feel at 73 ms input) and unplug the cable to see the disconnect card.

### Real-kit run result (2026-12-06, preview Phase 4 build, input latency 73 ms applied)

One full song on "easy" with the real Nitro Max over USB-OTG: grade F, 33.0 %, score 8,450, max combo 5, perfect 43 / good 34 / ok 32 / miss 147, 86 stray hits. Timing histogram roughly centred, overall bias **18 ms early** (kick on time, hi-hat 28 ms early, snare 15 ms early). Kit input path works end to end (MIDI notes reach the lanes, scoring and results screen work). The consistent early bias suggests the 73 ms calibration is about 15-20 ms too high: try 55-60 ms and replay. One run by a beginner, so treat as a hint, not a measurement.

## Polish sprint (2026-12-11), on `main`

| Block | What | Status |
|---|---|---|
| A | Art assets (owner) | **done** (three images delivered in docs/art-incoming/, not committed) |
| B | Phase 5 Highway + judgement words; "Tap to play" fix; grade after 8 notes | **waiting for real-world test** (no phone attached in this session) |
| C | Phase 6 Kit view + Results; MISS overlap, MISS block, HUD layout, kitView/draw.ts sprites, Results/PrePlay/Monitor/pad row on tokens | **waiting for real-world test** (phone run over adb: Highway, Flat, kit view, Results, frame times; kit not checked) |
| D | Wire the art: hero, metal texture, sticks icon, PWA icons, logo, empty-songs | **waiting for real-world test** (no phone attached: installed icon not checked) |
| E | Block C review fixes (kit view fit, Results without hits, empty histogram); Phase 7 first-run journey; hi-hat zones fix | **waiting for real-world test** (no kit; virtual and mock input only; phone run over adb in a Chrome tab: kit view, Highway, Results without hits, journey screens, hi-hat repair read back) |
| G | Phase 9 Progress (streak, stars, last runs, personal bests; in backups); kit view kick clear of the pad row | **waiting for real-world test** (phone run over adb in a Chrome tab: Progress, kit view; no kit) |
| F | Songs (light): one Add songs button, Delete asks first, difficulty and best-grade chips | **waiting for real-world test** (phone run over adb: list, choices, delete question; no real import done on the phone) |
| I | Final fixes from the Block H phone pass: kick label, Practice drawer, MIDI monitor status, Progress empty state, Song start audio choices, Stage colours | **done** (688 tests, check:ui 36 unique / 0 new; phone screenshots over adb) |
| H | Showcase and freeze preparation: README, CLAUDE.md status, final checklist, final phone pass (docs only) | **done** (674 tests, check:ui 36 unique / 0 new; 10 visual findings listed in `final-checklist.md`, not fixed) |

### Block B notes (Phase 5: Highway renderer)

- **Highway is the default lanes look, Flat is one tap away.** One renderer (`src/render/lanes.ts`) draws both; the geometry
  (`src/render/highwayGeometry.ts`) narrows the far end to 62% of the hit-line width (token `PLAYFIELD.topRatio`), and depth is
  **linear in time**, so equal gaps in time are equal gaps on screen. With ratio 1 every position equals the old flat `laneBox`
  (unit-tested). Below the hit line the lanes keep the hit-line width, so the label band stays out of the HUD gutters.
- **Cost:** the static parts (background, spotlight, lanes, dividers, neon edges, hit line and its glow, labels) are drawn once per
  layout into an offscreen layer; a frame is one `drawImage` of that layer plus sprites. Notes are pre-rendered sprites (lane colour,
  dark outline, light rim) scaled by depth; kick stays a bar with an outline. Glow is a sprite made of stacked translucent discs
  (no gradient object, no blur), at most 3 per frame (`PLAYFIELD.glowPerFrame`). `renderRules.test.ts` guards the new files.
- **Judgement words** sit in their own lane above the hit line, with a shape: PERFECT star, GOOD tick, OK dot, MISS cross
  (grey, never red). They are sprites (word + shape + dark outline built once, after the web fonts load), faded in over 60 ms and out
  over 400 ms, scaled down to fit narrow lanes but never under 16 px. A chord shows one word per lane instead of one word in the middle.
- **Next lane:** a 2 px `--alive` edge runs along both sides of the lane(s) of the next note, from the hit line up to the note.
  Wait mode keeps its own highlight. Hit line is 5 px `--reward`; progress bar 5 px.
- **Settings:** Settings > Appearance has *Lanes* (Highway / Flat) and *Reduced effects* (no glow, no sparks, no spotlight);
  the Play drawer (lanes view) has the same three choices. Stored under the new key `drumbass.playLook`. OS "reduce motion" still
  removes motion (word rise, pulsing) on its own.
- **"Tap to play" did nothing (sprint item 3):** the button now (1) calls `resume()` and plays one silent sample synchronously inside
  the tap, before anything is awaited, and (2) watches the start for 3 s (`ui/play/startAudio.ts`). A start that never begins shows
  "Sound did not start. Tap again to retry." with **Tap to try again**; after a second stuck try it also offers **Reload** and tells the
  player to close other Drum Bass tabs. If a stuck start completes later, Play still enters the playing state. Double taps while
  starting are ignored. The transport is unchanged. Possible cause found while reading the code: `transport.play()` awaits a pending
  speed render before calling `ctx.resume()`, which then runs outside the tap; the unlock-in-the-tap covers that case too.
  `check:ui` fakes a context whose `resume()` never answers and checks the retry and Reload offers.
- **Grade after 8 notes (sprint item 4):** the HUD grade shows only after 8 resolved notes (`ui/play/hudModel.ts`).
- **Unchanged:** `git diff e553db0 -- src/audio src/game src/midi src/kit src/storage` is empty. Kit view still draws its old way
  (Block C).
- **check:ui (strict):** 89 unique findings before and after, 0 new, 0 resolved. Playfield share 86.7% (100% with kit).
  Frames at 4x CPU throttle, 30 s demo song: before p50 16.7 / p95 16.8 ms; Highway p50 16.7 / p95 16.8 ms (max 50 ms, 0 long tasks);
  Flat p50 16.7 / p95 16.8 ms. Headless desktop Chrome is capped at 60 Hz, so this shows "no regression", not phone headroom.
- **Reviewer (fresh agent) before push:** one must-fix, fixed: lane shapes and edges were drawn straight from the far end to the bottom while the geometry bends at the hit line, so the hit line and outer notes sat ~10 px off the drawn lanes (now drawn through the hit-line corner, `edgePoints` test). Also fixed: a stale stuck counter after a late start, and a late start landing while the app is in the background now pauses at once. Left as backlog: Classic theme draws the neon edges in its amber live colour.
- **Tests:** 547 -> 581.
- **Not checked:** no phone was attached (no adb screenshots, no frame rate on the Note20 Ultra, no touch feel), no kit.
- **Doc corrections:** Settings said there is no reduced-effects setting and mentioned "shakes" (there are none); the check's banned-API
  grep flags any gradient or even the word `shadowBlur` in a comment under `src/render/`, which is stricter than the hard rule's
  "per frame" wording; the new code meets the strict version.

### Block G and F notes (Phase 9 Progress, Songs list, kit view bottom margin)

- **Progress (Phase 9):** `#/progress` replaces the placeholder. Cards: streak ("days in a row", with the last 7 days as dots, today ringed), total stars and days played, the last 5 runs (title, Today / Yesterday / date, difficulty, accuracy, grade or a Practice chip, stars) and personal bests per song and difficulty (best score from the song record, best grade and stars from progress; each song links to its start screen). No runs yet: "No runs yet" card with "Play the demo song" (imports the demo once if needed, then opens its start screen). Tokens and design-system components only; no animation.
- **Data:** new key `drumbass.progress` (format in `storage-rules.md`): last 50 runs, played days (local dates, max 1100), best per song and difficulty. A run is recorded once when Results opens; not for previews, runs that ended before any note, or runs **without a single hit** (kit unplugged: no day, no run; reviewer item). Practice runs count as a played day but never as a best. The streak counts from today, or from yesterday if today has no run yet. Read strictly: malformed entries, impossible dates and `__proto__` keys are dropped.
- **Backup:** `progress.json` is in every backup (light ones too). Replace mode restores it exactly; add mode merges (days united, newest 50 runs, better best kept) and first moves runs and bests to the song ids used on this device (a song skipped as a duplicate, or given a new id because its id was taken). A failed write is a warning in the import summary, not "progress restored". Older backups without the file leave progress alone. Clear everything clears it; Clear settings does not. Settings > Data texts mention progress.
- **Songs (Block F, light):** the header has one "Add songs" button (cyan play style, `aria-expanded`); it opens three choices: Song folder, Files or zip, Import demo song (only when the demo is not in the library). The file inputs, accepted types, duplicate question and status messages are the same code as before. Delete is a small transparent text button in the card corner; it asks "Delete this song?" with Delete (danger) and Keep, and focus moves to Keep, then back to Delete (reviewer item). Cards show difficulty badges in difficulty order and a "Best grade X" chip when progress has one, plus the best score as before.
- **Kit view kick (owner's phone):** the pedal outline already kept 14 px above the pad row, but its lit halo (14 px) and the hit flash reached the pads, so it looked cut off. `fitKit` has a separate bottom room, token `PLAYFIELD.kitBottom` = `kitMargin` + `kitHalo` (28 px); the halo spread is a token now too. A test checks at all four canvas sizes that every piece's outline, flash growth and halo stay above the pad row. The approach rings still start outside the pieces and can pass under the pads at the start of their travel (faint, by design).
- **Checks:** tests 643 -> 674 (progress model 17, Progress view 2, Songs 3, backups +7, Results rule 1, kit fit +1). check:ui strict: 36 unique findings (was 48), 0 new, 53 resolved; frames p50 16.7 / p95 16.8 ms at 4x CPU throttle. Classic and preview builds pass. Progress with data and the Songs states were also shot in desktop Chrome with seeded data (`blockg-progress-data-*`, `blockf-library-*`).
- **Reviewer (fresh agent):** no must-fix. Fixed: runs without hits counted as play days; merged bests could attach to no song or the wrong one after an add-mode restore; a failed progress write reported success; focus dropped to the page after a choice, Delete or Keep; parse kept the first 50 runs instead of the newest; impossible dates accepted; `kitBottom` now tested against margin + halo; `aria-controls` only while the choices exist. Left as nits: a Progress screen left open past midnight keeps yesterday's "today" until reopened; "Last runs" still lists a deleted song (its runs stay; it no longer counts in stars).
- **Phone run (Note20 Ultra, Chrome 158, live deploy `index-D5jgMnlh.js`, Chrome tab 808x331, dpr 2.625, demo song, no input):** Songs list, Add songs open, delete question (Keep pressed, nothing deleted). Kit view p50 16.6 / p95 16.7 ms, 9 of 1194 frames over 20 ms (59.7 fps); the kick and its halo sit clear of the pad row. Progress after the run showed it (that build still recorded no-hit runs; fixed after review). The owner's own progress was saved before the run and put back after it (`progressRestored: true`). Screens: `docs/img/redesign/blockg-phone-*.png`, `blockf-phone-*.png`; numbers: `docs/reviews/phone-blockg.json`. Auto-rotate was switched to landscape for the run and restored.

### Block E notes (Block C review fixes, Phase 7 first-run journey, hi-hat zones)

- **Kit view fills the playfield (review item 1):** the kit is no longer drawn on a centred 16:9 box. `fitKit` (render/kitGeometry.ts) sizes it from the kit's own outline: the pieces fill the height between the progress bar and the pad row (14 px margin, token `PLAYFIELD.kitMargin`), and their positions spread sideways into the free width between the HUD gutters, at most 1.5x the 16:9 width (`PLAYFIELD.kitStretch`); piece sizes stay as saved, so pieces only move apart. A kit too wide for the space shrinks instead. Tests check the default Nitro Max at 800x306, 740x306 and 915x358 (the Play canvas at those phone sizes): top and bottom on the margins, inside the gutters, using more than 80% of the free width, and no two pieces closer than 20 px (outline sampling, pedal as a box; token `PLAYFIELD.kitGap`). The phone run showed the snare's lit rim touching tom 1 at the real canvas size in a Chrome tab (808x281, smaller than the 306 px first tested), so `fitKit` now also keeps that gap, shrinking pieces a little when needed (never below 70%): 95% at 800x306, 93% at 740x306, 94% at 808x281, 100% at 915x358; that size is in the tests too. The hit-flash ring grows 15% instead of 45% so it stays inside the gap. The default positions in `createDefaultPreset` did not change.
- **MISS plates (item 1):** the dark plate behind kit-view words is gone. The word keeps its 5 px dark outline; the piece label is still covered by the label-free layer copy while the word shows, so label and word never mix.
- **Results without hits (item 2):** notes went by but nothing was hit: "No hits detected" + "Is the kit connected? Check the cable in Kit, or watch the pads in the MIDI monitor." Hits arrived but none matched a note (stray only): "No notes hit" + "Your hits went to pads with no notes here. Check the pad setup in Kit." Both: a neutral drum outline instead of stars, no grade letter, no score line, no tip, no best-score chip, and four buttons: Kit (cyan), Monitor, Try again, Back. `starsFor` now gives 0 stars when nothing was hit. One existing test asserted 1 star for 8 misses and no hits; it now asserts 1 star for a run with a single hit among 41 notes (the forgiving rule is still tested), and a new test asserts 0 stars for zero hits, as the owner asked. Preview: `#/dev/results?v=nohits`.
- **Empty histogram (item 3):** with no timed hit the Timing block is one line ("no notes hit, so no timing yet", plus the stray count); per-piece rows with no hits say "no hits" instead of "on time".
- **First-run journey (Phase 7):** `#/start`, full screen (no rail), five steps with progress dots: Connect (Connect kit asks for MIDI; shows "Kit connected: <name>" or what is wrong, in words), Check signal (hit any pad, or tap one of the kit's pieces on screen; the piece name lights up; Next unlocks after a hit), Learn pads (the existing Learn-all-pads wizard; every change is saved at once), Calibrate (the existing calibration section), First groove (imports the demo song if it is not there, never twice, then opens Play at easy, 75%, wait mode on, count-in 4, every piece but hi-hat and kick hidden). Every step has Skip for now, Back (from step 2) and Close; Close and the last step mark the journey done. It resumes at the last step if left half way. Home offers "Start setup" as its main action only on a fresh start (journey not done and no songs); Kit has "Run first-time setup again". Demo-song helpers moved from Library to `home/demoSong.ts` (Library behaviour unchanged).
- **Fresh-install walk (desktop Chrome, 800x360, new profile, virtual input):** Home shows Start setup; Connect (skipped, no MIDI in headless Chrome); Check (Next disabled, tap Snare, "Heard: snare", Next enabled); Learn (all 13 steps answered with the simulate button: 13 of 13 learned); Calibrate; Back to Learn and forward again; First groove opens `#/play/<demo>?d=easy&m=full&c=4&v=lanes&a=2.2&r=0.75&w=1&h=snare,tom1,...` and Play shows "Speed 75% - Wait mode - 2 pieces hidden" (the demo has hat, snare, tom 1 and kick); stored state `{"done":true}`. Close from step 3 returns to Home. No page errors. Screens: `docs/img/redesign/blocke-start*.png`, `blocke-journey-*.png`.
- **Hi-hat zones (sprint item 2):** cause, reproduced in tests: the hi-hat pad sends closed (42) or open (46) depending on the foot pedal. With the pedal up the closed step hears 46, which open already holds; Replace moves it, and the open step later takes it back, so closed ends with no note. The pedal (44) went the same way: the splash step heard the pedal's 44 (the kit evidently has no separate splash note) and Replace moved it to splash. Fixes: (1) an optional step (half-open, splash) can no longer take a required zone's note: the duplicate box offers Keep only and says "Keep, then Skip"; (2) a hi-hat duplicate explains the pedal ("For closed, keep the pedal pressed down while you hit"); (3) Finish puts the manual default back on any required zone left without a note, if no other zone uses that note, and says so on the summary; (4) a one-time repair of saved kits (`repairHihatZones`, meta key `kitRepair.hihat`): pedal missing and 44 in the splash slot moves 44 back to pedal; closed, open or pedal still missing get 42, 46 or 44 back when free. On the owner's saved kit this gives closed 42, open 46, pedal 44, half-open 23 and no splash. Still to confirm on the kit (open-tests).
- **Checks:** tests 615 -> 643. check:ui strict: 48 unique findings, 0 new (the new routes `start`, `start?step=1`, `start?step=4` and `dev/results?v=nohits` have none); frames p50 16.7 / p95 16.8 ms at 4x CPU throttle. Classic and preview builds pass.
- **Reviewer (fresh agent) before push:** one must-fix: closing the journey while the Learn step was still saving let the late save reopen it (done flag undone). Fixed with a "left" guard, which also covers a Close while the demo song loads. Also fixed: Learn step stays put on Cancel or a failed save (it used to move on); the Learn step plays keyboard keys as pads; the wizard's Cancel also puts manual defaults back on required zones left without a note; the one-time repair is best effort (a storage error no longer blocks loading the kit; tested). Left as nits: a few literal sizes in the new CSS that match older files (960px page width, 2px borders, ch text widths); Home reads the journey state on each render.
- **Phone run (Note20 Ultra, Chrome 158, live deploy `index-CshNCoUu.js` = local build, Chrome tab 808x331, dpr 2.625, demo song, no input):** kit view p50 16.6 / p95 16.7 ms, 10 of 1191 frames over 20 ms (59.5 fps); Highway p50 16.6 / p95 16.7 ms, 0 of 1199 over 20 ms. Results at the song end: "No hits detected" with Kit, Monitor, Try again and Back, no chart. Journey steps 1, 2 (tap Snare: "Heard: snare") and 5 render at 808x331; the visit's resume step was removed again, Close and the groove were not pressed (the owner's own journey state and demo practice settings stay untouched). Hi-hat repair read back from IndexedDB: "Alesis Nitro Max (real kit)" now has half-open 23, open 46, pedal 44, closed 42; the other preset "Alesis Nitro Max" has closed 42 and pedal 42 (an older conflict, not created by the repair, which never takes a used note; it shows as a conflict in Kit). Screens: `docs/img/redesign/blocke-phone-*.png`; numbers: `docs/reviews/phone-blocke.json`. Auto-rotate was switched to landscape for the run and restored.

### Block C notes (Phase 6: kit view and Results, Block B review fixes)

- **MISS words (review item 1):** both renderers draw judgement words as sprites, one per lane or piece, fitted to the lane or piece width with `fitJudgement` (if the word would be under 16 px, only its shape is drawn, so a word never spills into a neighbour). Lanes: the word sits in the label band under the hit line, and notes are clipped above the band (a note on the hit line can no longer cover a word). Kit view: the word sits on its piece on a dark rounded plate. In both, the lane or piece label is covered with an exact copy of the static layer without labels while the word shows, and comes back 150 ms after the word has gone (`labelCover`, token `PLAYFIELD.labelBack`), so a label and a word never show together.
- **Light block behind MISS (item 2):** that was the per-lane hit flash, a hard-edged quad filled in the judgement colour (grey for a miss). A miss now gets no flash at all; hits get a lane-shaped fade in the lane's own colour that rises from 90 px above the hit line to the line (`rampSprite`, built once per layout, no gradient object). Same in kit view: no flash on a miss.
- **HUD (item 3):** the score block is now SCORE label, number, then a GRADE row, right-aligned, with 12 px from the top edge. The grade row keeps its space while hidden (first 8 notes), so the score never jumps.
- **Sprites only (item 4):** `kitView.ts` and `ui/kit/draw.ts` have no blurred shadows and no gradient objects. Piece bodies are a flat fill plus a highlight of stacked translucent ellipses; the floor light is stacked ellipses; the next-ring glow is a halo sprite (the piece shape stroked many times, wide and faint to narrow) built once per layout and scaled with the ring. The kit editor caches its hit-glow halos per piece shape, size and colour. `renderRules.test.ts` and check:ui's banned-API scan now include both files; the two kitView banned-API findings are resolved.
- **Results (Phase 6):** 1 to 3 stars (8+ resolved notes: 1 star, 70%: 2, 90%: 3) over a static burst; a 600 ms reveal (opacity and transform only, once; none with reduced motion). Headline "Keep going!" / "Nice playing!" / "Great run!" ("Short run" under 8 notes). The grade letter shows only for a normal run of 8+ notes; practice runs show the neutral chip "Practice run: not saved as best" and no letter. One tip from the run (weakest piece, early or late, wait mode, or next step). Buttons: Try again (cyan, 56 px) and Back. Details card: counts, timing histogram, per-piece bars. `#/dev/results` (and `?v=practice|short|low`) previews it with sample data and never saves a best. No "Next up" yet (needs the curriculum).
- **PrePlay, Monitor, pad row (item 5):** PrePlay uses Card, Segmented, Slider, Switch, Chip and Button; no rivets, no classic panels, the title is no longer orange; Start stays the one primary (orange) button, as the bible allows for Start. Monitor: ds- buttons and cards, Connect MIDI is cyan, live data in --alive, controllers in --ok. Pad row: dark pads with a drum-colour top edge, the note shape (diamond, circle, bar) and the lane word (HAT, SNARE, T1, KICK), so colour is never the only cue. The Library still uses the classic `.btn` (Phase 8).
- **Phone run (item 6), over adb + Chrome remote debugging** (Note20 Ultra, Chrome 158, the live deploy; same bundle hash as the local build). Run in a Chrome tab, not the installed app: the viewport was 808x331 because of the URL bar. Demo song, no input (every note a miss). Frame times from requestAnimationFrame over 20 s: Highway p50 16.6 / p95 16.7 ms, 2 of 1195 frames over 20 ms; Flat 16.6 / 16.7 ms, 0 over 20 ms; kit view 16.6 / 16.7 ms, 4 of 1202 over 20 ms. Chrome ran at 60 fps on this phone. Screens: `docs/img/redesign/blockc-phone-{song,highway,flat,kitview,results}.png`; numbers: `docs/reviews/phone-blockc.json`. The phone's auto-rotate setting was switched to landscape for the run and restored afterwards.
- **Reviewer (fresh agent) before push:** no must-fix. Fixed: kit-view words get a non-overlapping slot per piece (`wordRooms`, tested); `fitJudgement` reuses one result object (no allocation per frame); the lane label band snaps to device pixels; the flash clip is wrapped in save/restore; halo sizes in the kit editor are quantised to 4 px so the cache stays small; Slider has aria-label and aria-valuetext with readable values (signed ms, seconds, speed); the Results secondary button is "Back"; the last-pass line shows counts per judgement; the Monitor chip reads "Pause log".
- **Checks:** tests 589 -> 615. check:ui strict: 48 unique findings (was 89 in Block D), 0 new, 41 resolved (PrePlay: 21 text sizes and 3 touch targets; Monitor: 12 text sizes; Play pad row: 3 text sizes; the two kitView banned APIs). The new Results preview routes have no findings; playfield share 86.7%; frames p50 16.7 / p95 16.8 ms at 4x CPU throttle (desktop, vsync-capped). Classic and preview builds pass.

### Block D notes (art)

- **Sources:** the owner's three generated images (hero, metal texture, sticks badge) sit in `docs/art-incoming/`, now in `.gitignore`; only derived files are committed. Provenance and the asset list: `public/art/README.md`.
- **Tool:** `scripts/build-art.mjs` does all image work in headless Chrome's canvas (no image library on this machine): WebP encoding with size budgets, the texture filter, icon rendering. Rerun it after replacing a source image.
- **Hero:** `home-hero.webp` (1536x688, 44 KB) and `home-hero-800.webp` (15 KB) in a srcset. In landscape the image fills the hero height with its centre at 73% (the kit sits right of the text); the text column is capped at 48% and a dark scrim (tokens `--scrim-strong` 90%, `--scrim-soft` 72%) covers it. Below 600 px wide the art is a full-width band above the text. No animation.
- **Hero contrast, measured on the rendered pixels** (text hidden, screenshot, every pixel behind each text box): worst case 6.49:1 (subtitle at 740x360), titles 6.9 or more, eyebrow 12.4; empty and song states at 800x360, 740x360, 915x412 and 412x915. The check:ui contrast audit skips text on images, so this was done with a one-off script.
- **Texture:** vignette removed (centre and corner brightness now equal), seamless (wrap-seam difference equals the inside difference), 512x512, 7 KB. Shown only in the Stage theme on the Home tiles and Settings panels, under an 82% panel-colour veil (`--metal-veil`); the classic rivets on Settings panels are hidden in Stage. A 3x3 tiling at 4x contrast showed no visible repeat.
- **Icon:** `icon-sticks.svg` redrawn by hand (two sticks with tapered shaft, round butt and oval tip; the bottom-left to top-right stick on top with a gap; outline 11 units of 512, about 1 px at 48 px). PWA icons, maskable (sticks within 194 px of the centre, safe zone 205 px), apple-touch and favicon are rendered from it. The Logo component uses the same badge.
- **Also:** `logo-drumbass.svg` (sticks + Bebas Neue text), `empty-songs.svg` (outline kit, used in "No songs yet"). WebP added to the service-worker precache (53 entries).
- **Preview build icons:** the `/redesign/` preview gets the same sticks icon on a blue badge (`#0b2a4d`) instead of the old drum head, also from `build-art.mjs`; `generate-icons.mjs` is retired.
- **Reviewer (fresh agent) before push:** no must-fix. Fixed: preview icons (above); the hero image has an intrinsic size (no text jump while it loads); `--preview-dir` needs a value, may not point into `public/` and resolves against the repo root; the new layout numbers (hero position, text cap, scrim stops, logo and empty-art sizes) are tokens (`HERO`). Left: the WebP size fallback can exceed the budget, but the art test then fails.
- **Checks:** tests 581 -> 589 (`src/art.test.ts`: files exist, size budgets, no originals or jpeg in public, SVGs have no scripts or stray text, icons and the preview set derive from the SVG). Classic and preview builds pass. check:ui strict: 89 unique findings, 0 new; frames p95 16.8 ms.
- **Not checked:** no phone attached: the installed PWA icon on the home screen, the maskable crop on the launcher, and the hero on the real screen.
