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

## Next work (see docs/master-plan.md section 12)

M6 real-kit field test (needs the kit; log in `docs/m3-kit-verification.md`) and M7 phone-fit Play screen can run in parallel. Then M8 first-run + Home + share target import, M9 curriculum + lesson/chart generator, M10 private progress + coach, M11 theme + game feel. Copy-paste task prompts are in master-plan section 15. Do not bundle copyrighted songs or charts; real songs are user-imported Clone Hero files.

## Current status

M0-M3 written and mostly phone-tested (M0, M1, M2 demo, M3 kit view OK on the test phone). M4 (Settings, latency calibration, backup/restore) and M5 (speed with pitch kept via in-repo WSOLA stretch, A-B loop, wait mode, hide pieces) written; awaiting phone test. Still unverified: real kit notes (use the Learn wizard), real Clone Hero files, audio sync, latency and stretched-audio quality/memory on real hardware. Not built: nb/en language, split mode, M6 polish. See docs/m*-*.md.
