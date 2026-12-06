# Redesign backlog

- Clean up `shadowBlur` and per-frame radial gradients in `src/render/kitView.ts` and `src/ui/kit/draw.ts` (phase 6; sprites).
- Extend the check script to the Home, Progress and first-run routes as they appear; add the portrait "rotate" card check (phase 3/4).
- Measure input-to-flash latency in the check (needs a virtual input hook) so the "timing path unchanged" claim is numeric.
- Run the check on the phone's real frame rate (remote debugging) once phase 5 lands.
- Consider a `pull_request` check job that runs `check:ui` in CI (needs Chrome on the runner; ubuntu-latest has it).
