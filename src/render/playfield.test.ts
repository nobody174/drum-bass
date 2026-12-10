import { describe, expect, it } from "vitest";
import { laneBox } from "./playfield";

describe("laneBox", () => {
  it("centres the lanes and keeps both gutters free", () => {
    for (const n of [1, 4, 6, 8, 12]) {
      const { x0, laneW } = laneBox(800, n, 120);
      expect(x0).toBeGreaterThanOrEqual(120 - 1e-6);
      expect(x0 + laneW * n).toBeLessThanOrEqual(800 - 120 + 1e-6);
      expect(x0).toBeCloseTo(800 - (x0 + laneW * n), 6);
    }
  });
  it("caps the lane width and survives a tiny canvas", () => {
    expect(laneBox(800, 2, 120).laneW).toBe(150);
    expect(laneBox(100, 8, 120).laneW).toBeGreaterThan(0);
    expect(laneBox(800, 0, 120).laneW).toBeGreaterThan(0);
  });
});
