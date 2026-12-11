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
1. **Real-kit retest** with the Nitro Max (USB-OTG): connect, Learn all pads, calibrate, first groove, real hits on Results and Progress. Checklist: `docs/reviews/final-checklist.md`; log notes in `docs/m3-kit-verification.md`.
2. ~~Hi-hat check~~ done 2026-12-11: closed 42 / open 46 / pedal 44 confirmed on the real kit; the older conflicting preset was deleted. Learn all pads, a first groove and a normal run with real hits are logged in `docs/m3-kit-verification.md`. Still to do: calibration with the owner, and a real Clone Hero song for audio sync.
3. Owner's manual phone pass (touch, readability at 70 cm); open items in `docs/reviews/open-tests.md`. The installed app was reinstalled on 2026-12-11 (new icon, data restored from a backup) and starts offline; see `docs/reviews/final-checklist.md`.
After the freeze: remaining redesign phase 8 (Song start) and phase 10 (polish and switch), then master-plan M9 curriculum + lesson generator and M10 coach (`docs/master-plan.md` section 12, prompts in section 15; `docs/reviews/backlog.md`). Do not bundle copyrighted songs or charts; real songs are user-imported Clone Hero files.

## Current status

M0-M5 built (kit editor, Clone Hero / MIDI import, lanes and kit view, Settings, latency calibration, backup/restore, speed with pitch kept, A-B loop, wait mode, hide pieces). Redesign phases 0-9 done on `main` through the 2026-12 polish sprint (Blocks A-I): tokens and design system, shell and Home, phone-fit Play, Highway renderer, kit view and Results, first-run journey, hi-hat zone fix, Songs list, Progress (local, in backups). Phone-checked over adb in a Chrome tab (60 fps, p95 ~16.7 ms); status per phase in `docs/reviews/progress.md`. Still open: the real-kit retest (notes, latency, audio sync with real hits), the hi-hat check, real Clone Hero files on the phone. Not built: nb/en language, split mode, curriculum/coach. Tag `rock-v1-m5` marks the classic look and `show-2026-12-11` the showcase freeze; never move either.
