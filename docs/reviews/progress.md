# Redesign progress

Branch `redesign`, tag `rock-v1-m5` = classic Rock look (main at the start). Phase plan: section 12 of
`2026-12-drum-bass-redesign.md`.

| # | Phase | Status |
|---|---|---|
| 0 | Safety and checks | **waiting for real-world test** (preview deployed; must open and install on the phone) |
| 1 | Fixes and cuts | not started |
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

- Tag `rock-v1-m5` created on `origin/main` (`b6af75f`) and pushed. Local `main` was stale (`b2a9dbc`, docs-only difference).
- Preview: `.github/workflows/preview.yml` publishes classic at `/drum-bass/` and the redesign at `/drum-bass/redesign/`.
  Needs `redesign` in the github-pages environment's allowed branches (repo setting, owner action).
- Check script and baseline: `baseline.md`.
- Design doc corrections found: 494 tests, not 672; a `main` push overwrites the preview; Pages only deploys from `main`
  unless the environment allows more branches.
- First preview run (run 47647644927): build and tests green on CI, deploy job rejected because the environment only
  allows `main`. Fix (owner): Settings > Environments > github-pages > Deployment branches > add `redesign`, or
  `gh api -X POST repos/nobody174/drum-bass/environments/github-pages/deployment-branch-policies -f name=redesign`,
  then `gh run rerun 47647644927 --failed`.
- Owner allowed `redesign` in the github-pages environment; run 47647644927 rerun succeeded; preview is live at /drum-bass/redesign/.
