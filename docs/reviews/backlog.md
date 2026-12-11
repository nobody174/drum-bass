# Redesign backlog

- Clean up `shadowBlur` and per-frame radial gradients in `src/render/kitView.ts` and `src/ui/kit/draw.ts` (phase 6; sprites).
- Extend the check script to the Home, Progress and first-run routes as they appear; add the portrait "rotate" card check (phase 3/4).
- Measure input-to-flash latency in the check (needs a virtual input hook) so the "timing path unchanged" claim is numeric.
- Run the check on the phone's real frame rate (remote debugging) once phase 5 lands.
- Consider a `pull_request` check job that runs `check:ui` in CI (needs Chrome on the runner; ubuntu-latest has it).

## Added in phase 1
- Play hit line is still `#e5232b` red in `src/render/lanes.ts` (phase 4/5: hit line becomes `--reward`).
- Combo spark uses amber `#ffb830` in lanes; review against the no-orange rule in phase 5.
- Judgement shapes for PERFECT (star), GOOD (tick), OK (dot): done in lanes (Block B); kit view still to do (Block C).
- Colour literals still live in `lanes.ts`, `kitView.ts`, `judgeStyle.ts`; move to a token module in phase 2.
- Existing saved kit presets keep the old snare/tom 3 colours; decide in phase 6 whether to offer "apply new colours".
- Backup/restore must include new `drumbass.` keys when they exist (phase 9); see `storage-rules.md`.
- The "Learn all pads" button stays at the top of the Kit panel (also reachable from the wizard); the design wants it under Tools in phase 3/7.
- Dock paragraph / pad row / approach pill removals belong to phase 4.

## Added after the phone run
- Decide how the preview should be installed: shortcut only (now), or a standalone app by serving it outside `/drum-bass/` (second Pages repo).
- Lanes view: the "Kit view" button overlaps the top-right kick note (phase 4 layout).
- Kit view: several "× MISS" labels overlap when many notes are missed at once (phase 5/6).
- Monitor screen still uses a red "Connect MIDI" button (not Play; restyle in phase 2/3).

## Added in phase 2
- Canvas renderers read the theme when created; a theme change while Play is open applies on the next open (acceptable for a settings switch).
- Existing screens still use the old classes (`.btn`, `.seg`, `set-switch`); migrate them to `src/components` while building phases 3 to 9, then delete the old rules.
- `kitView.ts` still uses `shadowBlur` and a radial gradient (phase 6); `ui/kit/draw.ts` (kit editor) too.
- The gallery has no automated visual test; the stage theme is covered by unit contrast tests only, check:ui audits the default theme.

## Added in phase 3
- Home: streak chip (phase 9), "Practice a part" and goals strip (phases 8 and 9 / curriculum), first-run journey button (phase 7).
- Hero art is gradient and SVG only; owner-generated key art (`home-hero.webp`) is optional later.
- The hero's corner cut clips its border at the cut; draw a diagonal edge in phase 10 if it bothers.
- Portrait "rotate your phone" card (design 8.7) is not built; the rail becomes a bottom bar instead.
- Rail labels are sentence case Oswald (the old nav was uppercase).

## Added in phase 4
- Practice drawer is not a full focus trap (focus on open, Escape, close button only).
- Drawer content below the loop controls (pieces, approach) needs a scroll at 360 px height; consider two columns.
- Kit view: several "× MISS" labels at 36 px still overlap when many notes are missed together (phase 5/6).
- ~~Grade "F" shows at 0 score after the first miss~~: done in Block B (grade after 8 resolved notes).
- Pad row cannot be forced on while a kit is connected (only after a disconnect); add a toggle if wanted.
- Results screen still uses the old classes and colours (phase 6).
- The pad row and Results/PrePlay still read `--accent*` tokens (orange in Stage); only Play's own UI was moved off orange.

## Added in polish sprint Block B (phase 5)
- Kit view (`src/render/kitView.ts`) still uses blurred shadows, a radial gradient and centred "× MISS" text; move it to the sprites in `render/sprites.ts` in Block C (phase 6).
- Backup/restore does not include `drumbass.theme` or `drumbass.playLook` yet (storage rule 6; phase 9).
- Frame times are measured in headless desktop Chrome, capped at 60 Hz: measure the Highway on the Note20 Ultra (remote debugging, Performance panel) to see real headroom.
- Judgement words: on 8 narrow lanes a word can shrink to 16 px; check readability at 70 cm with the nephew's kit layout.
- Choose the default (Highway or Flat) after the nephew has tried both (design doc 2, "Lanes: perspective or flat?").
- The "Tap to try again" path is checked with a faked stuck audio context only; the original phone bug was not reproduced.
- Classic theme: the highway's neon edges and next-lane edge use Classic's amber `alive` colour (orange-ish in Play). Stage (default) is cyan. Add a playfield edge token if Classic stays.

## Added in polish sprint Block D (art)
- Block C (kit view and Results) is still to do; Block D was done first on the owner's request.
- The header logo mark is a 32 px badge; on a 1x screen the outline blurs into the sticks. Check on the phone; a simpler small-size mark (no outline) is an option.
- check:ui skips contrast for text on images; the hero was measured with a one-off script (numbers in progress.md). Consider adding that pixel measurement to check:ui.
- The preview build still ships its own tinted icon set (assets/preview-icons); regenerate it from the sticks icon if the preview build is used again.
