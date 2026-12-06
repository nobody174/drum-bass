# Redesign changelog (branch `redesign`; not released)

## Phase 0: safety and checks
- Tag `rock-v1-m5` marks the classic Rock look.
- `DRUMBASS_BASE` env var sets the Vite base path (default `/drum-bass/`, unchanged); the PWA scope and id follow it.
- `.github/workflows/preview.yml`: classic at `/drum-bass/`, redesign at `/drum-bass/redesign/`.
- `npm run check:ui`: overflow, text size, touch targets, contrast, banned render APIs, playfield share, frame times,
  screenshots. Baseline in `baseline.md` and `baseline-findings.json`.
- No app behaviour changed.
