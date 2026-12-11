import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Perf rules for the playfield (design 8.8): no shadowBlur and no gradient objects in the renderers; glow comes from
 * pre-rendered sprites. The kit editor's stage drawing (ui/kit/draw.ts) follows the same rules.
 */
const DIR = path.resolve(__dirname);
const EXTRA = [path.resolve(__dirname, "../ui/kit/draw.ts")];
const BANNED = /shadowBlur|createRadialGradient|createLinearGradient|createConicGradient|\bfilter\s*=/;

const frameBodyOf = (file: string): string => {
  const text = fs.readFileSync(path.join(DIR, file), "utf8");
  return text.slice(text.indexOf("function frame("), text.indexOf("const ro ="));
};

describe("render perf rules", () => {
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));

  it("finds the renderers", () => {
    expect(files).toContain("lanes.ts");
    expect(files).toContain("kitView.ts");
    expect(files).toContain("sprites.ts");
  });

  for (const file of [...files.map((f) => path.join(DIR, f)), ...EXTRA]) {
    it(`${path.basename(file)} uses no shadowBlur, gradients or canvas filters`, () => {
      const text = fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(BANNED.exec(text)?.[0] ?? null).toBeNull();
    });
  }

  it("the lanes renderer draws its static parts once per layout, not per frame", () => {
    const frameBody = frameBodyOf("lanes.ts");
    // Per frame: no sprite or layer building, no text drawing except the count-in digit.
    expect(frameBody).not.toMatch(/buildLayer|buildSprites|noteSprite|glowSprite|judgeSprite|iconSprite|rampSprite|createElement/);
    expect((frameBody.match(/fillText|strokeText/g) ?? []).length).toBe(1);
  });

  it("the kit view draws its static parts and sprites once per layout, not per frame", () => {
    const frameBody = frameBodyOf("kitView.ts");
    expect(frameBody).not.toMatch(/paintStatic|buildSprites|haloSprite|judgeSprite|iconSprite|createElement/);
    // Per frame the only text is the count-in digit; judgement words are sprites.
    expect((frameBody.match(/fillText|strokeText/g) ?? []).length).toBe(1);
  });

  it("both renderers fit one judgement sprite per lane or piece", () => {
    for (const f of ["lanes.ts", "kitView.ts"]) {
      const frameBody = frameBodyOf(f);
      expect(frameBody, f).toMatch(/fitJudgement\(/);
      expect(frameBody, f).toMatch(/judgeKind\[/);
    }
  });

  it("a miss never flashes its lane or piece (no lighter block behind the MISS word)", () => {
    for (const f of ["lanes.ts", "kitView.ts"]) {
      const text = fs.readFileSync(path.join(DIR, f), "utf8");
      const judgement = text.slice(text.indexOf("judgement(lane, kind)"));
      expect(judgement, f).toMatch(/if \(kind !== "miss"\)/);
    }
  });
});
