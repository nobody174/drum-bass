import { describe, expect, it } from "vitest";
import { JUDGE_COLOR, JUDGE_TEXT } from "./judgeStyle";

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const lum = ([r, g, b]: [number, number, number]) => {
  const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a: string, b: string) => {
  const [l1, l2] = [lum(rgb(a)), lum(rgb(b))].sort((x, y) => y - x);
  return (l1! + 0.05) / (l2! + 0.05);
};

describe("judgement style", () => {
  it("has no red or orange anywhere (kick is orange, snare is red)", () => {
    for (const [kind, hex] of Object.entries(JUDGE_COLOR)) {
      const [r, g, b] = rgb(hex);
      const redOrOrange = r > g + 50 && r > b + 50;
      expect(redOrOrange, kind).toBe(false);
    }
  });
  it("MISS is neutral grey with a cross shape", () => {
    const [r, g, b] = rgb(JUDGE_COLOR.miss);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(24);
    expect(JUDGE_TEXT.miss).toContain("\u00d7");
    expect(JUDGE_TEXT.miss).toContain("MISS");
  });
  it("every judgement colour reads on the stage background (4.5:1)", () => {
    for (const hex of Object.values(JUDGE_COLOR)) expect(contrast(hex, "#0b0b10")).toBeGreaterThanOrEqual(4.5);
  });
});
