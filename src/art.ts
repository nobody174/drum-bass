/**
 * App art in public/art/ (made by scripts/build-art.mjs and by hand; see public/art/README.md).
 * URLs carry the build's base path, so the classic and preview builds both find them.
 */
const base = import.meta.env?.BASE_URL ?? "/";

export const ART = {
  hero: `${base}art/home-hero.webp`,
  heroSmall: `${base}art/home-hero-800.webp`,
  metal: `${base}art/tex-metal.webp`,
  sticks: `${base}art/icon-sticks.svg`,
  logo: `${base}art/logo-drumbass.svg`,
  emptySongs: `${base}art/empty-songs.svg`,
} as const;

/** Natural widths of the hero files, for srcset. */
export const HERO_WIDTHS = { hero: 1536, heroSmall: 800 } as const;

/** CSS variables for art used from stylesheets (a url() needs the base path, which CSS cannot know). */
export function applyArt(root: HTMLElement = document.documentElement): void {
  root.style.setProperty("--art-metal", `url("${ART.metal}")`);
}
