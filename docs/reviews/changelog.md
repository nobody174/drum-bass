# Redesign changelog (branch `redesign`; not released)

## Phase 4: Play layout
- Full-bleed playfield; HUD in two gutters (combo, score and grade, Pause, view switch, Practice).
- Practice dock became a 320 px drawer; pad row only without a connected kit; disconnect card; larger count-in; judgement text 36 px.
- No orange or red UI in Play (READY heading, Tap to play, wait prompt, progress and loop colours).
- Renderers share `laneBox` and a `gutter` option; combo moved from canvas to DOM.
- check:ui: strict budget passes (share 86.7%, 100% with kit), mocked-kit scenario with disconnect card. Tests: 541 -> 547. Findings: 98 -> 89 unique, none new.

## Phase 3: shell and Home
- Stage is the default theme (Classic stays in Settings).
- Icon rail (64 px, 14 px labels, reward marker) replaces the old nav; same five items.
- New Home: hero Continue card (last opened song or newest), Play button, kit status chip, Songs and Kit tiles, empty state.
- New components: LinkButton, StatusChip, Logo, HeroArt. New key `drumbass.lastSong`.
- check:ui: `--theme classic|stage`. Tests: 527 -> 541. Findings unchanged: 98 unique, none new.

## Phase 2: foundation
- One token module (`src/tokens`) for colours, type, spacing, radii, motion, touch sizes; CSS variables are generated from it.
- `theme-classic` (default, identical look) and `theme-stage` (Direction A colours) switch; Settings > Appearance > Theme, key `drumbass.theme`.
- All colour literals removed from CSS and canvas code; judgement colours read from the tokens; guard test added.
- Base components with all states and the hidden gallery at `#/dev/components`.
- check:ui reads `color-mix()` colours and audits the gallery; `scripts/png-diff.mjs` compares screenshot sets.
- Tests: 512 -> 527. Check findings 101 -> 98 unique, none new.

## Phase 1: fixes and cuts
- Preview workflow patches the classic service worker so it no longer captures `/drum-bass/redesign/` (found on the phone).
- Preview identity: "Drum Bass Preview" / "DB Preview", tinted icons, title; classic build unchanged.
- Home is the default route (placeholder); Progress placeholder; nav is Home, Songs, Progress, Kit, Settings (labels 14 px).
- Pads and Monitor moved to Kit > Tools (hash routes still work).
- MISS is neutral grey with a cross in lanes and kit view; Results miss count no longer red.
- New default snare and tom 3 colours (stored presets untouched).
- Removed the Ready overlay's "Tap to unlock audio..." paragraph.
- Storage guard test and `storage-rules.md` for the shared origin.
- Tests: 494 classic, 497 end of phase 0, 512 now. Check findings 131 -> 101 unique, none new.

## Phase 0: safety and checks
- Tag `rock-v1-m5`, `DRUMBASS_BASE`, Pages preview workflow, `npm run check:ui`, baseline.
