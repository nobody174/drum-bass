import { describe, expect, it } from "vitest";
import { isEditorSong } from "../groove/buildSong";
import { emptyProgress, mergeProgress, parseProgress, recordRun, type RunRecord } from "../progress/progress";
import { LESSONS, findExercise, lessonRows, lessonSong, lessonSongId, lessonState, passesOf } from "./lessons";
import { BACKING_TAIL_SEC, backingSamples, wavBytes } from "./backing";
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

describe("the lesson backing", () => {
  it("is long enough, clicks on every beat and never clips", () => {
    const s = backingSamples({ bpm: 120, beatsPerBar: 4, bars: 2 }, 8000); // a beat is 0.5 s
    expect(s.length).toBe((4 + BACKING_TAIL_SEC) * 8000);
    const peak = (from: number, to: number) => s.subarray(from * 8000, to * 8000).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    for (let beat = 0; beat < 8; beat++) expect(peak(beat * 0.5, beat * 0.5 + 0.02), `beat ${beat}`).toBeGreaterThan(0.1);
    expect(peak(0, 6.5)).toBeLessThanOrEqual(1);
    expect(peak(6, 6.5)).toBeLessThan(0.02); // quiet at the end
  });

  it("is written as a 16-bit mono WAV", () => {
    const view = new DataView(wavBytes(new Float32Array([0, 1, -1]), 8000));
    const text = (at: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => view.getUint8(at + i)));
    expect([text(0), text(8), text(36)]).toEqual(["RIFF", "WAVE", "data"]);
    expect([view.getUint16(22, true), view.getUint32(24, true), view.getUint32(40, true), view.getInt16(46, true)]).toEqual([1, 8000, 6, 32767]);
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
      expect(song.audio, id).toMatchObject([{ name: "backing.wav", role: "full" }]);
      expect(song.meta.delayMs).toBe(0); // the synthesized track starts on bar 1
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
