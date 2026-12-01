# drum-bass master plan v2

Combines the best of: the existing drum-bass repo (SPEC.md, M0-M5), the ChatGPT "DRUMVERSE" plan, and the z.AI "DrumBeat" proposal. Written 2026-12-01.

Scope: a **private** drum trainer for one learner (the nephew) and the owner, on an Android phone, with an Alesis Nitro Max. No sale, no subscription, no accounts, no sharing, no leaderboards, no backend, no telemetry. Function first, then a look that is cool and catchy for a teenager.

This file replaces nothing in `SPEC.md` yet. It adds and reorders milestones from **M6 onward**. When agreed, SPEC section 13 should point here.

---

## 0. TL;DR

1. **Keep the engine** (PWA, Web MIDI/Audio, judge, wait mode, loop, tempo, kit view). It is built and tested. The two outside plans mostly describe things already done.
2. **Biggest wins to add**, in order of value to a beginner:
   1. A **phone-fit Play screen** (right now dock + pad row eat about 1/3 of an 800x360 landscape screen).
   2. A **first-run journey** (connect, check signal, learn pads, calibrate, first groove).
   3. A **bundled beginner curriculum** of original lessons, plus a small **chart/lesson generator**.
   4. A **private progress layer** (stars, skill map, forgiving streak, one tip per session).
   5. **Hardware hardening** (disconnect recovery, crosstalk filter, hi-hat handling, troubleshooting).
   6. **Theme and game feel** (light neon-on-dark tokens, hit juice, optional perspective highway).
3. **Big screen:** phone first. Same PWA already scales; a tablet or a laptop browser is the realistic upgrade. A TV via casting is a last resort because of added display lag.
4. **Real-kit test comes first and gates the audio/latency decisions.** Design work (item 1 and 6) does not need the kit and can run in parallel.
5. **Dropped on purpose:** subscriptions, season pass, leaderboards, friends, TikTok export, cloud/AWS/ML, label licensing, Kotlin rewrite, silent difficulty changes.

---

## 1. What we take from each source

| Idea | Source | Verdict | Where in this plan |
|---|---|---|---|
| Kit view, wait mode, A-B loop, tempo with pitch kept, hide pieces | drum-bass | Keep, it is the core | Already built |
| Clone Hero import (Metallica etc.) for personal use | drum-bass | Keep, separate from bundled lessons | 8.4 |
| Honest "verify on hardware first" with a 7-point test list | ChatGPT | Adopt as the M6 test | 2 |
| First-session journey (connect, signal, pads, calibrate, first groove) | ChatGPT (+ z.AI "CONNECTED" moment) | Adopt | 4 |
| One concept per session, skill map, "introduced / practicing / comfortable" | ChatGPT | Adopt | 6 |
| Rules-based coach, one observation at a time, no technique claims | ChatGPT | Adopt | 7 |
| Forgiving private streak, personal bests, no shame | ChatGPT | Adopt | 7 |
| Separate input offset, output latency, player tendency | ChatGPT | Already in repo, keep separate | 2 |
| Original / clearly licensed bundled content with license metadata | ChatGPT | Adopt | 8 |
| Fixed colour per drum, never colour-only (shape + label) | z.AI + ChatGPT | Adopt, repo palette already close | 9 |
| Difficulty tiers by number of lanes (Easy: kick, snare, hat, crash) | z.AI | Adopt as "Simple lanes" mode | 3.4 |
| "Learn the groove" pre-mode | z.AI | Adopt, built from wait mode + loop | 6.3 |
| Adaptive difficulty | z.AI | Adopt **visibly** ("Ready for 80%?"), not silently | 7.3 |
| XP, levels, daily quest, streak freeze, badges | z.AI | Adopt a light, private version | 7 |
| Hit feedback burst under about 60 ms, soft miss (no scolding sound) | z.AI | Adopt | 9.3 |
| Grade S/A/B/C/D, results screen | z.AI | Partly there; extend | 7.4 |
| Disconnect mid-song overlay + auto-resume, unknown-note prompt, latency warning banner, crosstalk window, velocity floor, double kick | z.AI | Adopt as checklist | 5 |
| Skill/curriculum order (hat, kick, backbeat, rests, 2-bar, fill, open hat, toms, cymbals) | ChatGPT | Adopt | 6.2 |
| Local export/delete of data | ChatGPT | Already built (backup) | n/a |
| Neon look, perspective highway, combo/judgement text | your images | Adopt as an optional skin, light touch | 9 |
| Stats dashboard layout | your images | Use as inspiration for the Progress screen only | 7.5 |
| Subscriptions, season pass, leaderboards, K-factors, B2B | z.AI | Dropped | n/a |
| Native Kotlin rewrite | ChatGPT + z.AI | Dropped unless the M6 test proves PWA unusable | 2 |
| Cloud AI coach, churn model, AWS stack | z.AI | Dropped | n/a |
| Invented numbers (retention targets, "40% to 75% in user tests") | z.AI | Ignored | n/a |
| Hardware facts "USB-A to USB-C in the box" | both | Wrong for this kit; trust `docs/hardware-and-cables.md` (USB-B on the module) | 2 |

---

## 2. M6: real-kit field test (gates the rest)

Status: cable arrived 2026-12-01, kit belongs to the nephew, nothing verified on hardware yet.

**Cable first.** The module has a USB-B port. Needs USB-C to USB-B, or USB-A to USB-B plus an OTG adapter. Power the module first, plug in second. Test on the spare Android in Chrome (iPhone Safari has no Web MIDI).

**Test list** (ChatGPT's 7 points, mapped to our tools; log in `docs/m3-kit-verification.md`):
1. Does Chrome list the module as a MIDI input? Permission prompt, hot-plug, replug recovery without restarting the app. Tool: M0 MIDI monitor.
2. Note number and channel per pad: kick, snare head/rim, tom 1-3, crash, ride (bow/bell), hi-hat closed/open/pedal chick. Tool: "Learn all pads" wizard.
3. How hi-hat pedal position arrives (CC4 or separate notes) and whether open/closed are distinct. Tool: MIDI monitor.
4. Crosstalk between neighbouring pads and very soft ghost taps. Tool: MIDI monitor while hitting snare then tom 1.
5. Perceived latency on each audio route: phone speaker, wired headphones, kit headphone out, Bluetooth (expect worst). Tool: Settings latency calibration.
6. Stretched audio at 70% on that phone: quality, memory, no gaps.
7. A one-line test log per setup: phone model, Android version, cable/adapter, audio route, observations, perceived feel.

**Decision rule.** If Web MIDI is stable and calibrated latency feels fair, stay on the PWA. Only if not, scope a native Android spike. Do not decide this from opinion.

**Power note.** Phones on OTG drain faster and cannot charge through the same port. If sessions get long, a powered USB-C hub with charge pass-through is the fix; test before buying anything.

Exit: verified mapping saved as the Nitro Max starter profile; latency numbers written down; go/no-go for PWA recorded.

---

## 3. Phone-fit Play screen (M7, no kit needed)

### 3.1 What the current screen costs
From `docs/img/m5-play-ready.png` and `m3-play-kit-rings.png` (800x360, landscape): the speed dock, progress bar and the on-screen pad row take about 110-120 px, leaving roughly 240 px for the playfield. On a small phone that is too little for lanes and rings, and the pads are redundant when the real kit is connected.

### 3.2 Layout budget (landscape, about 800x360 CSS px worst case, primary)
The planned phone (Galaxy Note20 Ultra or newer) has a roughly 6.9" screen that reports a viewport near 915x412 CSS px in landscape (my estimate, confirm on the device). That is more room than the 800x360 test size, so the 800x360 budget below is the safe minimum and the real phone should feel roomier. Samsung phones also tend to have a high refresh rate screen, which suits the hit effects, but verify frame rate on the real phone.
- **Top strip, 20-24 px:** thin progress bar with loop region; left: combo; right: accuracy %; far right: pause. Nothing else.
- **Playfield: everything else.** Hit line about 85-88% down. No bottom bars during play.
- **On-screen pad row:** hidden automatically when a real MIDI kit is connected. Shown only in "no kit" mode. In no-kit mode the bottom lane zone is tappable instead of a separate row where possible.
- **Practice dock (speed, loop, wait, hide pieces):** moves into a slide-in drawer opened from the pause button or a small "tune" chip. While playing, only a small speed chip (for example "75%") stays visible. The drawer content already exists (`PracticeDock.tsx`); this is a relocation, not a rewrite.
- **Safe areas** (notches, rounded corners) already tokenised in `theme.css`; keep respecting them.

### 3.3 Readability from the drum stool
The phone sits on a stand about an arm's length or more away and the player is moving. Targets:
- Judgement text (PERFECT / GOOD / MISS): at least 24 px, fades within about 400 ms, never covers the next notes.
- Notes at the hit line: at least 28-32 px wide on a 6" phone; lane labels/icons at least 14 px but they are secondary.
- Combo counter large but outside the lane area.
- No decorative motion behind notes. Reduced-motion option stays.
- Text scale respects Android font size.

### 3.3b Where the phone actually sits (from the owner's photo, 2026-12-01)
The phone rests landscape on the ledge above the drum module's display, on the hi-hat/left side of the kit, roughly chest height and about 60-80 cm from the player. Consequences:
- **Off-axis, low viewing angle.** The player looks left and slightly down while hitting pads in front. Use thick, high-contrast notes and large text; avoid thin lines and subtle gradients. Test legibility while seated, not at arm's length on a desk.
- **Close enough for a big screen to feel large, but vibration and stick swings are real.** Check that the ledge actually holds a 6.9" phone in landscape (a Note20 Ultra is about 16.5 cm long). If it does not sit safely, use a cheap clamp/arm mount instead of the ledge. Do not plan the layout around a phone that might fall off.
- **No touching while playing.** Both hands are busy. Play-time controls (pause, restart) should be big and few; see 3.6 for controlling the app with the kit itself.
- **USB cable position.** The USB-B port is on the module; keep the cable strain-relieved so the phone is not tugged.

### 3.4 Lane density on a small screen
A Nitro Max can produce up to about 9 lanes (kick, snare, hi-hat, tom 1-3, crash, ride, hat pedal). At 800 px that is about 85 px per lane: fine in landscape. In portrait (360-390 px) it is about 40 px: too tight.
- **Landscape:** per-piece lanes, kit order (as today).
- **Simple lanes mode** (z.AI's 5-lane idea): groups kick / snare / hi-hat / toms / cymbals. Useful in portrait and for early lessons. The chart is unchanged; grouping is a display mapping, and hits must still match the real piece or the group (setting: "any tom counts").
- **Kit view** stays the best "where do my hands go" tool for learning; **lanes** are better for dense, fast parts. Keep the switch, remember the choice per song.

### 3.6 Kit as controller (optional, low priority)
Normal flow stays as the owner described: pick the song on the phone, place the phone on the ledge, sit down, play. Only two small things are worth building, both opt-in via a setting:
- **"Hit a pad to start":** on the Ready screen, a hit on the snare or kick starts the count-in, so he does not need to stand up or reach for the phone after sitting down. Default on only if it tests well (a stray hit while adjusting the stool must not start the song; require a hit then a short delay, or two hits).
- **Pause by holding a pad** (for example crash for 1 second): off by default, only during Pause/Ready menus never during a song.
Full pad-driven menu navigation (snare = select, toms = move) is a later nice-to-have and is skipped unless he asks for it. Needs the M6 mapping data first.

### 3.5 Optional perspective highway
Your images show perspective tracks (Guitar-Hero style). A canvas-2D trapezoid highway is cheap: lanes narrow toward the top, notes scale with distance. Make it a **skin option** ("Flat" or "Highway"), default decided after trying both with the nephew. Keep timing mapping linear in time, only the drawing is perspective, so judgement does not change.

---

## 4. First-run journey (M8)

Replace the current "empty library" start with a guided first session (ChatGPT's journey, z.AI's celebratory moment):

1. **Welcome:** one sentence, "no notation needed".
2. **Connect:** cable diagram (USB-B end into the module, other end to phone; power the module first). Text fits phone height.
3. **Signal check:** big pulse indicator + last note/velocity. On failure, actionable steps: module powered, cable/OTG, Android USB permission, try replug. Link to troubleshooting.
4. **CONNECTED moment:** short, loud, satisfying animation on first note.
5. **Learn pads:** reuse the existing "Learn all pads" wizard, one prompt at a time with a mini kit map; allow skip/override.
6. **Calibrate:** reuse latency calibration, with a clear "good enough" outcome and manual slider.
7. **First groove:** lesson 1 (steady hi-hat) in wait mode at a comfortable tempo.
8. **Done:** what worked, one next step. Lands on Home.

Also: **Home hub** with (a) big "Continue" card, (b) today's suggested 5-minute practice, (c) kit connection status chip, (d) library and progress entries. Settings stay two taps deep.

Troubleshooting page (English) covering the exact failure cases from the M6 test, not generic text.

---

## 5. Hardware hardening (M6 findings, then M7/M8)

Checklist drawn from z.AI and ChatGPT; each item is verified against the real kit before being built:
- **Disconnect mid-song:** auto-pause with a "Kit disconnected" overlay; auto-resume (or restart section) on reconnect. No score penalty.
- **Crosstalk filter:** per-kit window (start about 10-30 ms) that ignores a second, weaker note from a different pad right after a strong hit; configurable; off by default if the kit does not need it. Not present in the code today (no match for "crosstalk").
- **Velocity floor:** ignore velocities below a threshold (ghost taps), per-kit setting.
- **Hi-hat state:** use whatever the M6 test shows (separate notes or CC4); keep pedal chick as its own piece only when the chart uses it.
- **Dual zone:** snare head/rim, ride bow/bell; default both count as the main piece; "rim counts separately" only as an advanced option.
- **Unknown note:** if a note outside the profile arrives repeatedly, offer "re-learn pads" after the song.
- **Latency banner:** if measured round trip is high (z.AI used above 80 ms as a warning), show a short, kind hint (try wired headphones, close apps).
- **Per-kit profile** already exists; keep input offset, output offset, and the player's own early/late tendency as separate numbers.

---

## 6. Beginner curriculum (M9)

### 6.1 Principles
One new idea per lesson, shown then played, short (3-10 minutes), no notation, teach through wait mode first, then tempo, then a song that uses it.

### 6.2 Lesson ladder (first 12; adjust after testing with the nephew)
1. Steady pulse: click + hi-hat on every beat.
2. Hi-hat 8ths.
3. Kick on 1 and 3.
4. Snare on 2 and 4 (backbeat).
5. Kick + snare + hi-hat: first full groove.
6. Rests and counting (a bar with a gap).
7. Kick variations.
8. Two-bar pattern.
9. Simple fill (snare/tom run).
10. Open hi-hat accent.
11. Tom movement.
12. Crash on the 1, ride pattern.

Each lesson has: a name, goal sentence, 1-3 exercises, a pass rule (for example 90% twice, or one clean loop in wait mode), and "introduced / practicing / comfortable" state.

### 6.3 "Learn the groove" mode
For any song (bundled or imported): find the most repeated 2-4 bar pattern, offer it as an auto-loop, play it slow in wait mode, then at the song's tempo, then in the song. This is z.AI's pre-mode built from features we already have (loop, wait, hide pieces, tempo). Needs a small "most repeated bar" detector over the chart.

---

## 7. Private progress and coach (M10)

All stored on the device, optional, no sharing.

### 7.1 What is tracked
Per exercise/song: best accuracy, best at each speed band, plays, last played, stars (1-3). Per skill: state (introduced / practicing / comfortable). Per day: minutes practiced. Practice-aid runs (slow, wait, loop, hidden) keep their own bests (this needs the storage change noted in `docs/m5-ui-report.md`: `bestPractice`).

### 7.2 Motivation (kid-friendly, not manipulative)
- **Stars per song** (1-3) and a **skill map** with the three states.
- **Level from practice minutes** (z.AI's XP, simplified). Fast early levels.
- **Daily goal:** one short session. **Streak** that is forgiving (a free pass every week, easy to turn off, never shames).
- **Badges** for real milestones (first steady groove, first full song, 7 days, back after a break, first clean fill). No time pressure, no spending.
- Comparison only against your own past.

### 7.3 Suggested next step (visible adaptivity)
Replace z.AI's silent difficulty changes with a visible prompt after a run: "Two clean runs at 70%. Try 80%?" and "That was tough. Try the loop at 60%." The learner decides.

### 7.4 Results screen
Grade, accuracy, combo, early/late histogram (already there), per-piece accuracy, stars, one tip, and big buttons: Retry, Loop the worst section, Next.

### 7.5 One tip per session (rules-based)
Computed from data we already record (per-piece delta, consistency, misses by piece and section). Examples:
- Mean delta on one piece beyond about 20 ms late: "Your hi-hat tends to be a little late."
- Large spread on repeated hits: "Timing is uneven on the kick; try 70% speed."
- Many misses in one 2-bar section: offer to loop exactly that section.
- Misses clustered on one piece: check mapping before blaming the player ("Is this pad mapped right?").
Rules: never claim anything about technique, posture, or tone (MIDI cannot tell); one tip at a time; say when unsure. Optional later: a simple weekly summary card. No cloud AI.

### 7.6 Progress screen
Inspired by the dashboard images: streak, level bar, last sessions, skill map, personal bests, a small timing-trend chart. Fits one phone screen with vertical scroll.

---

## 8. Content (M9, in parallel)

### 8.1 Bundled original lessons
Original, license-clean material stored with metadata (title, creator, license, source). Used in the lessons above.

### 8.2 Lesson/chart generator (build once, use forever)
A small script (Claude Code writes it) that takes a text description of a pattern and produces:
- a chart (our internal format or `.mid` / Clone Hero-compatible so the existing import path is reused),
- a backing track: click plus simple synthesized bass/chords, so it sounds like a tiny band, not only a metronome,
- an `expected.json` like `fixtures/synthetic/*` so tests can check timing.
Example input idea: `tempo 80; hat 8ths; kick 1,3; snare 2,4; bars 8; fill at bar 8`.
Quality target is "clear and pleasant", not "radio".

### 8.3 Optional CC0 / clearly licensed loops
Only if the license is explicit and recorded per file. Never scraped.

### 8.4 Real songs (Metallica, Iron Man, Seven Nation Army, Believer...)
Through the existing Clone Hero import on the user's own device, for personal use only. Nothing bundled, nothing in the repo (already enforced in `CLAUDE.md`). Library should sort/filter by the chart's own drum difficulty (`diff_drums` in `song.ini` if present) and show an "Easy first" default so a beginner is not dropped into an Expert chart.

### 8.5 Rock Camp: the song path for the nephew
The owner's list is a good, honest difficulty ladder. It becomes a "Rock Camp" path in the Library (plain list of three tiers; optional unlock by lesson progress, never a hard lock, he can open anything):

| Tier | Songs | Lessons that should come first |
|---|---|---|
| Beginner | Seven Nation Army, Smoke on the Water, Highway To Hell | Lessons 1-5 (pulse, hi-hat 8ths, kick on 1 and 3, backbeat, first groove) |
| Intermediate | Enter Sandman, Back In Black | Lessons 6-10 (rests, kick variations, 2-bar pattern, simple fill, open hi-hat) |
| Hard | Master of Puppets | Lessons 11-12 plus speed work (tom movement, cymbals) and heavy kick practice |

Notes:
- **Source:** these come only through the Clone Hero import on the user's own device. I cannot check here whether good drum charts exist for each; first import will tell. Prefer a chart that has Easy and Medium drum difficulties; the importer already supports choosing difficulty.
- **Master of Puppets** is very fast and kick-heavy (the original is played with a double pedal and the Nitro Max has one kick pedal). Plan for it: start at 50-60% speed with wait mode and loop, hide cymbals and toms first, use Easy/Medium chart difficulty, and treat it as a long-term goal. Optional later feature: a **chart simplifier** that thins out the fastest kick notes (for example drop notes closer than a spacing threshold) so a single pedal can play it at speed.
- **Enter Sandman** is a good second step: slower-feeling groove but with tom work and dynamics, so it pairs with the tom and fill lessons.
- **Seven Nation Army** is the best first real song: sparse, steady, easy to hear the beat.
- Each song card shows: tier, drum difficulty from `song.ini`, which lessons prepare you, best stars.
- The generator in 8.2 also produces a few **original "practice-alike" tracks** in the same groove styles (a steady rock beat, a half-time groove, a driving 8ths metal-style beat), so he can practice the *skill* before the imported chart is available.

### 8.6 Getting songs into the app (owner task, with what I will and will not do)
**What I will not do:** download the Clone Hero song folders or send direct download links. A typical Clone Hero folder bundles the full copyrighted recording (often ripped from games or other sources) and I cannot verify the rights, so I will not fetch or link those files. The app stays a personal tool where **you** supply the files.

**What you do (on a computer, then move to the phone):**
1. Search **Chorus Encore** for the song; filter for drums. Or use **Bridge**, its desktop downloader.
2. Download the song folder or zip to your computer. Prefer charts that list Easy/Medium drums.
3. Move the file to the phone: put it in Google Drive/Downloads and open it on the phone, or use USB or Nearby Share.
4. Import in the app with the file/zip picker.

**Improvements to build so this is easy (added to M8):**
- **Share target / "open with":** make the PWA a share target so you can tap a downloaded `.zip`, `.mid` or audio file on the phone and choose "Drum Bass" to import it directly (Android Chrome supports file share targets for installed PWAs; verify on his phone).
- **Own audio mode:** import just a chart (`notes.mid`/`.chart`) and **audio you legitimately own** (for example an MP3 you bought), then align with the offset slider and a "tap to sync" helper. This avoids needing the bundled recording at all.
- **Chart-only practice mode:** run the chart against a click and silent track, so he can learn the pattern without the song; the generator's original practice-alike tracks (8.5) fill the same role.

**Expectations:** several of these songs exist as Guitar Hero / Rock Band exports (for example Enter Sandman and Master of Puppets appear in Guitar Hero: Metallica, and Smoke on the Water in other Guitar Hero games), so charts are likely to exist. I could not confirm a usable Easy/Medium drum chart for all six. Clone Hero's wiki also notes that e-kits can double-trigger ("overhitting"), which supports the crosstalk and velocity-floor settings in section 5.

---

## 9. Look and feel (M11)

### 9.1 Direction
Function first. Replace the heavy grunge (scratched metal, rivets) with a lighter token set: dark base, a few controlled neon accents, fixed drum colours, bold readable type. Keep it as a skin in `theme.css` so it can be changed in one place and judged by the nephew.

### 9.2 Colour and shape
Keep the existing palette (kick orange, snare red, hat yellow, toms blue/teal/purple, cymbals cyan/white) and the colour-blind mode. Never colour only: piece shape (drum circle, cymbal diamond, kick wide bar) plus a short label or icon at the hit line. If a neon look is wanted, brighten and add glow, do not change hue assignments.

### 9.3 Game feel (cheap, under the performance budget)
- Hit burst: coloured ring + lane flash under about 60 ms; PERFECT text with scale-pop.
- Miss: dim red flash + soft haptic tick, no sound (z.AI's good point).
- Combo milestones (10 / 25 / 50): brief glow around the playfield edge. Reduced-motion turns these off.
- Particles: capped and optional.
- Haptics via `navigator.vibrate` where supported.
- Hit sounds already exist (useful if the kit module is muted).

### 9.4 Typography and icons
Bebas Neue / Oswald headings already tokenised; keep. Add small drum icons per lane for the "not only colour" rule.

---

## 10. Bigger screens

The plan is still **phone first**. Options, in the order I would try them:

1. **Tablet (Android).** Same PWA, same Chrome, same Web MIDI. Existing media queries already switch layout at 640 / 700 / 900 px. Needs a quick layout pass; the Play screen gets more room, so keep an uncluttered design and larger notes rather than more widgets. Cheapest big-screen path if a tablet is available.
2. **Laptop/PC browser.** The same URL works in desktop Chrome/Edge with the kit plugged into the computer (Web MIDI). Good for a stable set-up at home and for development. Not an Android "app", but zero extra code.
3. **Phone on a stand in landscape.** Already the primary layout; confirm legibility from the stool (section 3.3).
4. **Wireless casting / screen mirroring to a TV.** Works for any app but adds display lag (often 100-300 ms) while the player hears the kit or phone audio with no such delay, so notes and sound will not line up. Only try it if wired or low-lag casting is available, and measure with the calibration tool. Treat as last resort.
5. **USB-C to HDMI from the phone.** Conflicts with the single USB-C port that the kit uses unless a hub that does both (video + data + power) is available. Do not plan around it.

If landscape on the nephew's phone ends up too cramped after section 3, the order of fallback is: Simple lanes mode, then tablet, then laptop. Still no need for a different app.

---

## 11. Settings and interface structure

Keep the three bottom/side destinations (Library, Kit, Settings) and add Home and Progress:
- **Home:** continue, suggested practice, kit status.
- **Play (Library):** lessons, imported songs, filter by difficulty/skill.
- **Kit:** kit editor, learn pads, presets, hardware tests (filters, velocity floor).
- **Progress:** stars, skill map, streak, history.
- **Settings:** grouped into **Sound and timing**, **Display**, **Practice defaults**, **Data**. Remove or hide advanced switches by default, with an "Advanced" fold for crosstalk, velocity floor, output latency, timing windows.
- Language: English only. Keep strings in one place anyway so the text is easy to edit.

---

## 12. Roadmap

| Milestone | Content | Needs kit? | Exit criterion |
|---|---|---|---|
| **M6 Field test** | Section 2 + hardening list (section 5) as findings | Yes | Verified mapping, latency noted, go/no-go PWA |
| **M7 Phone-fit Play** | Sections 3.1-3.5: HUD strip, hide pad row with real kit, dock into drawer, simple lanes, optional perspective skin | No | Playfield at least 70% of height at 800x360; readable from 1 m; nephew and owner approve on spare Android |
| **M8 First-run and Home** | Section 4 + troubleshooting | Partly | A first-timer reaches a played groove without help |
| **M9 Curriculum and generator** | Sections 6 and 8.1-8.2, Rock Camp list (8.5) | No | 12 lessons playable; generator produces a chart + audio from text |
| **M10 Progress and coach** | Section 7 + `bestPractice` storage | No | Stars, skill map, streak, one rules-based tip working |
| **M11 Theme and juice** | Section 9 | No | One token-set skin; effects within frame budget on the test phone |
| **M12 Extras** | Learn the groove auto-loop, Rock Camp path in Library, chart simplifier for single pedal, tablet pass, split mode | Partly | As needed |

M6 and M7 run in parallel (kit access vs. design work). M8 depends on M6 findings for the exact pad/cable wording. Everything stays local-first and PWA unless the M6 rule says otherwise.

---

## 13. Decisions taken (change if wrong)

- Personal tool, no sale, no sharing, no accounts: all commerce/social features from DrumBeat are out of scope.
- Stay on the PWA stack until measured otherwise.
- Adaptivity is visible and optional, never silent.
- Coach is rules-based and local; no cloud AI.
- Real songs only via user-side Clone Hero import; bundled content is original or clearly licensed.
- Phone-first design, tablet and laptop as the bigger-screen path, TV last.
- Look: lighter neon-on-dark skin, function over decoration.
- UI language: English only (nephew is comfortable with it). Norwegian drops off the roadmap.
- One profile on one device. Two-player profiles dropped.
- Lesson/chart generator: Claude Code builds it (approved).
- Learner: 16 years old, wants rock and roll; plays Metallica by ear. Target phone: Samsung Galaxy Note20 Ultra 5G or newer (to be confirmed).
- Song path: the "Rock Camp" list from the owner (section 8.5).

## 14. Open questions

Answered: language English; learner 16, wants rock, learns by ear; phone Note20 Ultra or newer (owner will confirm model); generator approved; one profile; phone sits landscape on the module ledge and does not vibrate off; kit-as-controller only as a small optional extra.

Remaining:
1. **Phone model:** owner is asking the nephew.
2. **Charts:** owner fetches them (8.6); first import shows which of the six songs work well. Nothing else blocks the plan.

## 15. Suggested Claude Code tasks (copy into Claude Code, one at a time)

1. "Read `docs/master-plan.md` and `SPEC.md`. Implement M7 sections 3.1-3.4: slim HUD strip, hide the on-screen pad row when a real MIDI input is connected, move the practice dock into a drawer (keep a speed chip visible), add Simple lanes mode. Keep all existing tests passing, update screenshots in `docs/img/`, write `docs/m7-play-layout-report.md`, short TL;DR in chat."
2. "Implement M6 hardening items from `docs/master-plan.md` section 5 that the kit test confirms: auto-pause on disconnect with auto-resume, per-kit crosstalk window, velocity floor, unknown-note prompt. Add tests with the MIDI mock."
3. "Implement the first-run journey in section 4 using the existing Learn wizard and calibration; add a troubleshooting page. Report in `docs/m8-firstrun-report.md`."
4. "Build the lesson/chart generator in section 8.2 as a Node script under `tools/`, plus the first 5 lessons from 6.2 as synthetic fixtures with `expected.json` tests."
5. "Add the progress layer in section 7: stars, skill states, forgiving streak, `bestPractice` storage and backup support, one rules-based tip."
6. "Add the theme skin and game-feel effects in section 9 behind a setting, respecting reduced motion and a frame-time budget."
