import { describe, expect, it } from "vitest";
import { bandHeight, edgePoints, fitScale, judgeAlpha, labelCover, laneWidthAt, laneX, makeHighway, scaleAt, widthAt, yAtTime } from "./highwayGeometry";
import { laneBox } from "./playfield";
import { PLAYFIELD } from "../tokens";

const base = { width: 800, height: 360, nLanes: 4, gutter: 120, lookahead: 1.6, topPad: 9, bandH: bandHeight(360) };

describe("highway geometry", () => {
  it("flat (ratio 1) matches the flat lanes layout at every height", () => {
    const hw = makeHighway({ ...base, topRatio: 1 });
    const box = laneBox(800, 4, 120);
    for (const y of [hw.topY, 100, hw.hitY, 360]) {
      for (let i = 0; i <= 4; i++) expect(laneX(hw, i, y)).toBeCloseTo(box.x0 + i * box.laneW, 6);
      expect(scaleAt(hw, y)).toBeCloseTo(1, 9);
    }
  });

  it("the far end is topRatio of the hit-line width, and the hit line stays between the gutters", () => {
    const hw = makeHighway({ ...base, topRatio: PLAYFIELD.topRatio });
    expect(widthAt(hw, hw.topY) / widthAt(hw, hw.hitY)).toBeCloseTo(0.62, 6);
    expect(laneX(hw, 0, hw.hitY)).toBeGreaterThanOrEqual(120 - 1e-6);
    expect(laneX(hw, 4, hw.hitY)).toBeLessThanOrEqual(680 + 1e-6);
    // Narrowing is symmetric around the centre.
    expect(laneX(hw, 0, hw.topY) + laneX(hw, 4, hw.topY)).toBeCloseTo(800, 6);
  });

  it("depth is linear in time: equal time gaps are equal y gaps (rhythm reads like flat lanes)", () => {
    const hw = makeHighway({ ...base, topRatio: 0.62 });
    const ys = [0, 0.2, 0.4, 0.6, 0.8].map((dt) => yAtTime(hw, dt));
    const gaps = ys.slice(1).map((y, i) => ys[i]! - y);
    for (const g of gaps) expect(g).toBeCloseTo(gaps[0]!, 9);
    expect(yAtTime(hw, 0)).toBe(hw.hitY);
    expect(yAtTime(hw, hw.lookahead)).toBeCloseTo(hw.topY, 9);
    // Notes that passed the hit line keep moving down.
    expect(yAtTime(hw, -0.1)).toBeGreaterThan(hw.hitY);
  });

  it("notes shrink with distance but never below the top ratio on screen", () => {
    const hw = makeHighway({ ...base, topRatio: 0.62 });
    expect(scaleAt(hw, hw.hitY)).toBeCloseTo(1, 9);
    expect(scaleAt(hw, hw.topY)).toBeCloseTo(0.62, 9);
    expect(laneWidthAt(hw, hw.topY)).toBeLessThan(laneWidthAt(hw, hw.hitY));
  });

  it("drawn lane edges pass through the hit line where notes and the hit line are placed", () => {
    const hw = makeHighway({ ...base, topRatio: 0.62 });
    for (let i = 0; i <= 4; i++) {
      const [far, hit, bottom] = edgePoints(hw, i, 360);
      expect(hit![0]).toBeCloseTo(laneX(hw, i, hw.hitY), 9);
      expect(far![1]).toBe(hw.topY);
      expect(bottom![1]).toBe(360);
      // A straight far-end-to-bottom line would miss the hit-line point for the outer edges (the old bug).
      const straightX = far![0] + ((bottom![0] - far![0]) * (hw.hitY - far![1])) / (bottom![1] - far![1]);
      if (i === 0) expect(Math.abs(straightX - hit![0])).toBeGreaterThan(5);
    }
  });

  it("below the hit line the lanes keep the hit-line width (label band stays out of the gutters)", () => {
    const hw = makeHighway({ ...base, topRatio: 0.62 });
    expect(widthAt(hw, 360)).toBeCloseTo(widthAt(hw, hw.hitY), 9);
    expect(laneX(hw, 0, 360)).toBeGreaterThanOrEqual(120 - 1e-6);
  });

  it("keeps sane values for odd inputs", () => {
    const hw = makeHighway({ ...base, height: 20, nLanes: 0, topRatio: 0, lookahead: 0 });
    expect(hw.nLanes).toBe(1);
    expect(hw.topRatio).toBeGreaterThan(0);
    expect(hw.lookahead).toBeGreaterThan(0);
    expect(hw.hitY).toBeGreaterThan(hw.topY);
    expect(bandHeight(100)).toBe(26);
    expect(bandHeight(360)).toBe(43);
  });

  it("fitScale fits a word into its lane but keeps the readable minimum", () => {
    expect(fitScale(100, 200, 36, 16)).toBe(1);
    expect(fitScale(100, 50, 36, 16)).toBeCloseTo(0.5, 9);
    expect(fitScale(100, 10, 36, 16)).toBeCloseTo(16 / 36, 9);
    expect(fitScale(0, 10, 36, 16)).toBe(1);
  });

  it("judgeAlpha: 60 ms in, hold, 400 ms out", () => {
    expect(judgeAlpha(-1, 60, 300, 400)).toBe(0);
    expect(judgeAlpha(30, 60, 300, 400)).toBeCloseTo(0.5, 9);
    expect(judgeAlpha(200, 60, 300, 400)).toBe(1);
    expect(judgeAlpha(500, 60, 300, 400)).toBeCloseTo(0.5, 9);
    expect(judgeAlpha(700, 60, 300, 400)).toBe(0);
    expect(judgeAlpha(10, 0, 300, 400)).toBe(1);
  });
});

describe("label cover (a label and its judgement word never show together)", () => {
  const IN = 60, HOLD = 300, OUT = 400, BACK = 150;
  it("covers at once, stays opaque until the word has fully faded, then uncovers the label", () => {
    expect(labelCover(-1, HOLD, OUT, BACK)).toBe(0);
    expect(labelCover(0, HOLD, OUT, BACK)).toBe(1);
    expect(labelCover(HOLD + OUT - 1, HOLD, OUT, BACK)).toBe(1);
    expect(labelCover(HOLD + OUT, HOLD, OUT, BACK)).toBe(1);
    expect(labelCover(HOLD + OUT + BACK / 2, HOLD, OUT, BACK)).toBeCloseTo(0.5, 9);
    expect(labelCover(HOLD + OUT + BACK, HOLD, OUT, BACK)).toBe(0);
  });
  it("is fully opaque whenever the word is visible at all (fade-in included)", () => {
    for (let age = 0; age < HOLD + OUT + BACK; age += 3) {
      if (judgeAlpha(age, IN, HOLD, OUT) > 0) expect(labelCover(age, HOLD, OUT, BACK)).toBe(1);
    }
  });
});
