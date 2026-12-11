import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ART, HERO_WIDTHS, applyArt } from "./art";

const PUBLIC = path.resolve(__dirname, "../public");

describe("app art", () => {
  it("every art URL points at a file that exists in public/", () => {
    for (const url of Object.values(ART)) {
      const rel = url.replace(/^.*?art\//, "art/");
      expect(fs.existsSync(path.join(PUBLIC, rel)), rel).toBe(true);
    }
  });

  it("URLs carry the base path and the art folder", () => {
    for (const url of Object.values(ART)) expect(url).toMatch(/^\/.*art\/[a-z0-9-]+\.(webp|svg)$/);
  });

  it("raster art stays within the size budgets (design 8.5: key art 120 KB, texture 40 KB)", () => {
    const kb = (f: string) => fs.statSync(path.join(PUBLIC, "art", f)).size / 1024;
    expect(kb("home-hero.webp")).toBeLessThanOrEqual(120);
    expect(kb("home-hero-800.webp")).toBeLessThanOrEqual(60);
    expect(kb("tex-metal.webp")).toBeLessThanOrEqual(40);
    expect(HERO_WIDTHS.heroSmall).toBeLessThan(HERO_WIDTHS.hero);
  });

  it("no original source image or generator file name is shipped", () => {
    const all = fs.readdirSync(PUBLIC, { recursive: true }).map(String);
    expect(all.filter((f) => /gemini|generated|\.jpe?g$/i.test(f))).toEqual([]);
  });

  it("SVG art has no scripts, external links or text other than the wordmark", () => {
    for (const f of ["icon-sticks.svg", "logo-drumbass.svg", "empty-songs.svg"]) {
      const svg = fs.readFileSync(path.join(PUBLIC, "art", f), "utf8");
      expect(svg, f).not.toMatch(/<script|<foreignObject|xlink:href="http|href="http|@import/i);
      const texts = [...svg.matchAll(/<text[\s\S]*?<\/text>/g)].map((m) => m[0].replace(/<[^>]+>/g, ""));
      expect(texts, f).toEqual(f === "logo-drumbass.svg" ? ["DRUM·BASS"] : []);
    }
  });

  it("the PWA icons and favicon come from the sticks icon", () => {
    const fav = fs.readFileSync(path.join(PUBLIC, "favicon.svg"), "utf8");
    expect(fav).toBe(fs.readFileSync(path.join(PUBLIC, "art", "icon-sticks.svg"), "utf8"));
    for (const f of ["pwa-192x192.png", "pwa-512x512.png", "maskable-512x512.png", "apple-touch-icon.png"]) {
      const b = fs.readFileSync(path.join(PUBLIC, f));
      expect(b.subarray(1, 4).toString(), f).toBe("PNG");
    }
  });

  it("the preview build's icons are the sticks icon on a different badge colour", () => {
    const dir = path.resolve(PUBLIC, "..", "assets", "preview-icons");
    const icon = fs.readFileSync(path.join(PUBLIC, "art", "icon-sticks.svg"), "utf8");
    const fav = fs.readFileSync(path.join(dir, "preview-favicon.svg"), "utf8");
    expect(fav).not.toBe(icon);
    // Same drawing, only the badge fill differs.
    const strip = (s: string) => s.replace(/<rect[^>]*>/, "");
    expect(strip(fav)).toBe(strip(icon));
    for (const f of ["preview-pwa-192x192.png", "preview-pwa-512x512.png", "preview-maskable-512x512.png", "preview-apple-touch-icon.png"]) {
      expect(fs.readFileSync(path.join(dir, f)).subarray(1, 4).toString(), f).toBe("PNG");
    }
  });

  it("sets the texture variable for stylesheets", () => {
    const el = document.createElement("div");
    applyArt(el);
    expect(el.style.getPropertyValue("--art-metal")).toContain(ART.metal);
  });
});
