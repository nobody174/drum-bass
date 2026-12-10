import { describe, expect, it } from "vitest";
import { GRADE_MIN_NOTES, gradeSoFar } from "./hudModel";

const sm = (perfect: number, good: number, ok: number, miss: number, grade = "F") => ({ perfect, good, ok, miss, grade });

describe("grade so far", () => {
  it("is hidden until 8 notes are resolved (one early miss is not an F)", () => {
    expect(GRADE_MIN_NOTES).toBe(8);
    expect(gradeSoFar(sm(0, 0, 0, 0))).toBeNull();
    expect(gradeSoFar(sm(0, 0, 0, 1))).toBeNull();
    expect(gradeSoFar(sm(3, 2, 1, 1))).toBeNull();
  });
  it("shows from the 8th resolved note on, counting misses too", () => {
    expect(gradeSoFar(sm(3, 2, 1, 2, "B"))).toBe("B");
    expect(gradeSoFar(sm(0, 0, 0, 8))).toBe("F");
    expect(gradeSoFar(sm(40, 0, 0, 0, "S"))).toBe("S");
  });
});
