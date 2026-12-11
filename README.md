# drum-bass

A private drum-learning app (PWA) for the owner's and his nephew's Alesis Nitro Max e-drum kit. The phone sits on the drum module ledge in landscape, the kit plugs in over USB (Web MIDI), and the app shows what to hit and when: as notes on a highway, or lit up on a picture of your own kit.

**Live app:** <https://nobody174.github.io/drum-bass/>. The version frozen for the showcase is tag `show-2026-12-11`.

**Private use only.** No accounts, no backend, no telemetry, no sharing. Everything stays on the device. The repo holds **no copyrighted songs or charts**: songs are Clone Hero files (or General MIDI drum files) that the player imports from their own device. The only built-in song is a short synthetic demo made for testing.

| Home | Highway |
|---|---|
| ![Home with the newest song](docs/img/redesign/blocki-default-800x360.png) | ![Highway play view](docs/img/redesign/blocki-play-running-800x360.png) |
| **Kit view** | **Results** |
| ![Notes drawn on the kit layout](docs/img/redesign/blocki-kit-label-ready-800x360.png) | ![Results with stars, grade and timing](docs/img/redesign/blocki-devresults-800x360.png) |
| **Progress** | **Practice drawer** |
| ![Progress: streak, stars, last runs, personal bests](docs/img/redesign/blockg-progress-data-800x360.png) | ![Practice drawer beside the kit view](docs/img/redesign/blocki-practice-kit-800x360.png) |

Screenshots are from the 800x360 check (desktop Chrome, sample data), in the default Stage theme.

## Try it without a kit

1. Open the live site: <https://nobody174.github.io/drum-bass/> (Chrome on Android, landscape; desktop Chrome works too).
2. Go to **Songs > Add songs > Import demo song** (or, before your first run, **Progress > Play the demo song**).
3. Open the song, tap **Start**, then **Tap to play**. Without a kit the on-screen pads appear under the playfield; on a computer the keyboard plays too (Space kick, J snare, K hi-hat, F/D/S toms, U crash, I ride).
4. Switch between **Highway** and **Kit view** with the button on the right. At the end you get Results; **Progress** keeps your runs.

## Install on Android

In Chrome open the live site, then menu (three dots) > **Install and create shortcut** > **Install** (older Chrome: **Install app** or **Add to Home screen**). The icon is the orange and cyan crossed sticks. The app opens full screen and works offline once loaded.

## Back up, update or reinstall

Everything lives in the browser storage of `nobody174.github.io` on the phone. **Uninstalling the app, or clearing that site's data in Chrome, deletes it.** So back up first:

1. Settings > Data > Export > **Everything incl. songs and audio** > Export zip. The file lands in Downloads; copy it off the phone too.
2. Update or reinstall. A new build normally arrives on its own (reopen the app). To force a new icon: uninstall the app, clear the site data (Chrome > Site settings > nobody174.github.io > Delete), open the site and install again.
3. Settings > Data > Import > Choose backup file. On an empty app use **Add**, tick **Also apply the settings in the file** and, on the same phone and kit, **Also restore latency calibration**.

A backup holds kits (with MIDI notes), songs with audio, settings and Progress. It does not hold the device choices: theme (Stage by default), lane look, which kit is active (the first kit is chosen after a restore: check Kit > Presets), the last song on Home, and whether first-run setup was done. Details: [storage rules](docs/reviews/storage-rules.md).

## Features

- Two play views: a highway with falling notes, and notes drawn on your own kit layout.
- Kit editor: choose pieces, drag them into place, lock, MIDI learn ("Learn all pads"), presets. Default preset matches the Nitro Max.
- Songs from imported Clone Hero folders or zips (notes.mid / notes.chart, song.ini, audio stems) and MIDI drum files; backing audio as full mix, no drums or drums only.
- Practice: speed with pitch kept, A-B loop, wait mode, hide pieces, count-in.
- First-run setup: connect, check signal, learn pads, latency calibration, a first easy groove.
- Results with stars, grade, timing and a tip; Progress with days in a row, stars, last runs and personal bests.
- Settings, latency calibration, and backup / restore of kits, songs, settings and progress to a zip file.
- Works offline once loaded. Audio clock is the single source of timing.

Built with TypeScript, Vite, Preact, Canvas 2D, Web MIDI, Web Audio, IndexedDB and Vitest.

## Docs

- [SPEC.md](SPEC.md): the full spec and data model.
- [docs/master-plan.md](docs/master-plan.md): the plan from M6 on.
- [docs/reviews/progress.md](docs/reviews/progress.md): redesign status, phase by phase; [changelog](docs/reviews/changelog.md), [backlog](docs/reviews/backlog.md), [open tests](docs/reviews/open-tests.md).
- [docs/reviews/final-checklist.md](docs/reviews/final-checklist.md): manual phone and kit checklist.
- [docs/reviews/storage-rules.md](docs/reviews/storage-rules.md): what is stored on the device and what goes into a backup.
- [docs/hardware-and-cables.md](docs/hardware-and-cables.md): cabling (Norwegian); [docs/reference/nitro-max-kit.md](docs/reference/nitro-max-kit.md): the kit and its MIDI notes.

## Develop

```sh
npm install
npm run dev        # local server
npm test           # unit tests
npm run build      # typecheck + production build
npm run check:ui -- --strict   # layout, touch-target, contrast and frame-time check on dist/
```
