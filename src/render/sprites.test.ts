import { describe, expect, it } from "vitest";
import { fitJudgement, judgeLayout, type Sprite } from "./sprites";

const fake = (w: number, h: number): Sprite => ({ canvas: {} as HTMLCanvasElement, w, h });

describe("judgement sprite fitting", () => {
  // A word sprite at 36 px: about 120 x 49; its shape-only sprite is 49 x 49.
  const word = fake(120, 49);
  const icon = fake(49, 49);

  it("keeps the word at full size when it fits", () => {
    expect(fitJudgement(word, icon, 200, 60, 36, 16)).toEqual({ sprite: word, scale: 1 });
  });

  it("shrinks the word to the room (width or height, whichever is tighter)", () => {
    const byWidth = fitJudgement(word, icon, 90, 60, 36, 16);
    expect(byWidth.sprite).toBe(word);
    expect(byWidth.scale).toBeCloseTo(0.75, 9);
    const byHeight = fitJudgement(word, icon, 200, 34, 36, 16);
    expect(byHeight.sprite).toBe(word);
    expect(byHeight.scale).toBeCloseTo(34 / 49, 9);
  });

  it("never draws the word under the readable minimum: it falls back to the shape alone", () => {
    // 50 px of room would put the word at 15 px.
    const r = fitJudgement(word, icon, 50, 60, 36, 16);
    expect(r.sprite).toBe(icon);
    expect(r.sprite.w * r.scale).toBeLessThanOrEqual(50);
  });

  it("the fitted sprite never exceeds its room, so neighbours never overlap", () => {
    for (const room of [20, 40, 60, 80, 100, 140, 200]) {
      const r = fitJudgement(word, icon, room, 40, 36, 16);
      expect(r.sprite.w * r.scale).toBeLessThanOrEqual(room + 1e-9);
      expect(r.sprite.h * r.scale).toBeLessThanOrEqual(40 + 1e-9);
    }
  });

  it("judgeLayout with no word is a square-ish icon box", () => {
    const L = judgeLayout(36, 0);
    expect(L.icon).toBeGreaterThan(0);
    expect(L.w).toBeLessThan(L.h + 1);
  });
});
