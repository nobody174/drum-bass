# Redesign changelog (branch `redesign`; not released)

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
