import { describe, expect, it } from "vitest";
import type { JudgeSummary } from "../../game/judge";
import { STAR_THREE, STAR_TWO, TENDENCY_TIP_MS, headlineFor, hitNotes, noHitsFor, noHitsText, recordsRun, showGrade, starsFor, tipFor } from "./resultsModel";

function summary(p: Partial<JudgeSummary> = {}): JudgeSummary {
  return {
    mode: "play", total: 20, waited: 0, perfect: 10, good: 5, ok: 3, miss: 2, stray: 0, maxCombo: 9,
    accuracy: 80, grade: "B", score: 1500, meanDeltaMs: 0,
    histogram: { min: -120, max: 120, bins: new Array(12).fill(0) },
    perPiece: [],
    ...p,
  };
}

describe("results stars", () => {
  it("no stars until 8 notes are resolved", () => {
    expect(starsFor(summary({ perfect: 0, good: 0, ok: 0, miss: 0, accuracy: 0 }))).toBe(0);
    expect(starsFor(summary({ perfect: 7, good: 0, ok: 0, miss: 0, accuracy: 100 }))).toBe(0);
  });

  it("forgiving: any run of 8+ notes with a hit earns at least one star, even at a very low accuracy", () => {
    expect(starsFor(summary({ perfect: 0, good: 0, ok: 1, miss: 40, accuracy: 1.2 }))).toBe(1);
  });

  it("a run without a single hit earns no star (owner review: zero hits said \"Good start!\")", () => {
    expect(starsFor(summary({ perfect: 0, good: 0, ok: 0, miss: 8, accuracy: 0 }))).toBe(0);
    expect(starsFor(summary({ perfect: 0, good: 0, ok: 0, miss: 256, stray: 12, accuracy: 0 }))).toBe(0);
  });

  it("two and three stars at the thresholds", () => {
    expect(starsFor(summary({ accuracy: STAR_TWO - 0.1 }))).toBe(1);
    expect(starsFor(summary({ accuracy: STAR_TWO }))).toBe(2);
    expect(starsFor(summary({ accuracy: STAR_THREE }))).toBe(3);
    expect(starsFor(summary({ accuracy: 100 }))).toBe(3);
  });

  it("headlines are encouraging and tell a short run from an empty one", () => {
    expect(headlineFor(0, 0)).toBe("No notes played");
    expect(headlineFor(0, 3)).toBe("Short run");
    expect(headlineFor(1, 20)).toMatch(/keep going/i);
    expect(headlineFor(3, 20)).toMatch(/great/i);
  });
});

describe("results grade letter", () => {
  it("shows for a normal run of 8+ notes", () => {
    expect(showGrade(summary(), { ranked: true, practice: false })).toBe(true);
  });
  it("never shows for a practice run (no big F for a practice pass)", () => {
    expect(showGrade(summary({ grade: "F", accuracy: 10 }), { ranked: true, practice: true })).toBe(false);
  });
  it("never shows for an unranked (click-only) run or a short run", () => {
    expect(showGrade(summary(), { ranked: false, practice: false })).toBe(false);
    expect(showGrade(summary({ perfect: 3, good: 0, ok: 0, miss: 1 }), { ranked: true, practice: false })).toBe(false);
  });
});

describe("results without hits", () => {
  const none = summary({ perfect: 0, good: 0, ok: 0, miss: 256, stray: 0, accuracy: 0, grade: "F", score: 0 });
  it("tells no input at all from hits on the wrong pads", () => {
    expect(noHitsFor(none)).toBe("none");
    expect(noHitsFor({ ...none, stray: 5 })).toBe("stray");
  });
  it("is not a no-hits run when something was hit, or when no note was due yet", () => {
    expect(noHitsFor(summary())).toBeNull();
    expect(noHitsFor(summary({ perfect: 0, good: 0, ok: 1, miss: 30 }))).toBeNull();
    expect(noHitsFor(summary({ perfect: 0, good: 0, ok: 0, miss: 0, stray: 3 }))).toBeNull();
  });
  it("asks whether the kit is connected, and shows no grade letter", () => {
    const t = noHitsText("none");
    expect(t.head).toBe("No hits detected");
    expect(t.body).toMatch(/^Is the kit connected?/);
    expect(noHitsText("stray").body).toMatch(/Kit/);
    expect(showGrade(none, { ranked: true, practice: false })).toBe(false);
    expect(hitNotes(none)).toBe(0);
  });
});

describe("which runs go into Progress", () => {
  const sum = (p: Partial<Record<"perfect" | "good" | "ok" | "miss" | "stray", number>>) => ({ perfect: 0, good: 0, ok: 0, miss: 0, stray: 0, ...p });
  it("records a played run, never a preview, an empty run or a run without hits", () => {
    expect(recordsRun(sum({ good: 1, miss: 9 }))).toBe(true);
    expect(recordsRun(sum({ good: 1 }), true)).toBe(false);
    expect(recordsRun(sum({}))).toBe(false);
    expect(recordsRun(sum({ miss: 40 }))).toBe(false);
    expect(recordsRun(sum({ miss: 40, stray: 12 }))).toBe(false);
  });
});

describe("results tip", () => {
  const piece = (piece: "snare" | "kick" | "hihat", total: number, accuracy: number) =>
    ({ piece, hits: 0, total, accuracy, meanDeltaMs: 0, stats: { perfect: 0, good: 0, ok: 0, miss: 0, stray: 0, waited: 0, sumDelta: 0, timed: 0 } }) as unknown as JudgeSummary["perPiece"][number];

  it("names the weakest piece with enough notes", () => {
    const s = summary({ perPiece: [piece("kick", 10, 50), piece("snare", 10, 40), piece("hihat", 2, 0)] });
    expect(tipFor(s, { practice: false })).toMatch(/snare/i);
  });

  it("talks about early or late playing", () => {
    expect(tipFor(summary({ meanDeltaMs: -TENDENCY_TIP_MS }), { practice: false })).toMatch(/early/);
    expect(tipFor(summary({ meanDeltaMs: TENDENCY_TIP_MS }), { practice: false })).toMatch(/late/);
  });

  it("has a tip for wait mode, empty runs and very good runs", () => {
    expect(tipFor(summary({ mode: "wait" }), { practice: true })).toMatch(/wait mode/i);
    expect(tipFor(summary({ perfect: 0, good: 0, ok: 0, miss: 0 }), { practice: false })).toMatch(/demo/i);
    expect(tipFor(summary({ accuracy: 95 }), { practice: false })).toMatch(/faster|harder/);
    expect(tipFor(summary({ accuracy: 95 }), { practice: true })).toMatch(/full speed/);
  });

  it("is always one short sentence or two, never empty", () => {
    for (const s of [summary(), summary({ accuracy: 50 }), summary({ miss: 0 })]) {
      const t = tipFor(s, { practice: false });
      expect(t.length).toBeGreaterThan(10);
      expect(t.length).toBeLessThan(140);
    }
  });
});
