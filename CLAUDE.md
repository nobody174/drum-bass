# drum-bass

Drum learning PWA for an Alesis Nitro Max e-drum kit (Android, Chrome, Web MIDI). Falling notes or notes drawn on the user's own kit layout. Songs come from user-imported Clone Hero charts and MIDI files.

## Read first

- `docs/master-plan.md` — **current plan from M6 onward** (phone-fit Play screen, first-run journey, curriculum + generator, private progress, hardening, theme). Where it differs from `SPEC.md` section 13 / section 10, master-plan wins.
- `docs/project-review.md` — why: comparison of this repo with the ChatGPT and z.AI proposals (background only)
- `SPEC.md` — full spec, milestones, data model
- `docs/hardware-and-cables.md` — cabling (Norwegian)
- `docs/agent-roles.md` — optional role suggestions for subagents

## Conventions

- All code and comments in English. UI language is English only.
- Private personal tool for the owner and his 16-year-old nephew: no accounts, backend, telemetry, sharing, leaderboards, subscriptions or store release. Everything stays on the device.
- Target device: Samsung Galaxy Note20 Ultra or newer, landscape, phone rests on the drum module ledge ~60-80 cm from the player (see master-plan 3.3b). Design for a 800x360 CSS px minimum playfield.
- TypeScript, Vite, Preact, Canvas 2D, Web MIDI, Web Audio, IndexedDB, Vitest.
- Audio clock (`AudioContext.currentTime`) is the single source of truth for timing.
- No copyrighted audio or charts in the repo. Test fixtures must be synthetic or user-provided and git-ignored.
- Reports and investigation notes go in `docs/` as `.md` files; keep chat summaries to a short TL;DR.
- Develop without the physical kit using the virtual drum input (keyboard and on-screen pads).

## Order of work

1. Read `SPEC.md` fully, then `docs/agent-roles.md` (optional roles; pick what fits).
2. **M0** — scaffold + HTTPS deploy so the app can be installed on the user's Android phone right away, plus a MIDI monitor and the virtual drum input (on-screen pads, keyboard). The user will first test **without the drum kit** on their own Android phone: install the PWA, check design, UI and UX, touch targets, landscape layout.
3. **M1** — kit editor (choose pieces, drag and drop, lock, MIDI learn, presets). Must be fully usable with touch and without the kit.
4. **M2** onward — follow `SPEC.md`, section 13. Clone Hero import is in M2.
5. The real kit test (USB-OTG, MIDI notes, latency) happens later; log findings in `docs/`.

After each milestone: short TL;DR in chat, details in `docs/`, and ask the user to test on the phone before continuing.

## Real kit reference

`docs/reference/nitro-max-kit.md` and `nitro-max-kit.json` describe the real kit from photos: 1 crash, 1 ride, 3 toms, hi-hat with foot controller, exact placement, and MIDI notes from the manual. The default preset and starter MIDI map now match it (see `docs/m3-kit-apply.md`). The notes come from the manual's PDF text and are still unverified on the real kit: use the "Learn all pads" wizard and log results in `docs/m3-kit-verification.md`. Never commit photos of the kit (the repo is public).

## Next work

Frozen for the showcase: tag `show-2026-12-11` on 28aa863 (after polish sprint Block I). Never move or delete it. Open, in order:
1. **Owner's session at the kit:** latency calibration, then play a groove (hi-hat zones, Learn all pads and first grooves were confirmed 2026-12-11; notes in `docs/m3-kit-verification.md`, checklist in `docs/reviews/final-checklist.md`).
2. **Owner tries a backing track with a real song** and listens: do the drums sit on the music, do recorded hits land where they were played? Nothing of the backing track is verified by ear yet.
3. Owner's manual phone pass (touch, readability at 70 cm); open items in `docs/reviews/open-tests.md`.
4. **M9 curriculum and lesson generator** (first block built: 12 lessons under Songs > Lessons, `src/lessons`; open: backing audio for lessons, Home entry, "Learn the groove"; `docs/master-plan.md` sections 6 and 8), then M10 coach (section 7). Remaining redesign phase 10 (polish and switch). Backlog: `docs/reviews/backlog.md`.

Do not bundle copyrighted songs or charts; real songs are user-imported.

## Current status

M0-M5 built (kit editor, Clone Hero / MIDI import, lanes and kit view, Settings, latency calibration, backup/restore, speed with pitch kept, A-B loop, wait mode, hide pieces). Redesign phases 0-9 done on `main`: tokens and design system, shell and Home, phone-fit Play, Highway renderer, kit view and Results, first-run journey, Songs list, Progress (local, in backups), one-card Song start, difficulty tiers with search/filter/sort. Also built: the groove editor ("Make a groove", with recording from the kit or pads) and backing tracks on grooves (owner's own audio, up to 200 bars, one steady tempo; `docs/reviews/changelog.md`, `storage-rules.md`). Phone-checked over adb. Not built: nb/en language, split mode, coach (M10). Tags `rock-v1-m5` (classic look) and `show-2026-12-11` (showcase freeze); never move either.

Working rules that held so far: tokens only in CSS; timing, judge, transport, calibration and MIDI code (`src/audio`, `src/game`, `src/midi`) not changed without the owner's go; no test removed or weakened; `npm run check:ui -- --strict` with no new findings; everything green before a push to `main` (which deploys).
