import { describe, expect, it } from "vitest";
import { isEditorSong } from "../groove/buildSong";
import { emptyProgress, mergeProgress, parseProgress, recordRun, type RunRecord } from "../progress/progress";
import { LESSONS, findExercise, lessonRows, lessonSong, lessonSongId, lessonState, passesOf } from "./lessons";
import { patternGrid, rowSteps } from "./pattern";

const ids = LESSONS.flatMap((l) => l.exercises.map((e) => lessonSongId(l, e)));
const runOf = (songId: string, over: Partial<RunRecord> = {}): RunRecord => ({ at: 1_700_000_000_000, songId, title: "t", difficulty: "medium", score: 500, accuracy: 95, grade: "A", stars: 2, practice: false, ...over });

describe("the lesson generator", () => {
  it("reads a bar row as sixteenth steps", () => {
    expect(rowSteps("x... .x.. ..x. ...x")).toEqual([0, 5, 10, 15]);
    expect(() => rowSteps("x...")).toThrow();
    expect(() => rowSteps("o... .... .... ....")).toThrow();
  });

  it("lays the bars out in the order of the form", () => {
    const g = patternGrid({ bpm: 80, form: "AB A", bars: { A: { kick: "x... .... .... ...." }, B: { snare: ".... x... .... ...." } } });
    expect(g).toMatchObject({ bpm: 80, bars: 3, beatsPerBar: 4, cells: { kick: [0, 32], snare: [20] } });
    expect(() => patternGrid({ bpm: 80, form: "AC", bars: { A: { kick: "x... .... .... ...." } } })).toThrow(/"C"/);
  });
});

describe("the lesson ladder", () => {
  it("has twelve lessons with unique, buildable exercises on the real kit's pieces", () => {
    expect(LESSONS).toHaveLength(12);
    expect(new Set(ids).size).toBe(ids.length);
    const kit = ["kick", "snare", "hihat", "tom1", "tom2", "tom3", "crash1", "ride"];
    for (const id of ids) {
      const song = lessonSong(id, emptyProgress())!;
      expect(isEditorSong(song), id).toBe(true);
      expect(song.audio).toEqual([]);
      const notes = song.notesByDifficulty.medium!;
      expect(notes.length, id).toBeGreaterThan(0);
      expect(notes.every((n) => kit.includes(n.piece)), id).toBe(true);
      expect(song.title.length).toBeLessThanOrEqual(60);
      expect(findExercise(id)).not.toBeNull();
    }
    expect(lessonSong("lesson:99z", emptyProgress())).toBeNull();
  });

  it("the first groove is kick on 1 and 3, snare on 2 and 4, hi-hat eighths", () => {
    const g = patternGrid(findExercise("lesson:05b")!.exercise);
    expect(g.cells.kick!.slice(0, 2)).toEqual([0, 8]);
    expect(g.cells.snare!.slice(0, 2)).toEqual([4, 12]);
    expect(g.cells.hihat!.slice(0, 8)).toEqual([0, 2, 4, 6, 8, 10, 12, 14]);
  });

  it("is comfortable after two clean runs of every exercise; practice runs and weak runs do not count", () => {
    const lesson = LESSONS[0]!;
    const [a, b] = lesson.exercises.map((e) => lessonSongId(lesson, e)) as [string, string];
    let p = emptyProgress();
    expect(lessonState(lesson, p)).toBe("new");
    p = recordRun(p, runOf(a, { practice: true }));
    p = recordRun(p, runOf(a, { accuracy: 89.9 }));
    expect(passesOf(p, a)).toBe(0);
    expect(p.passes).toBeUndefined();
    expect(lessonState(lesson, p)).toBe("practicing");
    for (const id of [a, a, b]) p = recordRun(p, runOf(id));
    expect(lessonState(lesson, p)).toBe("practicing");
    p = recordRun(p, runOf(b));
    expect(lessonState(lesson, p)).toBe("comfortable");
    // Survives storage and backup, and adding the same backup twice does not count runs again.
    expect(parseProgress(JSON.parse(JSON.stringify(p))).passes).toEqual(p.passes);
    expect(mergeProgress(p, p).passes).toEqual(p.passes);
    expect(passesOf(recordRun(emptyProgress(), runOf("some-song")), "some-song")).toBe(0);
  });

  it("takes an exercise's best score from its normal runs", () => {
    let p = recordRun(emptyProgress(), runOf("lesson:05b", { score: 700 }));
    p = recordRun(p, runOf("lesson:05b", { score: 900, practice: true }));
    expect(lessonSong("lesson:05b", p)!.bestByDifficulty).toEqual({ medium: 700 });
    for (let i = 0; i < 60; i++) p = recordRun(p, runOf("other", { at: 1_700_000_000_001 + i }));
    expect(lessonSong("lesson:05b", p)!.bestByDifficulty).toEqual({ medium: 700 }); // kept when the run has dropped off
    expect(parseProgress(JSON.parse(JSON.stringify(p))).scores).toEqual(p.scores);
    expect(lessonRows(p).find((r) => r.id === "lesson:05b")!.bestByDifficulty).toEqual({ medium: 700 });
  });
});
