# Redesign progress

Branch `redesign`, tag `rock-v1-m5` = classic Rock look (main at the start). Phase plan: section 12 of
`2026-12-drum-bass-redesign.md`. Storage rules for the shared origin: `storage-rules.md`.

| # | Phase | Status |
|---|---|---|
| 0 | Safety and checks | **done** (accepted by the owner with limits: reviewer loaded the live preview in desktop Chrome and an 800x360 frame; not tested: PWA install, offline, touch, phone frame rate, kit) |
| 1 | Fixes and cuts | **waiting for real-world test** |
| 2 | Foundation | not started |
| 3 | Shell and Home | not started |
| 4 | Play layout | not started |
| 5 | Highway renderer | not started |
| 6 | Kit view and Results | not started |
| 7 | First-run journey | not started |
| 8 | Songs and Song start | not started |
| 9 | Progress | not started |
| 10 | Polish and switch | not started |

## Phase 0 notes

- Tag `rock-v1-m5` on `origin/main` (`b6af75f`). Preview deploys from `redesign` (workflow `preview.yml`); `redesign` is allowed in the github-pages environment.
- Design doc corrections: 494 tests on classic (497 at the end of phase 0), not 672; a `main` push overwrites the preview.

## Phase 1 notes

- Preview build is named "Drum Bass Preview" / "DB Preview" with a cyan/blue icon set (`assets/preview-icons/`, made by
  `node scripts/generate-icons.mjs --preview`). The classic build output is unchanged.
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
