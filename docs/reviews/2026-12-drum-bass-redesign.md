# drum-bass redesign: review and design directions (Parts 1-2)

Date: 2026-12-06. Status: Parts 1-3 done. **Chosen: Direction A "Stage Lights", Highway (light perspective) as default lanes, Flat toggle kept.** Part 3 (design bible, screens, assets, verification, phase plan, Claude Code master prompt) is below.
Safety: nothing in the repo was changed. Before any build work: tag `rock-v1-m5`, work only on branch `redesign`, merge to main only after the owner approves on the phone.
Mockups: `docs/reviews/2026-12-directions-mockups.html` (three Play screens at 800x360).

## TL;DR

- The engine is good; the **shell around it is the problem**. The app opens on "Pads" (a dev screen), exposes Monitor and Pads in the main nav, and has no Home, first-run or progress screen.
- **Play wastes the screen.** At 800x360 the notes use a centered 600 px strip with empty 100 px bars at both sides, and the bottom third is a pad row (~60 px) plus a transport dock (~50 px). On the real kit the on-screen pads are redundant: he hits the real drums.
- Three directions: **A Stage Lights** (Rock plus neon, light perspective highway), **B Arcade Neon** (neon-dominant, flat), **C Gig Poster** (Rock-dominant, cheapest to run).
- **Recommendation: A**, with C's poster typography, a **light perspective highway as default and a "Flat" toggle**, kit view kept flat. Glow is drawn from pre-rendered sprites, never `shadowBlur`, so it stays smooth.

---

## Part 1: Understand and review

### 1. What it is, screen by screen

Single-page Preact PWA, hash routes, side nav (landscape) with 5 items: Library, Kit, Pads, Monitor, Settings. Default route is **Pads**.

| Screen | What it does | Serves the main jobs? |
|---|---|---|
| Library | Empty state says "No songs yet", two import buttons (folder, files/zip). List of imported songs with best score. | Job 5 ok. Job 2 fails: a beginner with no files sees a dead end. Only a hidden demo song exists. |
| Pre-play (song) | Difficulty, lanes, approach time, speed, wait mode, "practice only these pieces", start. | Job 3 good in function, but it is a long settings form; the nephew must decide 6 things before hitting a drum. |
| Play | Falling lanes or kit view, count-in, judgement text, combo, pause, mode toggle, approach-time control, pad row, practice dock. | Job 1 is hurt by layout (below). Features are right. |
| Results | Grade letter, score, per-piece on-time bars, timing histogram. | Informative but it is a report, not a reward. Shows "F 0.0%" in a practice run, which is discouraging for a beginner. |
| Kit | Editor: choose pieces, drag, lock, MIDI learn, Learn-all-pads wizard. | Powerful, needed once. Should not sit in the daily nav. |
| Pads | On-screen virtual pads. | Dev tool. Default route. |
| Monitor | MIDI event monitor. | Dev tool. Useful for the kit test, not daily. |
| Settings | Appearance (colorblind palette), play, MIDI, calibration, data/backup. | Fine, plain list. |

Not existing: Home, first-run, Progress, curriculum (planned in master-plan M8-M10).

### 2. UX review

- **First use:** opens on a pad grid. No welcome, no "connect your kit", no first groove. The Learn wizard and calibration exist but are buried (Kit and Settings).
- **Daily use:** to play, he must go Library, tap a song, read the pre-play form, tap Start, tap again to unlock audio. That is 4 taps and a form. There is no "continue" or "next up".
- **Hardest moment (hands full of sticks, phone 60-80 cm away):**
  - Play controls are small: HUD pills 48 px, pad labels 0.7 rem (~11 px), "MISS" is the only readable feedback at distance.
  - Text such as "Tap to unlock audio and start (4-beat count-in)" is body-size in a phone read at 70 cm. Only the grade/combo/judgement must be readable; everything else should be hidden while playing.
  - The practice dock (speed, loop, wait) is a persistent strip even when not needed.
- **Navigation:** 5 items, two of them developer tools. Nothing tells him where he is in a journey.
- **Empty/error states:** Library empty is plain text. Disconnect-during-song, unknown-note and latency warnings are planned but not designed.
- **Small screen:** it is designed for 800x360 and respects safe areas. Library at 360 px height needs scrolling next to a 76 px sidebar. Pre-play is a scrolling form on a phone that is also the player's screen.

### 3. Visual review

- **Identity:** a clear "metal panel" look (dark base, riveted panels, scratch and noise texture, red `#e5232b` and orange `#ff7a1a`, Bebas Neue and Oswald). It is consistent, but it reads as **a settings app wearing a rock costume**: every screen is the same panel stack, so nothing feels like a game and nothing is the hero.
- **Hierarchy:** headings are orange all-caps everywhere. Primary and secondary buttons look almost the same (outlined pills, orange vs grey border). Danger is only a red outline.
- **Type:** the fonts are good and licensed (OFL, bundled via Fontsource). Body size is small for the use distance.
- **Colour:** per-drum colours are strong in the default palette (kick orange, snare red, hat yellow, toms blue/teal/violet, crash cyan, ride white). **Snare red and miss red collide** with the accent and the "MISS" text, and kick orange collides with the UI accent orange. The colourblind palette exists (Okabe-Ito) and is good.
- **Spacing and imagery:** no imagery at all. No logo in the app, no key art, no hero. Panels use rivets and noise (nice detail, but visually busy at small sizes).
- **Consistency:** consistent tokens in `theme.css`; Play uses its own near-black `#0d0d0f` with a flat style.
- **Versus the brief ("neon arcade", Rock Band / Clone Hero feel):** far away. There is no depth, no glow, no stage, no band feel, no celebration.

### 4. Major weaknesses, ranked by how much they hurt the user

1. **Play screen is cramped and wasteful.** Pad row plus dock take about a third of 360 px; lanes occupy 600 of 800 px; side gutters are empty. The thing he stares at is smaller than it must be.
2. **No journey.** No Home, no first-run, no "what next". It is the single biggest reason a 16-year-old will not come back.
3. **Dev tools in the main nav and as default route** (Pads, Monitor).
4. **It looks like a tool, not a game.** No reward moments: Results is a report card, there is no stage feel, no celebration.
5. **Colour collisions** (snare red, miss red, UI red; kick orange, UI orange) reduce meaning.
6. **Pre-play is a form.** Too many decisions before the first hit.
7. **Glow effects will be a performance risk if added naively:** `kitView.ts` already uses `shadowBlur` for glow and radial gradients per frame; both are slow on mobile GPUs when many are drawn.

### 5. Major strengths to keep

- **The engine and discipline:** audio clock as the single source of truth, 672 tests, latency calibration, virtual input.
- **Kit view** (notes on his own kit layout) and **wait mode**: real teaching value; no competitor in the plans has both.
- **Colour per drum with shape and label** (diamond for cymbal, circle for drum, bar for kick): the right accessibility base.
- **Rock typography** (Bebas Neue and Oswald): fits the brief; keep.
- **Colourblind palette** and `prefers-reduced-motion` support.
- **Dark, high-contrast base:** correct for a dim practice room.

### Brief vs material: contradictions and notes

- The brief says "dock and pad row take about a third": confirmed (~110 of 360 px).
- Docs say **"Pads" is not the default** in the plan, but `app.tsx` falls back to `pads` for unknown routes and the first load. Confirmed as a bug for the redesign.
- The brief's "Note20 Ultra or newer" comes from `CLAUDE.md`; physical size of the real phone on the ledge makes **legible distance text** (not 48 px touch targets) the real constraint.
- `docs/img` screenshots were taken at 800x360; nothing exists for Home, first-run or Progress, as expected.

---

## Part 2: Design directions

All three keep the **Rock identity**, the per-drum colour system with shapes and labels, and the rule *"nothing animated that is not information"*. All three fit the same phone-fit Play layout (below).

### Shared layout decisions (all directions)

- **Play = playfield first.** Highway or kit view is full-bleed. The bar of pads is **hidden when a real kit is connected** (shown only for virtual play). The practice dock becomes a **drawer** opened from a single button.
- **Gutters carry the HUD.** Left of the highway: combo and streak. Right: score, grade so far, pause. This uses the empty 100 px bars, so the playfield reaches roughly 90 to 95% of the screen.
- **Distance text rule:** while playing, only 3 things are text: combo number, judgement word, score. All of them 28 px or larger.
- **Nav:** Home, Songs, Progress, Kit, Settings. Pads and Monitor move into Kit, under a "Tools" section.
- **Home:** one big "Continue" button (next lesson or last song), kit status chip (connected / not), streak stars, "Pick a song". First run opens a 5-step guided journey (connect, check signal, learn pads, calibrate, first groove).

### Lanes: perspective or flat? (advice)

- **What a 16-year-old likes:** a perspective highway (Rock Band, Guitar Hero, Clone Hero). It is what he expects when you say "drum game".
- **What is best for learning:** flat is easiest to read, because spacing is linear in time. Perspective squashes far notes, so he reads rhythm less accurately in the top third. But the *beginner* at 70 cm mostly reads the next 1 to 2 beats near the hit line, where perspective is closest to flat.
- **Cost:** the perspective highway is just a trapezoid and a scale per note, with the same Canvas 2D calls as flat. Estimated cost is the same order as flat; the risk is only in glow, not in the projection.
- **Advice:** default to **"Highway" (light perspective)**, with the top of the lanes at about 62% of the bottom width and a time-linear depth, so rhythm spacing stays readable. Offer **"Flat"** in Settings and in the Play drawer, remembered per user. **Kit view stays flat** and is the teaching view. Decide the default after the nephew tries both; the toggle makes it a one-line change.

### Direction A: "Stage Lights"

**Concept.** The Rock metal base stays, but the screen becomes a **stage**: black backdrop, a lit highway in the middle, neon edge-light on the lanes and a bright hit line. Panels lose the rivets and noise except on Home and Settings. Neon appears only where something is *alive* (the lane you must hit, combo, judgement).
**Mood:** loud, lit, focused, rock gig, clear.
**Palette**

| Role | Hex |
|---|---|
| Background | `#0b0b10` |
| Panel | `#16161d` |
| Panel raised | `#20202a` |
| Text | `#f3f1ea` |
| Muted text | `#9a98a6` |
| Primary (action) | `#ff7a1a` |
| Hot accent (rock red) | `#e5232b` |
| Neon cyan (alive/ready) | `#27e1ff` |
| Neon magenta (combo/rewards) | `#ff3fa4` |
| Success / perfect | `#ffe066` |

**Type:** Bebas Neue (titles, big numbers), Oswald 500/700 (buttons, labels), Inter Variable (body). All OFL; already bundled. Add **Saira Condensed** (OFL, Google Fonts) only if the combo number needs a tabular style.
**Shapes and frames:** 3 tiers. Surface (flat `#16161d`, 1 px line), Raised (adds 2 px neon edge on focus/selected), Hero (Home "Continue" card with the heavier orange frame). Radius 10 px, slight angular cut corners on the hero button only.
**Imagery:** one dark key art on Home (amp stack + stage lights silhouette, abstract), a subtle spotlight gradient behind the highway, no photos.
**Key screen (Play, 800x360):** highway trapezoid centered, 4 to 8 lanes with thin neon edges, a bright hit line, combo `×24` big in the left gutter, score and grade-so-far in the right gutter, pause top-right, a small drawer handle bottom-left. Lane labels sit **on the hit line** at 18 px. Hits flash the lane edge for 120 ms.
**Good at:** the brief's "rock plus neon", the nephew's first impression, readable timing near the hit line. **Bad at:** needs the most careful glow work to stay smooth; perspective is a new renderer.
**Image prompts**
1. *Key art (Home hero):* "Dark rock stage seen from the drummer's back, empty drum riser with two glowing neon strips on the floor, orange and cyan spotlights cutting through haze, deep black background, no people, no text, no logos, flat graphic poster style with slight grain. 1600x720, 20:9."
2. *Texture:* "Seamless dark brushed-metal panel texture, charcoal with very faint scratches and a barely visible vignette, low contrast, no rivets, no logos. 512x512, 1:1, tileable."
3. *Icon sample:* "Single bold icon of crossed drum sticks over a circle, solid orange `#ff7a1a` on transparent background, flat vector style with a thin neon cyan outline, no text. 512x512, 1:1."

### Direction B: "Arcade Neon"

**Concept.** Neon-first arcade: near-black blue-violet base, thin bright strokes, gridlines, glow in every control. Rock appears in type and in the red and orange accents only.
**Mood:** electric, playful, digital, high-energy.
**Palette:** background `#07060f`, panel `#12101f`, raised `#1c1830`, text `#f2f0ff`, muted `#8f8aa8`, primary neon magenta `#ff2fb3`, neon cyan `#00e5ff`, neon lime `#b6ff3b` (success), amber `#ffb830` (warning), red `#ff3b3b` (miss).
**Type:** Bebas Neue (titles), **Saira Condensed** (labels and numbers, OFL), Inter body.
**Shapes and frames:** outlined 2 px neon strokes, gridded backdrops, chamfered corners, "scanline" accents (static, not animated).
**Imagery:** vector grid horizon, a neon sun/drum icon set, no photos.
**Key screen (Play):** flat lanes by default over a faint grid, each lane a neon column, notes as glowing shapes, hit line as a neon bar, big combo and score in the gutters.
**Good at:** "game-like" first impression, very easy to read flat lanes. **Bad at:** weakens the Rock identity the owner said must stay; glow on every control is the most expensive and easiest to over-do; looks like many other rhythm games.
**Image prompts**
1. *Key art:* "Synthwave drum kit silhouette in neon magenta and cyan line art on a near-black violet background with a faint perspective grid horizon, no text, no logos, flat vector, clean lines. 1600x720, 20:9."
2. *Texture:* "Seamless dark violet grid pattern with very thin cyan lines on near-black, subtle, low contrast. 512x512, 1:1, tileable."
3. *Icon sample:* "Neon outline icon of a drum pad with a play triangle, magenta stroke with cyan inner accent, transparent background, flat vector. 512x512, 1:1."

### Direction C: "Gig Poster"

**Concept.** The Rock identity leads: a **concert-poster** look. Off-black paper grain, bold condensed type, halftone and stencil shapes, red/orange/yellow, hard shadows instead of glow. Neon appears only for feedback (combo, perfect).
**Mood:** raw, loud, handmade, rock, honest.
**Palette:** background `#0e0d0c`, panel `#1a1816`, raised `#26221f`, text `#f4efe4`, muted `#a39b8c`, primary orange `#ff7a1a`, red `#d9232b`, yellow `#ffd23f`, cyan accent (feedback only) `#27e1ff`, bone white `#efe6d2`.
**Type:** Bebas Neue (titles, with hard offset shadow), Oswald (labels), Inter body. Optional **Rubik Mono One** or **Special Elite** (OFL) for tiny "stamp" captions.
**Shapes and frames:** hard edges, ticket/stencil cutouts, tape-corner details instead of rivets, 2 px solid borders, flat offset shadows (no blur).
**Imagery:** halftone dot gradients and torn-paper edges as pre-made PNG/SVG, no glow, no photos.
**Key screen (Play):** flat or light-perspective lanes in dark charcoal with bone-white lane lines, hard-edged notes with a 2 px dark outline, a bold hit bar, poster-style combo number.
**Good at:** performance (no glow, no blur), strongest Rock identity, very readable at distance. **Bad at:** least "neon arcade" (the owner's choice A in the interview), risk of looking dated or "paper" rather than electric.
**Image prompts**
1. *Key art:* "Vintage rock gig poster of a single drum kit seen front-on, halftone shading in orange, red and bone-white on a near-black paper background, bold simple shapes, no text, no band names, no logos. 1600x720, 20:9."
2. *Texture:* "Seamless off-black paper grain with faint halftone dots and tiny scuffs, low contrast. 512x512, 1:1, tileable."
3. *Icon sample:* "Stencil-style crossed drum sticks icon in bone white with an orange offset shadow, transparent background, flat vector. 512x512, 1:1."

### Comparison for THIS brief

| | A Stage Lights | B Arcade Neon | C Gig Poster |
|---|---|---|---|
| Keeps Rock identity | Yes | Weak | Strongest |
| "Neon arcade" feel (owner's pick) | Strong | Strongest | Weak |
| Looks like a game to a 16-year-old | Strong | Strong | Medium |
| Smoothness on phone (glow cost) | Good with sprites | Riskiest | Best |
| Readable at 70 cm | Good | Good | Best |
| Work to build | Medium-high (new highway) | Medium | Lowest |

### 7. Recommendation

**A, Stage Lights, with these parts from C:** the bold poster-style headings and big numbers, hard-edged notes with a dark outline for readability, and no blurred glow. That keeps the Rock identity (your must-keep), gives the neon look you chose, and keeps the cost low. Build the highway in Canvas 2D as a light perspective with a **Flat toggle**. Pre-render every glow as a small sprite once, and draw the glow by `drawImage`, never with `shadowBlur` or per-frame gradients. Add a "Reduced effects" setting that removes glow and sparks.

## Owner decisions (recorded)

- Direction **A, Stage Lights**, with C's bold headings and dark-outlined notes.
- Lanes default: **Highway** (light perspective), **Flat** toggle in Settings and in the Play drawer.
- Song ladder from the owner (his own goals, real songs are user-imported, never bundled): **Beginner:** Seven Nation Army, Smoke on the Water, Highway to Hell. **Intermediate:** Enter Sandman, Back in Black. **Hard:** Master of Puppets. Use them as the *difficulty benchmark* for the "Song goals" tiers (section 9, screen 4), not as content in the repo.
- Band references: the owner has none to share beyond the song list above; the Rock identity is taken from the current theme plus the directions in Part 2. Treat the look as an assumption to confirm on the phone after phase 4.

---

## Part 3: Design bible and plan (Direction A, Stage Lights)

### 8. Design bible

#### 8.1 Tokens

Contrast is computed against background `#0b0b10` (and against Panel `#16161d` where it matters). WCAG AA: 4.5 for text, 3 for large text and graphics.

**Colour (UI)**

| Token | Hex | Role | vs bg | vs panel |
|---|---|---|---|---|
| `--bg` | `#0b0b10` | app background | n/a | n/a |
| `--panel` | `#16161d` | surface | n/a | n/a |
| `--panel-2` | `#20202a` | raised surface, inputs | n/a | n/a |
| `--line` | `#3a3a4a` | borders, dividers | 1.9 | 1.7 |
| `--text` | `#f3f1ea` | body and headings | 17.4 | 15.9 |
| `--muted` | `#9a98a6` | secondary text | 6.9 | 6.4 |
| `--primary` | `#ff7a1a` | primary action (Home/CTA/Start only) | 7.5 | 6.9 |
| `--on-primary` | `#0b0b10` | text on primary | 7.5 | n/a |
| `--hot` | `#e5232b` | danger, destructive | 4.3 | 3.9 |
| `--alive` | `#27e1ff` | neon cyan: lane that is live, focus ring, connected | 12.4 | 11.4 |
| `--reward` | `#ff3fa4` | neon magenta: combo, streak, progress fill | 6.1 | 5.6 |
| `--perfect` | `#ffe066` | PERFECT judgement, stars | 15.1 | 13.8 |
| `--good` | `#7dd87d` | GOOD judgement | 11.2 | 10.3 |
| `--ok` | `#6ab0ff` | OK judgement | n/a | n/a |
| `--miss` | `#b9b6c4` | MISS (see rule) | n/a | n/a |

`--hot` is under 4.5 for small text: use it for icons, borders and 18 px+ text only; destructive button labels are white on `--hot`.

**Rule: in Play, no orange or red UI.** Kick is orange and snare is red, so any orange or red in the HUD is read as a drum. HUD uses `--text`, `--perfect`, `--reward`, `--alive`. **MISS is neutral grey (`--miss`) with an "✕" shape and a short dim of the lane**, never red text. This removes the snare-red/MISS clash.

**Colour (drums)**: keep the current per-drum colours; kick keeps the bar shape and snare/toms keep circles, cymbals keep diamonds.

| Piece | Hex | Shape | vs bg |
|---|---|---|---|
| Kick | `#ff7a1a` | bar | 7.5 |
| Snare | `#ff4b3e` | circle | 5.9 |
| Hi-hat | `#f5d90a` | diamond | 13.8 |
| Tom 1 | `#3b9bff` | circle | 6.8 |
| Tom 2 | `#14b8a6` | circle | 7.9 |
| Tom 3 | `#a07bff` | circle | 6.3 |
| Crash | `#27e1ff` | diamond | 12.4 |
| Ride | `#e8f1f5` | diamond | 17.1 |

Changes versus today: snare `#e5232b` to `#ff4b3e` (brighter, 5.9 instead of 4.3), tom 3 `#8b5cf6` to `#a07bff` (lighter). Colourblind palette (Okabe-Ito) stays as a setting and keeps working through the same token names.

**Type scale (px, at 1x CSS)**

| Token | Size | Use |
|---|---|---|
| `--fs-hud` | 56 | combo number in the gutter (Bebas Neue) |
| `--fs-judge` | 36 | PERFECT / GOOD / MISS (Bebas Neue) |
| `--fs-display` | 40 | screen titles, big numbers |
| `--fs-title` | 26 | card titles |
| `--fs-label` | 16 | buttons, lane labels (Oswald 700, uppercase, +0.08em) |
| `--fs-body` | 17 | body (Inter) |
| `--fs-small` | 14 | captions; minimum anywhere outside Play |

Minimum in Play: 16 px for labels; the 3 playing numbers are 28 px or larger.

**Spacing (px):** 4, 8, 12, 16, 24, 32. **Radius:** 6 (chips), 10 (buttons, cards), 14 (hero). **Touch:** 48 px minimum, 56 px for Start and Continue. **Borders:** 1 px line, 2 px on focus and selected. **Shadows:** none blurred. Elevation is a 1 px lighter top border and a flat offset (`0 2px 0 #000`).

**Motion:** durations 90 ms (press), 120 ms (lane hit flash), 220 ms (screen/drawer slide), 600 ms (grade reveal, once). Only `transform` and `opacity` are animated. No looping animation anywhere except the playfield itself. `prefers-reduced-motion` and the "Reduced effects" setting set all durations to 0 and drop sparks and glow.

#### 8.2 Fonts

All OFL, already bundled via Fontsource; no new files needed for A.

| Font | Weights | Use | Fallback |
|---|---|---|---|
| Bebas Neue | 400 | titles, combo, judgement, grade | Impact, sans-serif |
| Oswald | 500, 700 | buttons, labels, tabs | Bebas Neue, sans-serif |
| Inter Variable | variable | body, settings | system-ui |

Optional later: Saira Condensed (OFL) only if the combo number needs tabular digits. Do not add it in the first phases.

#### 8.3 Frames and surfaces (3 tiers)

1. **Surface:** flat `--panel`, 1 px `--line`, radius 10. Lists, settings groups.
2. **Raised:** `--panel-2`, 2 px `--alive` edge when selected or focused. Cards the user can pick (song, tier).
3. **Hero:** Home "Continue" card only: `--panel-2`, 2 px `--primary` border, key art behind, one angled corner cut. Max one per screen.

Rivets and the noise/scratch overlay are removed from Play, Library and Results. They may stay on Settings and Kit as a faint Rock accent behind a `.theme-classic` switch only. Panels never stack more than two levels deep.

#### 8.4 Components and states

All states below use tokens only. Focus is always a 2 px `--alive` outline with 2 px offset.

| Component | Default | Pressed | Focus | Disabled | Selected | Loading | Error / empty |
|---|---|---|---|---|---|---|---|
| **Primary button** (Start, Continue) | `--primary` fill, `--on-primary` text, 56 px | darker fill, 2 px down | cyan ring | 35% opacity | n/a | spinner replaces label, no layout shift | n/a |
| **Secondary button** | `--panel-2` fill, `--text`, 1 px `--line` | `--line` fill | cyan ring | 35% | 2 px `--alive` border | spinner | n/a |
| **Danger button** | `--hot` fill, white text | darker | cyan ring | 35% | n/a | spinner | n/a (always with confirm dialog) |
| **Tab / nav item** | muted icon and label | `--panel-2` | cyan ring | n/a | `--text`, 3 px `--reward` marker | n/a | n/a |
| **Toggle / segmented** | `--panel-2`, `--muted` | n/a | cyan ring | 35% | `--alive` fill, dark text | n/a | n/a |
| **Slider (speed)** | 6 px track, `--reward` fill, 28 px thumb | thumb scales 1.1 | cyan ring | 35% | n/a | n/a | n/a |
| **Song card** | Surface, title + tier chip + best stars | Raised | cyan ring | n/a | Raised | skeleton bar | "No songs yet" empty card with one primary button |
| **Dialog** | Surface, 14 radius, dim backdrop 70% | n/a | focus trapped | n/a | n/a | n/a | error text in `--text`, icon in `--hot` |
| **Toast** | Surface at top, 3 s | n/a | n/a | n/a | n/a | n/a | n/a |
| **Chip** (tier, kit status) | pill, 14 px label | n/a | n/a | n/a | filled | n/a | "Kit: not connected" in `--muted` |
| **Drawer (practice)** | Slides from the left, 320 px, Surface | n/a | focus trapped | n/a | n/a | n/a | n/a |

Project-specific components: **Highway**, **Kit view**, **Gutter HUD**, **Judgement text**, **Combo meter**, **Star row (1 to 3)**, **Streak chip**, **Kit status chip**, **Step list (first-run)**, **Practice drawer**.

#### 8.5 Imagery

- Style: dark stage art, abstract, no people, no text, no brands, slight grain. Flat vector or soft gradients.
- Formats: SVG for icons and logo; WebP (quality 80) for key art. Key art max 120 KB, texture max 40 KB.
- Source files: `assets/stage-src/` (generated originals and prompts); built files `public/art/`.
- Naming: `home-hero.webp`, `tex-metal.webp`, `icon-sticks.svg`, `logo-drumbass.svg`, `empty-songs.svg`.
- Variants: one theme only (Stage Lights). The Classic Rock look stays as `.theme-classic` during the transition (see section 11).

#### 8.6 Icons, logo, motion, sound

- Icons: simple 24 px stroke icons (the current inline SVG style), 2 px stroke, no fill.
- Logo: wordmark "DRUM·BASS" in Bebas Neue with crossed sticks; original, not a copy of any brand. Used on Home and the splash only.
- Motion: only as in 8.1. Judgement text fades in 60 ms and out in 400 ms. No screen shake, no full-screen flashes (also a photosensitivity rule).
- Sound: keep current synthesized hit sounds; add none until the real-kit test is done.

#### 8.7 Accessibility and readability

- Touch targets 48 px, 56 px for primary actions. 16 px minimum text in Play, 14 px elsewhere.
- Contrast: all text 4.5 or more; graphics 3 or more (see tables).
- Never colour alone: every drum keeps shape and label; judgement is word plus shape (PERFECT star, GOOD tick, OK dot, MISS ✕).
- Reduced motion and Reduced effects are separate settings; both default to *follow the OS* for motion.
- Orientation: landscape is primary. Portrait shows a "rotate your phone" card, not a broken layout.
- Safe areas respected on all four sides.

#### 8.8 Do / Don't

**Do:** one hero per screen; neon only for things that are alive; big numbers in the gutters; flat shapes with a dark outline; pre-render glow as sprites; keep every state of every component.
**Don't:** use blurred shadows, `shadowBlur` or per-frame gradients in Play; animate layout; use orange or red for HUD; add loops, particles beyond 48 sparks, or full-screen flashes; show developer tools in the main nav; put copyrighted audio, charts, band logos or kit photos in the repo.

**Must keep (from the brief):** Rock identity (type, red and orange, metal feel on Settings/Kit); per-drum colour with shape and label; kit view and lanes; wait mode, A-B loop, speed with pitch kept, hide pieces; Clone Hero and MIDI import; offline, backup/restore, English only, private-only; audio-clock timing, calibration, virtual input; a way back to the old look until approved.

### 9. Screens

Landscape 800x360 is the primary canvas. Left nav is replaced by a 56 px icon rail on the left on non-Play screens (labels under icons, 14 px).

**Nav (rail):** Home, Songs, Progress, Kit, Settings. Pads and Monitor move into **Kit > Tools** (a section at the bottom of Kit: "On-screen pads", "MIDI monitor", "Learn all pads"). The default route becomes **Home** (first run: the journey).

**Screen 1: Home (new)**
```
+--+-----------------------------------------------------------+
|H | [logo]  DRUM·BASS            Kit: connected •   ★ 3 days  |
|S |  +---------------------------------------------+          |
|P |  | HERO  (key art behind)                      |  [Songs] |
|K |  |  CONTINUE                                   |  [Practice|
|  |  |  Lesson 3: Kick and snare  · 4 min          |   a part ]|
|  |  |  [ PLAY  (56 px, primary) ]                 |  [Goals]  |
+--+-----------------------------------------------------------+
```
Purpose: one decision, "Play". Shows kit status chip (tap to go to Kit), streak, the next step. Empty state (no songs and no lessons yet): hero says "Let's get you playing" with the first-run button. A song-goals strip (Beginner / Intermediate / Hard) sits below on scroll.

**Screen 2: First-run journey (new)** five steps in a full-screen stepper; each step has one big action and one "skip for now":
1. Connect (USB cable, power module first; shows "waiting for kit...").
2. Check signal (hit any pad; the pad lights on screen).
3. Learn pads (the existing Learn-all-pads wizard, restyled).
4. Calibrate latency (existing flow, restyled).
5. First groove (built-in demo-rock, wait mode on, 75% speed, hat and kick only).
Progress dots on top; the journey can be re-run from Kit.

**Screen 3: Play (the most important screen, full detail)**
```
800 x 360
+-------------------------------------------------------------------------+
| progress bar 5px (--reward fill, loop region marked)                    |
|                                                                         |
|  x24            .----------------------------.                  ( || )  |
|  COMBO         /   far notes (smaller, ~62%)   \                 SCORE   |
|               /     \   ◇     ○      /         \                 128,450 |
|  ★★☆          /       ○        ▬      /           \               A  98% |
|              /     ◇          ○   ▬       /              \               |
|  [Practice]  /===== HAT = SNARE = T1 = KICK ======\                    |
|              (hit line, bright, labels 16 px on the line)               |
+-------------------------------------------------------------------------+
```
- **Playfield:** the highway occupies the full height and the centre of the width; top width is 62% of bottom width; depth is linear in time so spacing stays readable. Lane labels sit on the hit line. Hit line is a 5 px bar in `--reward`; the lane that must be hit next (wait mode, or the next note) gets a 2 px `--alive` edge.
- **Left gutter:** combo number (56 px) and a 3-star progress, then the Practice button (opens the drawer).
- **Right gutter:** pause button (top), score (40 px), grade so far and accuracy.
- **Judgement:** word in the lane, centred above the hit line: PERFECT in `--perfect`, GOOD in `--good`, OK in `--ok`, MISS in `--miss` with ✕. 60 ms in, 400 ms out.
- **Kit view** is the same screen with the stage replaced by the kit canvas; the gutters are identical. A segmented control in the drawer switches Highway / Flat / Kit.
- **Drawer (Practice):** speed slider and 50/75/100 chips, wait mode toggle, A-B loop, hide pieces, approach time, view mode, reduced effects. Closes when the song resumes; opened only while paused or by the button.
- **Pad row:** hidden when a real kit is connected; shown only in virtual mode or when no MIDI input exists.
- **Count-in:** large beat number in the centre, no text sentences; a single "Tap to start" before it (audio unlock).
- **Removed:** the always-on dock, the always-on pad row, the "Tap to unlock audio..." paragraph, the approach-time pill above the field.
- **Empty/error:** kit disconnects mid-song: pause, dim, centre card "Kit disconnected: plug it in, then tap Resume".
- **Budget:** 60 fps with at most 8 lanes, 48 sparks, 3 glow sprites drawn per frame. Playfield share of screen >= 90% at 800x360.

**Screen 4: Songs (was Library)**
Cards in a 2-column grid: title, artist (from song.ini), tier chip, best stars, a play button. Search and filter by tier. Import buttons move into an "Add songs" card at the top. **Song goals** tab: tiers *Beginner / Intermediate / Hard*, assigned **from the chart** (notes per second, pieces used, tempo) so it works for any imported song; the owner's benchmarks (Seven Nation Army, Smoke on the Water, Highway to Hell for Beginner; Enter Sandman, Back in Black for Intermediate; Master of Puppets for Hard) are used to **tune the thresholds** and are documented, not hard-coded. The owner can pin a tier manually. Empty state: one card "No songs yet", an "Import folder" primary button, a "Try the demo" secondary button, and a short "Where do I get charts?" link text.

**Screen 5: Song start (was Pre-play)**
One card per song: tier, best stars, three big choices: **Speed** (50 / 75 / 100), **View** (Highway / Flat / Kit), **Practice tools** (opens the drawer). Start is one 56 px primary button. Other options stay in the drawer. Last used choices are remembered per song.

**Screen 6: Results**
Reveal in 600 ms: 1 to 3 stars with a short celebration (static burst, no loop), grade letter, score. Practice runs show *"Practice run: not saved as best"* in a neutral chip, **no big F**. Below: timing histogram (early/late), per-piece on-time bars, "Try again" (primary) and "Next up" (secondary). Tone: forgiving, one tip.

**Screen 7: Progress (new)**
Streak (forgiving: one rest day does not break it), stars per tier, personal bests, a skill row (introduced / practising / comfortable) filled by the curriculum later. Local only. Starts simple: streak + stars + last 5 sessions.

**Screen 8: Kit**
Existing editor, restyled with tokens. At the bottom: **Tools** (On-screen pads, MIDI monitor, Learn all pads, Run first-run journey again, Calibrate).

**Screen 9: Settings**
Existing sections, restyled. New: Lanes (Highway / Flat), Reduced effects, Theme (Stage / Classic Rock, transition only), Colourblind palette (existing).

### 10. Assets

| File | Size | Made by | Prompt |
|---|---|---|---|
| `home-hero.webp` | 1600x720 | owner generates, approves | Prompt A1 in Part 2 |
| `tex-metal.webp` | 512x512 | owner generates, approves | Prompt A2 in Part 2 |
| `icon-sticks.svg` | 512x512 | owner generates, then Claude Code traces to SVG | Prompt A3 in Part 2 |
| `logo-drumbass.svg` | 600x160 | Claude Code (text in Bebas Neue + sticks) | none (hand-built) |
| `empty-songs.svg` | 480x240 | Claude Code (simple outline art) | none (hand-built) |
| `pwa-icons` (192, 512, maskable, apple) | various | Claude Code from `icon-sticks.svg` | none |

The owner must make or approve the three generated images and check that they contain no logos, text or real band art. No generated art is needed to start building: phases 1 to 6 use gradients and SVG only.

### 11. Verification plan (without trusting the builder)

- **Automated (every phase):** `npm run build`, `npm test` (672+ tests, none removed), TypeScript strict, lint.
- **New layout and overflow check (built in phase 0):** a Playwright script that loads each route at 800x360, 740x360, 915x412 (portrait rejected card), takes screenshots into `docs/img/redesign/`, and fails on horizontal overflow, text below 14 px (16 px in Play), touch targets under 48 px, and contrast under 4.5 on text. Results compared with the previous phase: no new findings.
- **Playfield share check:** the same script measures the playfield canvas area divided by the viewport: must be >= 85% (target 90%).
- **Frame and latency check:** Playwright with Chrome CDP tracing runs the demo song for 30 s with 4x CPU throttling, records frame times: p95 under 20 ms, no dropped long tasks above 50 ms on the main thread during play, and the input-to-flash path unchanged versus classic (compare with the classic build).
- **Perf rules checked by grep:** no `shadowBlur`, no `createRadialGradient` or `createLinearGradient` inside a per-frame function in `src/render/`.
- **Review in chat:** after each phase, the owner pastes the "For the reviewer" block and screenshots; I (reviewer) pull the branch, rerun tests and checks and give a go/fix.
- **Real-world test:** owner tests on the Android phone after every visual phase (phases 3 to 9). After phase 4 and again after phase 10, the nephew tries it with the real kit.

### 12. Phase plan

Branch `redesign`; tag `rock-v1-m5` on main before phase 0. Each phase fits one Claude Code session.

| # | Phase | Scope | Done when |
|---|---|---|---|
| 0 | Safety and checks | Tag `rock-v1-m5`, create `redesign`, add preview build (separate base path, e.g. `/drum-bass/redesign/`), build the layout/overflow/perf/screenshot check script and the "classic" baseline numbers | Preview URL works; check script runs green on classic and its baseline is in `docs/reviews/baseline.md` |
| 1 | Fixes and cuts | Default route to Home placeholder, move Pads and Monitor under Kit > Tools, fix snare/MISS colour rule, remove always-on dock text paragraphs | Nav is 5 items, no dev screen is default, checks: no new findings |
| 2 | Foundation | New tokens (8.1), `.theme-stage` and `.theme-classic` switch, base components with all states, type scale | Component gallery page (route `#/dev/components`, hidden) shows all states; contrast check passes |
| 3 | Shell and Home | Icon rail, Home screen (static content), empty states, hero art placeholder (gradient) | Home renders at 800x360; phone check OK |
| 4 | Play layout | Full-bleed playfield, gutter HUD, drawer, pad row hidden with kit, count-in, disconnect card | Playfield share >= 90%; timing path unchanged; phone check OK |
| 5 | Highway renderer | Perspective lanes (Canvas 2D), glow sprites, Flat toggle, Reduced effects, judgement words | p95 frame time under budget; no banned APIs; phone and kit-view check OK |
| 6 | Kit view and Results | Restyle kit view with tokens and sprites; new Results with stars and forgiving practice-run chip | Screens match the bible; checks green |
| 7 | First-run journey | 5-step stepper reusing the Learn wizard and calibration, first groove with demo-rock | Fresh install reaches first groove without help (owner test) |
| 8 | Songs and Song start | Songs grid, tier chips from chart stats, song-goals thresholds tuned on the owner's benchmark songs (user-imported only), simplified Song start | Import and play still work; tests added for tier logic |
| 9 | Progress | Streak (forgiving), stars, bests, last sessions; storage stays local | Backup/restore includes it; tests added |
| 10 | Polish and switch | Assets, PWA icons, a11y pass, perf pass, docs, flip the default to Stage Lights; open a pull request to main (merge only on the owner's word) | Owner approves on the phone; classic is reachable via tag `rock-v1-m5` |

Out of scope for this redesign (stay in master-plan M9-M10): the curriculum and the chart generator; the Progress screen only gets the slots.

### 13. Claude Code master phase prompt

Paste this unchanged every session. Only the first line changes.

```
Previous phase result: <<OK / what failed / "not tested yet, continue" / "this is the first session">>. <<Any decisions, e.g. "merge nothing", "phase 4 failed: describe">>

You are working in the repo nobody174/drum-bass on the branch `redesign`. Never push to main and never merge unless I explicitly ask. If the tag `rock-v1-m5` does not exist, create it on the current main commit and push the tag before doing anything else, then switch to (or create) the branch `redesign`.

Read CLAUDE.md, SPEC.md, docs/master-plan.md and the whole of docs/reviews/2026-12-drum-bass-redesign.md. That document is the design bible and the phase plan (Direction A, Stage Lights, Highway lanes by default with a Flat toggle). Also read docs/reviews/progress.md if it exists, and look at the newest screenshots in docs/img/redesign/.

Pick the phase: the lowest numbered phase in section 12 of the design doc that docs/reviews/progress.md does not mark as done. If progress.md does not exist, create it and start with phase 0. Do that phase only. If the previous phase is marked "waiting for real-world test" and I have not told you the result on the first line of this prompt, ask me for it first and stop.

Hard rules:
- All colours, fonts, spacing, radii and motion durations come from the design tokens (section 8.1); no literal values in components.
- In Play there is no orange or red UI. MISS is neutral grey with a cross shape, never red text.
- Never use shadowBlur, and never create gradients inside a per-frame function, in src/render/. Pre-render glow as sprites. Animate only transform and opacity. No looping animations outside the playfield, no full-screen flashes.
- Do not change timing logic: the audio clock stays the single source of truth; judge, transport, latency calibration, MIDI input and tests stay behaviourally identical. No existing test may be removed or weakened.
- Must keep: Rock identity (type, colours), per-drum colour with shape and label, kit view and lanes, wait mode, A-B loop, speed with pitch kept, hide pieces, Clone Hero and MIDI import, offline use, backup and restore, English-only UI, private-only rules (no backend, accounts or telemetry), the virtual input, and a way back to the classic look until I approve.
- Minimum sizes: touch targets 48 px (56 px for Start and Continue); text 16 px in Play and 14 px elsewhere; contrast 4.5 for text.
- Only open-licence fonts and our own or generated art; commit licences. No copyrighted audio, charts, band logos or kit photos in the repo.
- All code and comments in English. No personal data or local paths in the repo.

Before coding: list the files you will touch and your plan in 5 to 10 bullets, and name anything in the design doc that you found to be wrong after reading the code.

Work: add or update tests for everything you change. Run `npm run build`, `npm test` and the layout/overflow/perf check script (created in phase 0; run `npm run check:ui` or the command documented in docs/reviews/baseline.md). Compare check findings with the previous phase: no new findings allowed. Everything green before committing.

After coding: add the phase's real-world checks to docs/reviews/open-tests.md; update the changelog, the backlog and docs/reviews/progress.md, marking the phase "waiting for real-world test". Commit in logical steps and push to the `redesign` branch only. Do not release, merge to main or change the version unless I ask. Deploy the build to the preview location (the separate preview path from phase 0) and tell me the URL. Finish with a short TL;DR and the list of screenshots you need from my phone. Write detailed notes to docs/ as .md files, not to chat.

For the reviewer: end with the phase number, first and last commit hash, test counts (passed/failed), check findings before and after, playfield share and frame-time numbers where relevant, and anything you could not check.
```

### Reviewer prompt (chat, after every phase)

```
Here is the report from phase <<N>> of drum-bass:
<<PASTE THE CLAUDE CODE REPORT>>

Screenshots (if any) are attached.

Act as the QA lead and creative director from docs/reviews/2026-12-drum-bass-redesign.md (branch redesign). Do not trust the report:
1. Pull the repo and verify: commits exist, tests and checks give the same numbers, nothing outside the phase's scope changed, hard rules kept (tokens only, no banned APIs in src/render, no timing logic changes).
2. Look at the screenshots against the design bible: what works, what is wrong, what is planned for a later phase.
3. Name the riskiest thing in this phase and exactly how I should test it on the phone or with the real kit.
4. Verdict: go / fix first.
5. Give me the complete next prompt (the master phase prompt) with my test result on the first line, ready to paste.
Keep it short; structured with headers.
```

### Open risks

- The perspective highway is a new renderer: phase 5 is the riskiest for smoothness. Mitigation: the frame-time check, sprite glow, and the Flat toggle as a fallback.
- The real-kit test (M6) can change MIDI mappings, latency defaults and the first-run journey (phases 4 and 7). Run it before phase 7 if possible.
- The look is built from the current theme and the Part 2 directions, since no other band references exist: confirm on the phone after phase 4.
- Song tiers from chart stats are a heuristic; thresholds are tuned on the owner's benchmark songs once he has imported them.
