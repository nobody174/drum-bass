# Classic baseline (tag `rock-v1-m5`) and the UI check

Phase 0 of the redesign. Numbers measured on the classic Rock look at commit `b6af75f` (tag `rock-v1-m5`).

## How to run

```
npm run build                       # classic base. Preview build: DRUMBASS_BASE=/drum-bass/redesign/ npm run build, then check with --base /drum-bass/redesign/ (Git Bash on Windows: prefix MSYS_NO_PATHCONV=1)
npm run check:ui                    # compare with docs/reviews/baseline-findings.json, exit 1 on any NEW finding
npm run check:ui -- --no-perf       # skip the 30 s frame-time run (about 1 minute total instead of 1.5)
npm run check:ui -- --strict        # budgets are absolute (use from phase 4 on)
npm run check:ui -- --update-baseline --label classic   # only to re-baseline on purpose
```

Needs a local Chrome or Edge (`CHROME_PATH` overrides the lookup) and `dist/`. It serves `dist/` itself, blocks the
service worker, imports the bundled synthetic demo song, and visits every route at 800x360, 740x360 and 915x412
(plus a portrait 412x915 run that is informational only). Screenshots go to `docs/img/redesign/` (only the
800x360 set is committed). Results go to `docs/reviews/check-<label>.json`.

## What it checks

| Check | Rule | Gate |
|---|---|---|
| Horizontal overflow | page or element wider than the viewport | finding |
| Text size | below 14 px, below 16 px in Play | finding |
| Touch targets | interactive element under 48 px in either side | finding |
| Contrast | text under 4.5 (3 for large text); elements on gradients/images are skipped | finding |
| Banned render APIs | `shadowBlur`, `create*Gradient` anywhere in `src/render/` (static grep, cannot tell per-frame from setup, so every use is listed) | finding |
| Playfield share | Play canvas area / viewport at 800x360, budget 85% (target 90%) | budget |
| Frame times | demo song, 4x CPU throttle: p95 under 20 ms, no long task over 50 ms | budget |

"No new findings": a finding is keyed by route, viewport, kind, element selector and the detail with numbers
blanked. Anything not in the baseline fails the run. Findings that disappear are reported as "resolved".
Budgets (share, frames) fail only when worse than the baseline, unless `--strict` is used.

## Classic numbers

| Metric | Value |
|---|---|
| Unit tests | 494 passed (design doc said 672: wrong) |
| Findings (unique keys / total hits) | 131 / 662 |
| of which text-size | 123 (mostly lane/pad/chip labels under 14 px; Play 12) |
| of which contrast | 3 (Monitor primary button) |
| of which touch-target | 3 (inputs on the song screen) |
| of which banned-api | 2 (`kitView.ts`: `shadowBlur`, `createRadialGradient`) |
| Playfield share, Play at 800x360 | 63.7% (budget 85%, target 90%) |
| Frame time, demo song, 4x throttle | p50 16.7 ms, p95 16.8 ms, max about 50 ms, 0 long tasks |
| Preview `src/ui/kit/draw.ts` | also uses `shadowBlur` and radial gradients (outside `src/render/`, not gated, to be cleaned in phase 6) |

Per route text-size findings: default 12, kit 24, library 15, monitor 15, pads 12, play 12, settings 9, song 24.

## Limits of the check

- It runs desktop Chrome headless with CPU throttling, not the phone. Frame numbers are a regression signal, not the
  phone's real frame rate.
- Contrast ignores gradients and images, so tokens must still be checked by hand where text sits on art.
- The portrait card is not designed yet (phase 3/4); portrait findings are informational.
- No real MIDI input is exercised; the input-to-flash path is not measured here (needs the kit or the virtual input on the phone).

## Phase 1 numbers (ratcheted baseline)

| Metric | Classic | After phase 1 |
|---|---|---|
| Unit tests | 494 | 512 passed, 0 failed |
| Findings (unique keys) | 131 | 101 (0 new, 30 resolved) |
| Playfield share, Play @800x360 | 63.7% | 63.7% (layout is phase 4) |
| Frame p95, 4x throttle | 16.8 ms | 16.8 ms, 0 long tasks |

`baseline-findings.json` now holds the phase 1 findings, so later phases cannot bring the resolved ones back.
The classic numbers stay in `check-classic.json`. New routes since phase 1: Home (default) and Progress.

## Polish sprint Block B numbers (Phase 5 Highway, `check:ui --strict`)

| Metric | Before (phase 4, main `e553db0`) | After Block B |
|---|---|---|
| Unit tests | 547 | 581 passed, 0 failed |
| Findings (unique keys) | 89 | 89 (0 new, 0 resolved) |
| Playfield share @800x360 | 86.7% (100% with kit) | 86.7% (100% with kit) |
| Frame p50 / p95, 4x throttle, Highway | 16.7 / 16.8 ms | 16.7 / 16.8 ms, 0 long tasks |
| Same, Flat (`--lanes flat`) | n/a | 16.7 / 16.8 ms, 0 long tasks |

New scenario: a faked audio context whose `resume()` never answers must lead to "Tap to try again" and then a Reload offer.
