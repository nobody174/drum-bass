import { describe, expect, it } from "vitest";
import { LABEL_FIT_MIN, fitLabel, fitLabelSize, labelCandidates, labelRoom } from "./labelFit";

describe("piece labels fit inside their piece", () => {
  it("keeps the preferred size when the text fits", () => {
    expect(fitLabelSize(16, 30, 40)).toBe(16);
  });
  it("shrinks a label that is wider than its piece so it fits (KICK on a small pedal)", () => {
    const room = labelRoom(true, 19); // the phone's kick box: 38 px wide
    const px = fitLabelSize(16, 40, room);
    expect(px).toBeLessThan(16);
    expect((40 * px) / 16).toBeLessThanOrEqual(room); // the text at the new size fits
  });
  it("never goes below the minimum", () => {
    expect(fitLabelSize(16, 400, 10)).toBe(LABEL_FIT_MIN);
  });
  it("leaves air inside the rim of a pedal box and a round piece", () => {
    expect(labelRoom(true, 19)).toBeLessThan(38 - 6);
    expect(labelRoom(false, 30)).toBeLessThan(60);
  });
});

describe("fitLabel: never clipped", () => {
  const width = (t: string) => t.length * 10; // 10 px per letter at 16 px
  it("falls back to the first letter when the full label cannot fit at the minimum size", () => {
    expect(fitLabel(labelCandidates("KICK"), width, 16, 40)).toEqual({ text: "KICK", px: 16 });
    expect(fitLabel(labelCandidates("KICK"), width, 16, 20)).toEqual({ text: "K", px: 16 });
  });
  it("draws no label when even one letter does not fit", () => {
    expect(fitLabel(labelCandidates("KICK"), width, 16, 5)).toBeNull();
  });
});
