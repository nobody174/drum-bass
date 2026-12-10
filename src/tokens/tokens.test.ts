import { describe, expect, it, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { contrastRatio } from "../settings/palette";
import { JUDGE_COLOR } from "../render/judgeStyle";
import {
  DEFAULT_THEME, JUDGE_TOKENS, MOTION, THEME_COLORS, THEME_DRUMS, THEME_NAMES, TOUCH, TYPE_SCALE,
  applyTheme, colors, getTheme, getStoredTheme, setTheme, themeCss, withAlpha, THEME_KEY,
} from "./index";

describe("tokens", () => {
  it("both themes define exactly the same colour tokens and drum tokens", () => {
    const keys = Object.keys(THEME_COLORS.classic).sort();
    expect(Object.keys(THEME_COLORS.stage).sort()).toEqual(keys);
    expect(Object.keys(THEME_DRUMS.stage).sort()).toEqual(Object.keys(THEME_DRUMS.classic).sort());
    for (const t of THEME_NAMES) for (const v of Object.values(THEME_COLORS[t])) expect(v).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("stage is the default (owner decision, phase 3) and classic keeps the old look", () => {
    expect(DEFAULT_THEME).toBe("stage");
    expect(THEME_COLORS.classic.bg).toBe("#0d0d0f");
    expect(THEME_COLORS.classic.accent).toBe("#e5232b");
  });

  it("text reads on every surface in both themes (4.5:1), muted text too", () => {
    for (const t of THEME_NAMES) {
      const c = THEME_COLORS[t];
      for (const surface of [c.bg, c.panel, c["panel-2"], c.nav]) {
        expect(contrastRatio(c.text, surface), `${t} text on ${surface}`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.muted, surface), `${t} muted on ${surface}`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.alive, surface), `${t} alive on ${surface}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrastRatio(c["on-primary"], c.primary), `${t} on-primary`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("judgement colours come from the token module and read on the background", () => {
    expect(JUDGE_COLOR).toEqual(JUDGE_TOKENS);
    for (const t of THEME_NAMES) for (const hex of Object.values(JUDGE_TOKENS)) expect(contrastRatio(hex, THEME_COLORS[t].bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("scales match the design: type, touch, motion", () => {
    expect(TYPE_SCALE).toEqual({ hud: 56, judge: 36, display: 40, title: 26, label: 16, body: 17, small: 14 });
    expect(TOUCH).toEqual({ min: 48, primary: 56 });
    expect(MOTION).toEqual({ press: 90, flash: 120, slide: 220, reveal: 600 });
  });

  it("generates a CSS variable for every token under each theme class", () => {
    const css = themeCss();
    expect(css).toContain(":root.theme-classic");
    expect(css).toContain(":root.theme-stage");
    for (const k of Object.keys(THEME_COLORS.classic)) expect(css).toContain(`--${k}:`);
    for (const k of Object.keys(JUDGE_TOKENS)) expect(css).toContain(`--${k}:`);
    expect(css).toContain("--fs-hud: 56px");
    expect(css).toContain("--dur-press: 90ms");
  });

  it("withAlpha converts #rrggbb and rejects anything else", () => {
    expect(withAlpha("#ff7a1a", 0.5)).toBe("rgba(255,122,26,0.5)");
    expect(() => withAlpha("red", 1)).toThrow();
  });
});

describe("theme switch", () => {
  beforeEach(() => { localStorage.clear(); document.documentElement.className = ""; });

  it("defaults to stage and stores the choice under the drumbass. key", () => {
    expect(getStoredTheme()).toBe("stage");
    expect(THEME_KEY.startsWith("drumbass.")).toBe(true);
    setTheme("classic");
    expect(localStorage.getItem(THEME_KEY)).toBe("classic");
    expect(getTheme()).toBe("classic");
    expect(document.documentElement.classList.contains("theme-classic")).toBe(true);
    expect(document.documentElement.classList.contains("theme-stage")).toBe(false);
    expect(colors().alive).toBe(THEME_COLORS.classic.alive);
  });

  it("ignores a stored value that is not a theme", () => {
    localStorage.setItem(THEME_KEY, "neon");
    expect(applyTheme()).toBe("stage");
    expect(document.documentElement.classList.contains("theme-stage")).toBe(true);
  });
});

/** Guard: colour literals live in the token module only. */
describe("no colour literals outside the tokens", () => {
  const SRC = path.resolve(__dirname, "..");
  // The colour-blind palette is its own validated Okabe-Ito set, not a theme colour.
  const ALLOWED = new Set(["tokens/tokens.ts", "tokens/tokens.test.ts", "settings/palette.ts",
    // Saved kit presets store their own colours; defaults and migrations must keep those exact values.
    "kit/model.ts", "kit/migrate.ts", "storage/backup.ts"]);
  const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p) : /\.(ts|tsx|css)$/.test(e.name) ? [p] : [];
  });
  const rel = (f: string) => path.relative(SRC, f).split(path.sep).join("/");

  it("CSS and render/UI code contain no hex or rgb() colours", () => {
    const bad: string[] = [];
    for (const f of files(SRC)) {
      const r = rel(f);
      if (ALLOWED.has(r) || /\.test\.tsx?$/.test(r)) continue;
      const text = fs.readFileSync(f, "utf8");
      for (const m of text.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![\w-])|\brgba?\(\s*\d/g)) {
        const line = text.slice(0, m.index).split("\n").length;
        bad.push(`${r}:${line} ${m[0]}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
