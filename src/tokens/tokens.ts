/**
 * Design tokens: the single source of truth for colours, type, spacing, radii and motion.
 *
 * Two themes share one token list:
 *  - "classic": the Rock look the app shipped with (every value is exactly what the CSS used before tokens).
 *  - "stage":   Direction A "Stage Lights" from docs/reviews/2026-12-drum-bass-redesign.md section 8.1.
 *
 * CSS variables are generated from these objects (see themeCss), canvas code reads them through
 * colors() in ./theme, and tests check the values (contrast, completeness). No other file may contain a
 * colour literal (src/tokens/noLiterals.test.ts enforces that).
 */

export type ThemeName = "classic" | "stage";
export const THEME_NAMES: readonly ThemeName[] = ["classic", "stage"];
export const DEFAULT_THEME: ThemeName = "stage";

/** Theme-dependent colours. Key = CSS variable name without the leading "--". */
const CLASSIC = {
  // Core (design 8.1 names)
  bg: "#0d0d0f",
  panel: "#1a1a1e",
  "panel-2": "#24242a",
  line: "#3a3a42",
  text: "#f1efe9",
  muted: "#8d8b94",
  primary: "#ff7a1a",
  "on-primary": "#0d0d0f",
  hot: "#e5232b",
  alive: "#ffb830",
  reward: "#ff7a1a",
  // Legacy names still used by the existing screens
  accent: "#e5232b",
  "accent-2": "#ff7a1a",
  amber: "#ffb830",
  "on-accent": "#ffffff",
  "accent-edge": "#5c0b0f",
  "hot-edge": "#7a1218",
  "pedal-top": "#ff4a3a",
  "pedal-bottom": "#a8151b",
  "danger-text": "#ff8a8a",
  success: "#6fcf7a",
  "success-2": "#4ade80",
  "status-ready": "#4cd964",
  "status-wait": "#ffcc00",
  "status-bad": "#ff4d4d",
  nav: "#131316",
  dock: "#121215",
  track: "#2a2a30",
  rivet: "#8a8a92",
  sunk: "#17171b",
  "sunk-hi": "#1b1b20",
  "handle-edge": "#fff3d0",
  "on-warn": "#1a1100",
  white: "#ffffff",
  black: "#000000",
  // Playfield (canvas)
  "lane-a": "#141417",
  "lane-b": "#101013",
  "hit-line": "#e5232b",
  "spark-hot": "#ffb830",
  combo: "#ffb830",
  "loop-mark": "#ffb830",
  "note-dim": "#777777",
  "ring-edge": "#d8d6d0",
} as const;

export type ColorToken = keyof typeof CLASSIC;
export type ColorSet = Record<ColorToken, string>;

const STAGE: ColorSet = {
  bg: "#0b0b10",
  panel: "#16161d",
  "panel-2": "#20202a",
  line: "#3a3a4a",
  text: "#f3f1ea",
  muted: "#9a98a6",
  primary: "#ff7a1a",
  "on-primary": "#0b0b10",
  hot: "#e5232b",
  alive: "#27e1ff",
  reward: "#ff3fa4",
  accent: "#ff7a1a",
  "accent-2": "#ff7a1a",
  amber: "#ffe066",
  "on-accent": "#0b0b10",
  "accent-edge": "#a34d0b",
  "hot-edge": "#7a1218",
  "pedal-top": "#ff9547",
  "pedal-bottom": "#d9620a",
  "danger-text": "#ff8a8a",
  success: "#7dd87d",
  "success-2": "#7dd87d",
  "status-ready": "#7dd87d",
  "status-wait": "#ffe066",
  "status-bad": "#ff8a8a",
  nav: "#101016",
  dock: "#0f0f15",
  track: "#2a2a38",
  rivet: "#8a8a92",
  sunk: "#121218",
  "sunk-hi": "#16161e",
  "handle-edge": "#fff3d0",
  "on-warn": "#0b0b10",
  white: "#ffffff",
  black: "#000000",
  "lane-a": "#10101a",
  "lane-b": "#0d0d15",
  "hit-line": "#ff3fa4",
  "spark-hot": "#ff3fa4",
  combo: "#ff3fa4",
  "loop-mark": "#27e1ff",
  "note-dim": "#777777",
  "ring-edge": "#d8d6d0",
};

export const THEME_COLORS: Record<ThemeName, ColorSet> = { classic: CLASSIC, stage: STAGE };

/** Per-drum colours (CSS --c-<id>). Shape and label always accompany them. */
export type DrumToken = "kick" | "snare" | "tom1" | "tom2" | "tom3" | "tom4" | "hat" | "crash" | "ride";
export const THEME_DRUMS: Record<ThemeName, Record<DrumToken, string>> = {
  classic: {
    kick: "#ff7a1a", snare: "#ff4b3e", tom1: "#3b82f6", tom2: "#14b8a6", tom3: "#a07bff",
    tom4: "#6366f1", hat: "#f5d90a", crash: "#22d3ee", ride: "#e8f1f5",
  },
  stage: {
    kick: "#ff7a1a", snare: "#ff4b3e", tom1: "#3b9bff", tom2: "#14b8a6", tom3: "#a07bff",
    tom4: "#6f7bff", hat: "#f5d90a", crash: "#27e1ff", ride: "#e8f1f5",
  },
};

/**
 * Judgement colours, the same in both themes. In Play there is no orange or red UI (kick is orange,
 * snare is red), so MISS is neutral grey and always carries a cross (see render/judgeStyle).
 */
export const JUDGE_TOKENS = {
  perfect: "#ffe066",
  good: "#7dd87d",
  ok: "#6ab0ff",
  miss: "#b9b6c4",
  stray: "#8d8b94",
} as const;

/** Type scale in px (design 8.1). */
export const TYPE_SCALE = { hud: 56, judge: 36, display: 40, title: 26, label: 16, body: 17, small: 14 } as const;
/** Spacing scale in px. */
export const SPACE = [4, 8, 12, 16, 24, 32] as const;
/** Radii in px. */
export const RADIUS = { chip: 6, button: 10, card: 10, hero: 14 } as const;
/** Motion durations in ms. Only transform and opacity are ever animated. */
export const MOTION = { press: 90, flash: 120, slide: 220, reveal: 600 } as const;
/** Touch target minimums in px. */
export const TOUCH = { min: 48, primary: 56 } as const;

/** Layout constants in px. */
export const LAYOUT = { rail: 64, cut: 28, gutter: 120, drawer: 320 } as const;

/**
 * Art surfaces (Block D). Percentages are the share of the solid colour over the art:
 * scrimStrong/scrimSoft: dark scrim under the Home hero text; metalVeil: panel colour over the brushed-metal texture
 * (82% veil = the texture shows at 18%). metalTile: CSS size of one texture tile in px.
 */
export const SURFACE = { scrimStrong: 90, scrimSoft: 72, metalVeil: 82, metalTile: 256 } as const;

/**
 * Home hero layout (Block D), in % of the hero width unless noted. heroX: centre of the key art (the kit sits right of
 * the text); heroText: widest text column; scrimFull/scrimSoftAt/scrimEnd: scrim gradient stops; logo: mark sizes in
 * px; emptyArt: max width of the empty-songs art in px.
 */
export const HERO = { heroX: 73, heroText: 48, scrimFull: 50, scrimSoftAt: 58, scrimEnd: 70, logoSm: 32, logoLg: 48, emptyArt: 320 } as const;

/**
 * Playfield (canvas) constants (design 9, screen 3). Sizes in CSS px, times in ms.
 * topRatio: width of the highway's far end relative to the hit line (1 = flat lanes).
 * judgeIn/judgeOut: judgement word fade in and out. glowPerFrame: glow sprites drawn per frame at most.
 */
export const PLAYFIELD = {
  topRatio: 0.62,
  hitLine: 5,
  progress: 5,
  labelMin: 16,
  labelMax: 18,
  judgeMin: 16,
  judgeIn: 60,
  judgeHold: 300,
  judgeOut: 400,
  /** ms for a lane or piece label to fade back in after its judgement word has gone (they never show together). */
  labelBack: 150,
  glowPerFrame: 3,
  /** Kit view: px kept around the kit's outer edges, and the most piece positions may spread sideways (x the 16:9 width). */
  kitMargin: 14,
  kitStretch: 1.5,
  /** Kit view: least px between two pieces (the lit rim and the hit flash stay clear of the neighbour). */
  kitGap: 20,
  /** Kit view: widest ring halo (px) around a piece; the halo sprite is built at this spread. */
  kitHalo: 14,
  /** Kit view: px kept under the lowest piece so its halo and hit flash stay above the pad row (kitMargin + kitHalo). */
  kitBottom: 28,
  nextEdge: 2,
} as const;

export const FONTS = {
  head: '"Bebas Neue", "Oswald", Impact, sans-serif',
  sub: '"Oswald", "Bebas Neue", sans-serif',
  body: '"Inter Variable", Inter, system-ui, sans-serif',
} as const;

const decl = (name: string, value: string) => `--${name}: ${value};`;

/** Declarations that do not depend on the theme. */
export function sharedCss(): string {
  const out: string[] = [];
  for (const [k, v] of Object.entries(JUDGE_TOKENS)) out.push(decl(k, v));
  for (const [k, v] of Object.entries(TYPE_SCALE)) out.push(decl(`fs-${k}`, `${v}px`));
  SPACE.forEach((v, i) => out.push(decl(`sp-${i + 1}`, `${v}px`)));
  for (const [k, v] of Object.entries(RADIUS)) out.push(decl(`r-${k}`, `${v}px`));
  for (const [k, v] of Object.entries(MOTION)) out.push(decl(`dur-${k}`, `${v}ms`));
  out.push(decl("rail", `${LAYOUT.rail}px`), decl("cut", `${LAYOUT.cut}px`), decl("gutter", `${LAYOUT.gutter}px`), decl("drawer", `${LAYOUT.drawer}px`));
  out.push(decl("touch", `${TOUCH.min}px`), decl("touch-primary", `${TOUCH.primary}px`));
  out.push(decl("scrim-strong", `${SURFACE.scrimStrong}%`), decl("scrim-soft", `${SURFACE.scrimSoft}%`));
  out.push(decl("metal-veil", `${SURFACE.metalVeil}%`), decl("metal-tile", `${SURFACE.metalTile}px`));
  out.push(decl("hero-x", `${HERO.heroX}%`), decl("hero-text", `${HERO.heroText}%`));
  out.push(decl("scrim-full", `${HERO.scrimFull}%`), decl("scrim-soft-at", `${HERO.scrimSoftAt}%`), decl("scrim-end", `${HERO.scrimEnd}%`));
  out.push(decl("logo-sm", `${HERO.logoSm}px`), decl("logo-lg", `${HERO.logoLg}px`), decl("empty-art", `${HERO.emptyArt}px`));
  out.push(decl("font-head", FONTS.head), decl("font-sub", FONTS.sub), decl("font-body", FONTS.body));
  return out.join(" ");
}

/** Declarations for one theme (colours and drum colours). */
export function themeDeclarations(theme: ThemeName): string {
  const out: string[] = [];
  for (const [k, v] of Object.entries(THEME_COLORS[theme])) out.push(decl(k, v));
  for (const [k, v] of Object.entries(THEME_DRUMS[theme])) out.push(decl(`c-${k}`, v));
  return out.join(" ");
}

/** Full stylesheet text: shared tokens on :root, colours under each theme class. */
export function themeCss(): string {
  return [
    `:root { ${sharedCss()} }`,
    ...THEME_NAMES.map((t) => `:root.theme-${t} { ${themeDeclarations(t)} }`),
  ].join("\n");
}

/** "#rrggbb" to "rgba(r,g,b,a)". Used by canvas code, computed once per renderer, never per frame. */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`withAlpha expects #rrggbb, got "${hex}"`);
  const n = parseInt(m[1]!, 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
}
