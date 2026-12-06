# Redesign progress

Branch `redesign`, tag `rock-v1-m5` = classic Rock look (main at the start). Phase plan: section 12 of
`2026-12-drum-bass-redesign.md`. Storage rules for the shared origin: `storage-rules.md`.

| # | Phase | Status |
|---|---|---|
| 0 | Safety and checks | **done** (accepted by the owner with limits: reviewer loaded the live preview in desktop Chrome and an 800x360 frame; not tested: PWA install, offline, touch, phone frame rate, kit) |
| 1 | Fixes and cuts | **done** (reviewer: go; phone test run over adb on the Note20 Ultra, Chrome 158: Home default, 5-item nav, Kit > Tools by touch, grey "× MISS" in kit view and lanes, Ready screen; preview installs only as a shortcut because the classic WebAPK scope covers it) |
| 2 | Foundation | **waiting for real-world test** (tokens, theme switch, base components, gallery at `#/dev/components`; classic look unchanged) |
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
