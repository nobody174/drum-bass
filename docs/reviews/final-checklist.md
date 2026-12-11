# Final checklist (freeze)

Tick each line and note anything odd next to it. Phone: landscape, on the module ledge, about 70 cm away. Detailed history of each item: `open-tests.md`.

## Phone, without the kit

Before you start: Settings > Data > Export > **Everything incl. songs and audio**, so the current state is safe.

- [x] **Install:** open <https://nobody174.github.io/drum-bass/> in Chrome, menu > Install and create shortcut > Install (older Chrome: Install app). The icon is the orange and cyan crossed sticks; the launcher does not cut them. (Done 2026-12-11, see below.)
- [x] **Open from the home screen:** the app opens full screen (no address bar) on Home, in landscape. Flight mode on, close and reopen: it still opens. (Offline cold start checked 2026-12-11, see below.)
- [ ] **Demo song with pads:** Songs > Add songs > Import demo song (skip if it is there). Open it, Start, Tap to play. The four on-screen pads play their lanes; hits show PERFECT / GOOD / OK on the highway. Switch to Kit view: the pieces fill the screen, the kick sits clear of the pads, words read at 70 cm.
- [ ] **Results:** after a run with hits: stars, headline, grade (8+ notes), timing, one tip, Try again and Back. After a run where you touched nothing: "No hits detected" with Kit and Monitor.
- [ ] **Progress:** the run with hits shows under Last runs with grade and date; days in a row is 1 with today's dot lit; a personal best for that difficulty. The no-hit run is not there.
- [ ] **Songs:** Add songs opens Song folder, Files or zip, Import demo song. Delete asks first; Keep leaves the song. The card shows its difficulties and "Best grade".
- [ ] **Kit:** the saved kit shows; drag a piece and lock; Tools > On-screen pads and MIDI monitor open.
- [ ] **Settings:** theme, latency, sound settings open and save after a reload.
- [x] **Backup/restore:** export a backup (Everything incl. songs and audio); clear the data; import the backup (Add on an empty app, or Replace > **Yes, replace my data**; tick the settings and latency boxes): kits, songs, settings and Progress come back. (Done 2026-12-11 with a full site-data clear, see below.)

## Kit, tomorrow (Nitro Max over USB-OTG)

- [x] **Connect (2026-12-11):** module on, USB-OTG cable into the phone. Kit > Run first-time setup again. Step 1 shows "Kit connected: Alesis Nitro Max".
- [ ] **Check signal:** hit each pad; the right piece name lights up. Next unlocks.
- [x] **Learn pads (2026-12-11, all notes match the manual):** walk all steps. Hi-hat: closed with the pedal pressed down = 42, open = 46, pedal alone = 44. If the splash step hears 44, choose Keep, then Skip. The summary shows closed 42 and pedal 44. Write the notes in `docs/m3-kit-verification.md`.
- [~] **Calibrate (2026-12-11):** nine runs gave no stable result (-15 to +277 ms); latency kept at 73 ms. The wizard has no countdown (backlog). Repeat with the owner.
- [x] **First groove (2026-12-11):** played through with the kit: 100%, 3 stars, 184 of 184 PERFECT, practice run so no grade and no best (wait mode, timing not measured). Stray hits from closed hi-hat or pedal chicks not confirmed.
- [x] (2026-12-11) normal run at full speed: B, 77.4%, 2 stars, new best, timing on time (kick 12 ms early, snare 9 ms late). Progress shows the run, the best with grade and stars. Still to try: a real Clone Hero song for audio sync. Afterwards: Progress shows the run (done, as a practice run); a second song at full speed feels in sync with the audio.
- [x] Kit > Presets: the older "Alesis Nitro Max" preset (closed and pedal both on 42) was deleted on 2026-12-11; only the real-kit preset remains.

## Final phone pass (Block H, 2026-12-11): what looks wrong, not fixed yet

Claude over adb, Note20 Ultra, Chrome tab 808x331 (dpr 2.625), live deploy `index-PiYn5XBD.js`, no kit, demo song, no hits. Owner data saved before and restored after (`phone-blockh.json`: restored, 0 page errors). Screens: `docs/img/redesign/blockh-phone-*.png`. The phone appears to use the Classic theme, which explains most of the orange below.
1. **Kit view (Play):** the KICK label is wider than the pedal box and is cut to "KICI"; the miss mark on Tom 1 is a large cross without the word (the word is dropped below 16 px, by design, but it reads as a big X).
2. **Kit editor:** the KICK label also touches the box edges. "Learn all pads" has an orange outline (orange is meant for the main action only).
3. **Practice drawer in kit view:** it covers the left third of the kit (hi-hat hidden), shows the speed twice (value 100% and the selected 100% chip), and its lower part is cut by the pad row (scroll needed).
4. **MIDI monitor:** the status says "Connected." in green while the device list says "No MIDI inputs found" (MIDI access granted, no device). Misleading without the kit.
5. **Progress:** with a stored song best but no recorded runs (bests from before Progress existed), it shows the full layout with zeros and "No runs recorded yet." instead of the friendly empty state with "Play the demo song". The personal-best row has a score but empty stars and no grade.
6. **Song start:** the Audio choices wrap ("Click Only" on a second row, cut at the fold); the screen needs a scroll to reach the lower settings at 331 px height.
7. **Results preview (`#/dev/results`, dev only):** the rail highlights Settings, and Try again / Back fall below the fold at 331 px. The real Results inside Play (no-hit run) fits.
8. **Orange outside Start/CTA:** selected segments (Song start difficulty and audio, Pads velocity), Settings tab, switch, slider and Test sound buttons. Check in the Stage theme before treating it as a bug.
9. **First-run Check step:** the disabled Next is a dark teal block with dark text; it reads as enabled-but-dim. Fine functionally.
10. **Grade F at score 0** shows in the HUD after 8 missed notes during a no-hit run (by design: grade after 8 notes), next to the "No hits detected" Results that hides the grade.
Not checked on the phone: a run with real hits (stars and grade on Progress), Home in portrait, the installed app full screen, offline.

### Block I result (2026-12-11)

Fixed and re-shot on the phone (Chrome tab 808x331, live deploy `index-DdMzYWh0.js`, `docs/img/redesign/blocki-phone-*.png`, `docs/reviews/phone-blocki.json`):
- 1 and 2 (labels): fixed. KICK fits in kit view; with the drawer open (smaller kit) and in the kit editor the kick shows "K". Labels never clip; at the smallest sizes a piece may show its first letter or no label.
- 3 (Practice drawer): fixed. The kit or lanes re-fit beside the drawer; speed shows once ("Normal" preset); the drawer ends at the pad row and fades where it scrolls.
- 4 (MIDI monitor): fixed. Without a kit: grey "No kit connected yet. Plug the kit in by USB-OTG, then tap Rescan MIDI." With a kit: green "Kit connected: <name>" (not seen on the phone: no kit attached).
- 5 (Progress): fixed. The phone (a song best from before Progress, no runs) now shows "No runs yet" with Play the demo song.
- 6 (Song start): fixed. Audio choices two by two; Start at the top right without scrolling. The lower settings still need a scroll at 331 px height.
- 8 (orange): **the phone uses the Stage theme** (stored "stage"), so the orange was Stage itself, against the bible. Fixed for Stage only: cyan selected choices, magenta tab marker, cyan switches and sliders, neutral Test sound buttons, cyan Learn all pads. Classic is unchanged. Stage was already the default for a fresh install and for a phone with no stored choice.
- Still open: 7 (dev Results preview rail and fold, developer page only), 9 (disabled Next look), 10 (HUD grade F after 8 misses). Kit editor section "+" and "-" markers and a few Kit/Data headings still use orange (`--accent-2`) in Stage.

## Reinstall with the new icon (2026-12-11)

Claude over adb on the Note20 Ultra, live build `index-DdMzYWh0.js`, after the freeze tag. No repo change.
- Backup: `drum-bass-everything-2026-12-11.zip` (1.9 MB: 2 kits, 1 song with audio, settings, progress), checked as a valid zip and copied off the phone (outside the repo).
- Before: Stage theme, input latency 73 ms, active kit "Alesis Nitro Max (real kit)" (kick 36, snare 38 / rim 40, hi-hat closed 42 / open 46 / pedal 44 / half-open 23, toms 48 / 45 / 43, crash 49, ride 51).
- Old app uninstalled; site data for nobody174.github.io deleted in Chrome (Site controls > Cookies and site data > Delete). After that the app was empty and opened on the first-run Welcome, in Stage.
- Installed again from Chrome: the install dialog and the home screen show the new crossed-sticks icon ("DrumBass"); it opens full screen from the icon.
- Restored with Settings > Data > Import (Add, with settings and latency): "2 kits added, 1 song added, settings applied, progress merged".
- After: Look = Stage, latency 73 ms, both kits with the same notes, demo song with its best (13,150 easy), Progress opens without errors ("No runs yet", as before). The active kit came back as the first kit ("Alesis Nitro Max"), because the active-kit choice is not in a backup; it was switched back to "(real kit)" by hand.
- The "Drum Bass Preview" shortcut uses the same site storage, so its data was cleared and restored with it.

### Offline start (2026-12-11)

adb runs over Wi-Fi, so flight mode would have cut the connection. Instead Chrome and the app were stopped and their network was blocked with Android's per-app firewall (`cmd connectivity set-chain3-enabled true` and `set-package-networking-enabled false` for Chrome and the app), which Chrome sees as no network at all. A test fetch to the site and to another site both failed.
- Cold start from the home-screen icon: opens full screen on Home with the stage art, icons and fonts (service worker, 47 precached files).
- Songs, Progress, Kit and Settings open; the demo song's Start screen opens and the song plays (audio and notes from the device storage).
- No errors other than the two test fetches. Progress unchanged (the no-hit run is not recorded).
- Network turned back on afterwards (firewall switch off, Chrome and the app allowed, site reached with HTTP 200).
- Not checked: real flight mode with the kit plugged in (Web MIDI offline); a first install while offline is not possible by design.
