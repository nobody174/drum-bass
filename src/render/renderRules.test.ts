import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Perf rules for the playfield (design 8.8): no shadowBlur and no gradient objects in the renderers; glow comes from
 * pre-rendered sprites. kitView.ts is still on the old drawing until Block C (phase 6) and is listed in the backlog.
 */
const DIR = path.resolve(__dirname);
const PENDING = new Set(["kitView.ts"]);
const BANNED = /shadowBlur|createRadialGradient|createLinearGradient|createConicGradient|\bfilter\s*=/;

describe("render perf rules", () => {
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));

  it("finds the renderers", () => {
    expect(files).toContain("lanes.ts");
    expect(files).toContain("sprites.ts");
  });

  for (const f of files) {
    if (PENDING.has(f)) continue;
    it(`${f} uses no shadowBlur, gradients or canvas filters`, () => {
      const text = fs.readFileSync(path.join(DIR, f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(BANNED.exec(text)?.[0] ?? null).toBeNull();
    });
  }

  it("the lanes renderer draws its static parts once per layout, not per frame", () => {
    const text = fs.readFileSync(path.join(DIR, "lanes.ts"), "utf8");
    const frameBody = text.slice(text.indexOf("function frame("), text.indexOf("const ro ="));
    // Per frame: no sprite or layer building, no text drawing except the count-in digit.
    expect(frameBody).not.toMatch(/buildLayer|buildSprites|noteSprite|glowSprite|judgeSprite|createElement/);
    expect((frameBody.match(/fillText|strokeText/g) ?? []).length).toBe(1);
  });
});
