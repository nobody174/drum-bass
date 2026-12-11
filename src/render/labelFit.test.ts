import { describe, expect, it } from "vitest";
import { LABEL_FIT_MIN, fitLabelSize, labelRoom } from "./labelFit";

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
