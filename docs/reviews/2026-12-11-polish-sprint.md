# Polish sprint: art, UI and functionality (2026-12-11 to 2026-12-12)

Status: planned. Redesign Phases 0-4 are done and merged to `main` (merge `d29a32f`, deployed). Classic is still reachable at tag `rock-v1-m5`.

## Goal

Show the app to the nephew and his parents. It must look as good as possible, play smoothly on the real kit, and work without help. Private use; the repo stays public (no copyrighted songs, charts, band logos or kit photos).

## Rules that changed since the redesign doc

- Work on `main` directly (owner approved). Commit in small steps; every push must keep CI green (Pages deploy builds and tests).
- The redesign doc's "never push to main" and "preview path" rules are retired. The preview build may stay but is no longer needed.
- Everything else in `docs/reviews/2026-12-drum-bass-redesign.md` still stands: the design bible (Direction A, Stage Lights), the hard rules (tokens only, no shadowBlur, no per-frame gradients, timing code untouched) and the verification plan.

## Where things are

| Need | Path |
|---|---|
| Design bible, phase plan, prompts A1-A3 for art | `docs/reviews/2026-12-drum-bass-redesign.md` |
| Phase notes, real-kit results | `docs/reviews/progress.md`, `docs/m3-kit-verification.md` |
| Backlog, changelog, open tests, storage rules | `docs/reviews/backlog.md`, `changelog.md`, `open-tests.md`, `storage-rules.md` |
| Roadmap (M8-M10) | `docs/master-plan.md` section 12 |
| Project rules | `CLAUDE.md`, `README.md`, `SPEC.md` |

## Known open items going in

1. Timing: calibration is 73 ms; the first run was 18 ms early. Try 55-60 ms. Needs the kit (real-kit retest is not possible tonight).
2. Hi-hat closed (42), pedal (44) and splash (21) rows from Learn all pads are unresolved. The saved zone 44 sits in the splash slot; closed is missing from the saved zones. Fix the wizard or the saved-preset logic with tests, then confirm with the kit later.
3. "Tap to play" did nothing once (`ctx.resume()` never resolved). Make the start path robust: retry resume on user gesture, show a clear error state if the audio context stays suspended.
4. Grade "F" shows after the first miss; show the grade only after 8 resolved notes.
5. Overlapping "x MISS" labels in kit view; Results, Monitor, PrePlay and the pad row still use the old classes and orange.
6. Perspective highway (Phase 5) is the riskiest renderer work for smoothness.

## Order of work (time-boxed)

| Block | What | Done when |
|---|---|---|
| A. Tonight, owner | Generate the three art assets (prompts A1-A3 in the design doc): `home-hero.webp`, `tex-metal.webp`, `icon-sticks` source image. Check: no text, logos or real band art. Drop them into `docs/art-incoming/` (or send to the builder). | Three images approved by the owner |
| B. Tonight, builder | Phase 5 Highway renderer + judgement words; fix items 3 and 4 | Frame check green, phone check OK |
| C. Tonight/morning | Phase 6 Kit view + Results (stars, forgiving practice chip); fix item 5 | Screens match the bible |
| D. Morning | Wire the art: hero on Home, metal texture on frames, logo + PWA icons from sticks icon; song and empty-state art | Home looks finished on the phone |
| E. Morning | Phase 7 first-run journey (reuses Learn wizard and calibration, first groove with demo) and item 2 | Fresh install reaches first groove |
| F. Midday | Phase 8 Songs and Song start (tiers from chart stats) | Import and play still work |
| G. Afternoon | Phase 9 Progress (streak, stars, bests) only if time allows; otherwise show an honest empty state | Backup/restore includes new keys |
| H. T-3 hours | **Feature freeze.** Polish, a11y and perf pass, README with screenshots, reviewer pass, phone test | Reviewer says go |
| I. T-1 hour | Last install on the phone; offline test; open the app from the home screen; backup file saved | Nothing changes after this |

Cut order if time runs out (cut from the bottom): Progress (G), Songs tiers (F), first-run journey (E). Never cut: Highway or Flat fallback (B), Results (C), art wiring (D), the freeze (H).

## Test loop

- Builder: Claude Code in VS Code on the PC that has the phone attached over adb, plus ComfyUI.
- Reviewer: a separate Claude (chat or a fresh Code session) that did not write the code. It pulls `main`, reruns `npm run build`, `npm test` and `npm run check:ui`, looks at the adb screenshots, and rules go/fix. Any page or screen it cannot check makes the verdict INCOMPLETE, not PASS.
- The kit is only needed for the final feel test and the latency retune; everything else uses the virtual input.

## Roles

Art director (owns the bible and approves screenshots), UI/UX engineer, canvas/graphics engineer (Highway, sprites), MIDI/audio engineer (start path, hi-hat, latency), test engineer, debugger (adb), PWA/release engineer, docs writer, fresh reviewer.

## Prompt for Claude Code (paste as is, one phase or block at a time)

```
You are working in the repo nobody174/drum-bass on branch main (the owner approved working on main; every push must keep the GitHub Pages deploy green). Tag rock-v1-m5 is the classic backup; never move it.

First line from the owner (current state): <<WRITE WHAT IS DONE / WHAT FAILED / "first session of the polish sprint">>

Read, in this order: CLAUDE.md, README.md, docs/reviews/2026-12-11-polish-sprint.md (this sprint's plan), docs/reviews/2026-12-drum-bass-redesign.md (design bible, Direction A Stage Lights, hard rules), docs/reviews/progress.md, docs/reviews/backlog.md, docs/reviews/changelog.md, docs/reviews/open-tests.md, docs/reviews/storage-rules.md, docs/master-plan.md section 12, docs/m3-kit-verification.md. Look at the newest screenshots in docs/img/redesign/.

Goal: the owner shows the app tomorrow to his 16-year-old nephew and the family. It must look as good as possible, feel smooth on a Galaxy Note20 Ultra in landscape at 70 cm, and work without help. Private tool, public repo.

Pick the next block from the table in the sprint plan that is not marked done in docs/reviews/progress.md. Do that block only, then stop and report. If the block needs art I have not delivered, build with gradients/SVG placeholders and say so.

Roles to use as needed (subagents allowed, never two agents editing the same file): art director, UI/UX engineer, canvas/graphics engineer, MIDI/audio engineer, test engineer, debugger (adb), PWA/release engineer, docs writer. Use a fresh reviewer agent (not the builder) to review your own diff before you report.

Hard rules:
- All colours, fonts, spacing, radii and motion come from the design tokens; no literal values in components.
- In Play: no orange or red UI. MISS is neutral grey with a cross, never red text.
- In src/render/: no shadowBlur, no gradients created inside per-frame functions; pre-render glow as sprites; animate only transform and opacity. No heavy animation. Target p95 frame time under 20 ms with 4x CPU throttling.
- Do not change timing logic. The audio clock stays the single source of truth. Judge, transport, calibration and MIDI input remain behaviourally identical; no test may be removed or weakened. (The start-path fix for a suspended audio context may touch the start button logic only.)
- Must keep: Rock identity, per-drum colour with shape and label, kit view and lanes (Highway default, Flat toggle), wait mode, A-B loop, speed with pitch kept, hide pieces, Clone Hero and MIDI import, offline, backup and restore, English-only UI, no backend/accounts/telemetry, virtual input, classic theme as a way back.
- Minimum sizes: touch targets 48 px (56 px for Start/Continue), text 16 px in Play and 14 px elsewhere, contrast 4.5 for text.
- Only open-licence fonts and our own or generated art; commit licences. No copyrighted audio, charts, band logos or kit photos. No personal data or local paths in the repo.
- All code and comments in English.

Before coding: list files you will touch and your plan in 5-10 bullets; name anything in the docs that is wrong after reading the code.

Work: tests for everything you change. Run npm run build, npm test and npm run check:ui; no new findings versus the previous block. Everything green before each push. Commit in logical steps with clear messages and push to main.

After coding: update docs/reviews/progress.md (mark the block done or "waiting for real-world test"), changelog.md, backlog.md and open-tests.md. Take phone screenshots over adb into docs/img/redesign/ (screens you changed, landscape 800x360 equivalent). Do not paste long reports in chat: write details to docs/ and finish with a short TL;DR, the first and last commit hash, test counts, check findings before/after, frame-time numbers where relevant, and anything you could not check.
```

## Reviewer prompt (fresh chat or fresh Code session)

```
Act as QA lead and creative director for nobody174/drum-bass (branch main). Do not trust the builder's report. Read docs/reviews/2026-12-11-polish-sprint.md and docs/reviews/2026-12-drum-bass-redesign.md. Then:
1. Pull main; verify the commits, rerun npm run build, npm test and npm run check:ui; confirm only the block's scope changed and the hard rules hold (tokens only, no banned APIs in src/render, timing code untouched).
2. Visit EVERY screen (Home, Songs, Song start, Play in lanes and kit view, Results, Kit, Monitor/Tools, Settings, first-run, Progress) at 800x360 and in portrait, using adb screenshots from the phone. Score look, readability at 70 cm, touch targets and consistency against the design bible.
3. If any screen could not be checked, the verdict is INCOMPLETE, not PASS; list what was not checked.
4. Name the riskiest thing in this block and exactly how the owner should test it on the phone or with the kit.
5. Verdict: go / fix first, then the exact next prompt line ("First line from the owner: ...") ready to paste.
Keep it short, structured with headers.
```

## Art checklist for the owner (Block A)

- [ ] `home-hero.webp` 1600x720 (prompt A1): dark stage, no text, no logos, no real band art
- [ ] `tex-metal.webp` 512x512 tileable (prompt A2)
- [ ] sticks icon source image (prompt A3), plain background so it traces cleanly
- [ ] Optional: an empty-songs illustration and a results-screen banner in the same style
