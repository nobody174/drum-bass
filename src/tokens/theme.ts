import { DEFAULT_THEME, THEME_COLORS, THEME_DRUMS, THEME_NAMES, themeCss, type ColorSet, type DrumToken, type ThemeName } from "./tokens";

/**
 * Theme selection. Stored under a NEW key with the "drumbass." prefix (docs/reviews/storage-rules.md);
 * the preview and the classic app share localStorage, and classic never reads this key.
 */
export const THEME_KEY = "drumbass.theme";
const STYLE_ID = "drumbass-tokens";

let current: ThemeName = DEFAULT_THEME;
const listeners = new Set<(t: ThemeName) => void>();

export const isThemeName = (v: unknown): v is ThemeName => typeof v === "string" && (THEME_NAMES as readonly string[]).includes(v);

export function getStoredTheme(): ThemeName {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return isThemeName(v) ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function getTheme(): ThemeName {
  return current;
}

/** Colours of the active theme, for canvas code. Read once when a renderer is created, not per frame. */
export function colors(): ColorSet {
  return THEME_COLORS[current];
}
export function drumColors(): Record<DrumToken, string> {
  return THEME_DRUMS[current];
}

/** Injects the token stylesheet (once), sets the theme class and the browser theme colour. */
export function applyTheme(theme: ThemeName = getStoredTheme()): ThemeName {
  current = theme;
  if (typeof document === "undefined") return current;
  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = themeCss();
    document.head.appendChild(style);
  }
  const root = document.documentElement;
  for (const t of THEME_NAMES) root.classList.toggle(`theme-${t}`, t === theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLORS[theme].bg);
  listeners.forEach((fn) => fn(theme));
  return current;
}

/** Persists and applies a theme. Canvas renderers pick it up the next time they are created. */
export function setTheme(theme: ThemeName): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* storage unavailable: the theme still applies for this session */
  }
  applyTheme(theme);
}

export function subscribeTheme(fn: (t: ThemeName) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
