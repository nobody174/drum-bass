import { beforeEach, describe, expect, it } from "vitest";
import {
  MAX_RUNS, PROGRESS_KEY, bestGrade, bestKey, dayBefore, dayOf, emptyProgress, loadProgress, mergeProgress, parseProgress,
  bestRows, recentDays, recordRun, remapProgress, runDateLabel, saveProgress, streak, totalStars, weekdayLetter, type RunRecord,
} from "./progress";

const at = (day: string, h = 18) => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d, h).getTime();
};
const run = (p: Partial<RunRecord> = {}): RunRecord => ({
  at: at("2026-12-10"), songId: "s1", title: "Song", difficulty: "easy", score: 1000, accuracy: 80, grade: "B", stars: 2, practice: false, ...p,
});

describe("review fixes", () => {
  it("rejects impossible dates in stored days", () => {
    const p = parseProgress({ days: ["2026-12-10", "2026-13-45", "2026-02-30", "2024-02-29", "0000-00-00"] });
    expect(p.days).toEqual(["2024-02-29", "2026-12-10"]);
  });

  it("keeps the newest runs even when the stored list is out of order", () => {
    const runs = Array.from({ length: MAX_RUNS + 10 }, (_, i) => run({ at: at("2026-12-10") + i * 1000 }));
    const p = parseProgress({ runs }); // oldest first: the newest ten sit past the cut-off
    expect(p.runs).toHaveLength(MAX_RUNS);
    expect(p.runs[0]!.at).toBe(runs[runs.length - 1]!.at);
  });

  it("remapProgress moves runs and bests to new song ids and keeps the better best on a clash", () => {
    let p = recordRun(emptyProgress(), run({ songId: "a", stars: 1, grade: "D", accuracy: 60 }));
    p = recordRun(p, run({ songId: "b", stars: 3, grade: "A", accuracy: 95 }));
    const out = remapProgress(p, new Map([["a", "b"], ["b", "c"]]));
    expect(out.runs.map((r) => r.songId).sort()).toEqual(["b", "c"]);
    expect(out.best[bestKey("c", "easy")]!.grade).toBe("A");
    expect(out.best[bestKey("b", "easy")]!.grade).toBe("D");
    expect(remapProgress(p, new Map())).toBe(p);
    const clash = remapProgress(p, new Map([["a", "b"]]));
    expect(Object.keys(clash.best)).toEqual([bestKey("b", "easy")]);
    expect(clash.best[bestKey("b", "easy")]!.grade).toBe("A");
  });
});

describe("days and streak", () => {
  it("counts days in a row ending today or yesterday", () => {
    const days = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"];
    expect(streak(days, "2026-12-10")).toBe(4);
    expect(streak(days, "2026-12-11")).toBe(4); // not played yet today: the streak still stands
    expect(streak(days, "2026-12-12")).toBe(0);
    expect(streak([], "2026-12-12")).toBe(0);
  });
  it("crosses months and years", () => {
    expect(dayBefore("2026-01-01")).toBe("2025-12-31");
    expect(dayBefore("2024-03-01")).toBe("2024-02-29");
    expect(streak(["2025-12-31", "2026-01-01"], "2026-01-01")).toBe(2);
  });
  it("gives the last 7 days, oldest first", () => {
    const r = recentDays(["2026-12-05", "2026-12-10"], "2026-12-10");
    expect(r.map((d) => d.day)).toEqual(["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"]);
    expect(r.filter((d) => d.played).map((d) => d.day)).toEqual(["2026-12-05", "2026-12-10"]);
  });
});

describe("recording runs", () => {
  it("keeps the newest runs first, at most MAX_RUNS", () => {
    let p = emptyProgress();
    for (let i = 0; i < MAX_RUNS + 5; i++) p = recordRun(p, run({ at: at("2026-12-10") + i }));
    expect(p.runs).toHaveLength(MAX_RUNS);
    expect(p.runs[0]!.at).toBeGreaterThan(p.runs[1]!.at);
    expect(p.days).toEqual(["2026-12-10"]);
  });
  it("practice runs count as a day played but never as a best", () => {
    const p = recordRun(emptyProgress(), run({ practice: true, stars: 3, grade: null }));
    expect(p.days).toHaveLength(1);
    expect(p.best).toEqual({});
  });
  it("keeps the better best: more stars, then grade, then accuracy", () => {
    let p = recordRun(emptyProgress(), run({ stars: 2, grade: "B", accuracy: 80 }));
    p = recordRun(p, run({ stars: 1, grade: "D", accuracy: 60 }));
    expect(p.best[bestKey("s1", "easy")]).toEqual({ stars: 2, grade: "B", accuracy: 80 });
    p = recordRun(p, run({ stars: 3, grade: "A", accuracy: 92 }));
    expect(p.best[bestKey("s1", "easy")]!.grade).toBe("A");
    p = recordRun(p, run({ difficulty: "hard", stars: 1, grade: "C", accuracy: 66 }));
    expect(totalStars(p)).toBe(4);
    expect(bestGrade(p, "s1")).toBe("A");
    expect(bestGrade(p, "other")).toBeNull();
  });
  it("total stars can skip songs that were deleted", () => {
    let p = recordRun(emptyProgress(), run({ songId: "a", stars: 3 }));
    p = recordRun(p, run({ songId: "b", stars: 2 }));
    expect(totalStars(p, new Set(["a"]))).toBe(3);
  });
});

describe("merge (backup add) and parse (untrusted)", () => {
  it("merges days, runs and bests without duplicates", () => {
    const a = recordRun(emptyProgress(), run({ at: at("2026-12-01"), stars: 1, grade: "D", accuracy: 55 }));
    const b = recordRun(recordRun(emptyProgress(), run({ at: at("2026-12-01"), stars: 1, grade: "D", accuracy: 55 })), run({ at: at("2026-12-03"), stars: 3, grade: "S", accuracy: 99 }));
    const m = mergeProgress(a, b);
    expect(m.days).toEqual(["2026-12-01", "2026-12-03"]);
    expect(m.runs).toHaveLength(2);
    expect(m.best[bestKey("s1", "easy")]!.grade).toBe("S");
  });
  it("drops malformed entries and never throws", () => {
    expect(parseProgress(null)).toEqual(emptyProgress());
    expect(parseProgress("x")).toEqual(emptyProgress());
    const p = parseProgress({
      runs: [run(), { ...run(), difficulty: "insane" }, { ...run(), grade: "Z" }, { ...run(), stars: 7 }, 5],
      days: ["2026-12-10", "nope", "2026-12-10", 3],
      best: { "s1|easy": { stars: 2, grade: "B", accuracy: 80 }, "__proto__": { stars: 1, grade: null, accuracy: 1 }, bad: { stars: 1, grade: null, accuracy: 1 }, "s2|easy": { stars: 9 } },
    });
    expect(p.runs).toHaveLength(1);
    expect(p.days).toEqual(["2026-12-10"]);
    expect(Object.keys(p.best)).toEqual(["s1|easy"]);
  });
});

describe("storage", () => {
  beforeEach(() => localStorage.clear());
  it("round-trips through the drumbass.progress key", () => {
    const p = recordRun(emptyProgress(), run());
    expect(saveProgress(p)).toBe(true);
    expect(localStorage.getItem(PROGRESS_KEY)).not.toBeNull();
    expect(loadProgress()).toEqual(p);
  });
  it("a corrupt value reads as empty", () => {
    localStorage.setItem(PROGRESS_KEY, "{not json");
    expect(loadProgress()).toEqual(emptyProgress());
  });
  it("dayOf uses the local calendar day", () => {
    expect(dayOf(at("2026-12-10", 23))).toBe("2026-12-10");
    expect(dayOf(at("2026-12-10", 0))).toBe("2026-12-10");
  });
});

describe("labels and best rows", () => {
  it("labels run dates", () => {
    expect(runDateLabel(at("2026-12-10"), "2026-12-10")).toBe("Today");
    expect(runDateLabel(at("2026-12-09"), "2026-12-10")).toBe("Yesterday");
    expect(runDateLabel(at("2026-12-01"), "2026-12-10")).toBe("Dec 1");
    expect(runDateLabel(at("2025-11-30"), "2026-12-10")).toBe("Nov 30 2025");
    expect(weekdayLetter("2026-12-10")).toBe("T"); // a Thursday
  });
  it("lists bests per song and difficulty, scores from the song and stars/grade from progress", () => {
    const p = recordRun(emptyProgress(), run({ songId: "a", difficulty: "hard", stars: 3, grade: "A" }));
    const rows = bestRows([
      { id: "a", title: "Beta", bestByDifficulty: { hard: 9000, easy: 100 } },
      { id: "b", title: "Alpha", bestByDifficulty: { medium: 500 } },
      { id: "c", title: "Never played" },
    ], p);
    expect(rows.map((r) => r.title)).toEqual(["Alpha", "Beta"]);
    expect(rows[1]!.bests).toEqual([
      { difficulty: "easy", score: 100, grade: null, stars: 0 },
      { difficulty: "hard", score: 9000, grade: "A", stars: 3 },
    ]);
  });
});
