import { describe, expect, it } from "vitest";
import {
  BARS_RANGE, BPM_RANGE, GROOVE_VELOCITY, barSec, gridToNotes, grooveLengthSec, grooveProblems, noteCount,
  notesToGrid, stepSec, stepsOf, totalSteps, type GrooveGrid,
} from "./grid";

/** A 2-bar rock beat: hi-hat 8ths, kick on 1 and 3, snare on 2 and 4. */
function rockBeat(bpm = 100, bars = 2): GrooveGrid {
  const hihat: number[] = [], kick: number[] = [], snare: number[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const o = bar * 16;
    for (let i = 0; i < 16; i += 2) hihat.push(o + i);
    kick.push(o, o + 8);
    snare.push(o + 4, o + 12);
  }
  return { bpm, beatsPerBar: 4, bars, cells: { hihat, kick, snare } };
}

describe("timing helpers", () => {
  it("120 BPM: a 16th lasts 125 ms and a 4/4 bar 2 s", () => {
    expect(stepSec(120)).toBeCloseTo(0.125, 12);
    expect(barSec({ bpm: 120, beatsPerBar: 4 })).toBeCloseTo(2, 12);
    expect(grooveLengthSec({ bpm: 120, beatsPerBar: 4, bars: 3 })).toBeCloseTo(6, 12);
    expect(totalSteps({ bars: 2, beatsPerBar: 4 })).toBe(32);
  });
});

describe("gridToNotes", () => {
  it("places notes on the 16th lattice, sorted by time then piece order, with one velocity", () => {
    const notes = gridToNotes(rockBeat(120, 1));
    expect(notes).toHaveLength(8 + 2 + 2);
    expect(notes.map((n) => n.timeSec)).toEqual([...notes.map((n) => n.timeSec)].sort((a, b) => a - b));
    expect(notes[0]).toMatchObject({ timeSec: 0, piece: "kick", velocity: GROOVE_VELOCITY });
    expect(notes[1]).toMatchObject({ timeSec: 0, piece: "hihat" });
    expect(notes.find((n) => n.piece === "snare")!.timeSec).toBeCloseTo(0.5, 12);
    expect(notes.every((n) => n.source === "editor")).toBe(true);
  });
  it("ignores duplicate, fractional and out-of-range steps", () => {
    const g: GrooveGrid = { bpm: 120, beatsPerBar: 4, bars: 1, cells: { kick: [0, 0, 3.5, -1, 16, 99] } };
    expect(stepsOf(g, "kick")).toEqual([0]);
    expect(gridToNotes(g)).toHaveLength(1);
    expect(noteCount(g)).toBe(1);
  });
});

describe("notesToGrid", () => {
  it("round-trips a groove at many tempos, bar counts and beat counts", () => {
    for (const bpm of [40, 61, 90, 97, 120, 133, 175, 200]) {
      for (const [bars, beatsPerBar] of [[1, 4], [2, 4], [4, 3], [16, 4]] as const) {
        const g: GrooveGrid = { ...rockBeat(bpm, bars), beatsPerBar };
        g.cells = Object.fromEntries(Object.entries(g.cells).map(([p, s]) => [p, s!.filter((x) => x < totalSteps(g))]));
        const { grid, dropped } = notesToGrid(gridToNotes(g), {
          startBpm: bpm, tempoMap: [{ timeSec: 0, bpm }], beatsPerBar, lengthSec: grooveLengthSec(g),
        });
        expect(dropped).toBe(0);
        expect(grid).toEqual({ ...g, cells: Object.fromEntries(Object.entries(g.cells).map(([p, s]) => [p, [...s!].sort((a, b) => a - b)])) });
      }
    }
  });
  it("keeps trailing empty bars (length comes from lengthSec)", () => {
    const g: GrooveGrid = { bpm: 100, beatsPerBar: 4, bars: 4, cells: { kick: [0] } };
    const { grid } = notesToGrid(gridToNotes(g), { startBpm: 100, beatsPerBar: 4, lengthSec: grooveLengthSec(g) });
    expect(grid.bars).toBe(4);
  });
  it("without lengthSec the bar count covers the last note; defaults to 4 beats and tempoMap bpm", () => {
    const notes = gridToNotes({ bpm: 120, beatsPerBar: 4, bars: 3, cells: { snare: [40] } });
    const { grid } = notesToGrid(notes, { tempoMap: [{ timeSec: 0, bpm: 120 }] });
    expect(grid.bpm).toBe(120);
    expect(grid.beatsPerBar).toBe(4);
    expect(grid.bars).toBe(3);
  });
  it("snaps slightly off-grid times to the nearest 16th", () => {
    const sec = stepSec(120);
    const { grid, dropped } = notesToGrid([{ timeSec: 2 * sec + 0.004, piece: "kick", velocity: 100 }], { startBpm: 120, beatsPerBar: 4, lengthSec: 2 });
    expect(grid.cells.kick).toEqual([2]);
    expect(dropped).toBe(0);
  });
  it("drops notes beyond the longest allowed groove and says how many", () => {
    const notes = [{ timeSec: 0, piece: "kick" as const, velocity: 100 }, { timeSec: 1000, piece: "kick" as const, velocity: 100 }];
    const { grid, dropped } = notesToGrid(notes, { startBpm: 120, beatsPerBar: 4 });
    expect(grid.bars).toBe(BARS_RANGE.max);
    expect(grid.cells.kick).toEqual([0]);
    expect(dropped).toBe(1);
  });
});

describe("grooveProblems", () => {
  it("accepts a normal groove", () => {
    expect(grooveProblems(rockBeat())).toEqual([]);
  });
  it("rejects tempo, bars and beats out of range", () => {
    const g = rockBeat();
    expect(grooveProblems({ ...g, bpm: BPM_RANGE.min - 1 })).toHaveLength(1);
    expect(grooveProblems({ ...g, bpm: BPM_RANGE.max + 1 })).toHaveLength(1);
    expect(grooveProblems({ ...g, bpm: 120.5 })).toHaveLength(1);
    expect(grooveProblems({ ...g, bars: 0 })).toHaveLength(1);
    expect(grooveProblems({ ...g, bars: BARS_RANGE.max + 1 })).toHaveLength(1);
    expect(grooveProblems({ ...g, beatsPerBar: 0 })).toHaveLength(1);
  });
  it("rejects an empty groove, an unknown piece and a note outside the groove", () => {
    expect(grooveProblems({ bpm: 100, beatsPerBar: 4, bars: 1, cells: {} })).toEqual(["Add at least one note."]);
    expect(grooveProblems({ bpm: 100, beatsPerBar: 4, bars: 1, cells: { kick: [16] } }).join(" ")).toMatch(/outside the groove/);
    expect(grooveProblems({ bpm: 100, beatsPerBar: 4, bars: 1, cells: { cowbell: [0] } as never }).join(" ")).toMatch(/Unknown piece/);
  });
  it("rejects absurdly many notes", () => {
    const steps = Array.from({ length: 512 }, (_, i) => i); // 8 beats x 4 steps x 16 bars
    const pieces = ["kick", "snare", "hihat", "tom1", "tom2", "tom3", "tom4", "crash1", "crash2", "crash3", "ride", "splash", "china"] as const;
    const g: GrooveGrid = { bpm: 100, beatsPerBar: 8, bars: 16, cells: Object.fromEntries(pieces.map((p) => [p, steps])) };
    expect(noteCount(g)).toBe(13 * 512);
    expect(grooveProblems(g).join(" ")).toMatch(/Too many notes/);
  });
});
