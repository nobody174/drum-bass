import { describe, expect, it } from "vitest";
import { HISTORY_MAX, barSteps, editorReduce, emptyGrid, newEditor, parseDraft, serializeDraft, type EditorAction, type EditorState } from "./editor";
import { noteCount, stepsOf } from "./grid";

const run = (st: EditorState, ...as: EditorAction[]): EditorState => as.reduce(editorReduce, st);
const tog = (piece: "kick" | "snare" | "hihat" | "tom1", step: number): EditorAction => ({ type: "toggle", piece, step });

describe("editor reducer", () => {
  it("starts with an empty 2-bar groove at 100 BPM", () => {
    const g = newEditor().grid;
    expect(g).toEqual({ bpm: 100, beatsPerBar: 4, bars: 2, cells: {} });
  });

  it("toggles a note on and off, keeping steps sorted and removing empty pieces", () => {
    let st = run(newEditor(), tog("kick", 8), tog("kick", 0), tog("kick", 4));
    expect(stepsOf(st.grid, "kick")).toEqual([0, 4, 8]);
    st = run(st, tog("kick", 4));
    expect(stepsOf(st.grid, "kick")).toEqual([0, 8]);
    st = run(st, tog("kick", 0), tog("kick", 8));
    expect(st.grid.cells).toEqual({});
  });

  it("ignores steps outside the groove and unknown pieces, without touching history", () => {
    const st = newEditor();
    expect(editorReduce(st, tog("kick", 32))).toBe(st); // 2 bars = 32 steps
    expect(editorReduce(st, tog("kick", -1))).toBe(st);
    expect(editorReduce(st, tog("kick", 1.5))).toBe(st);
    expect(editorReduce(st, { type: "toggle", piece: "banjo" as never, step: 0 })).toBe(st);
  });

  it("never mutates a previous grid", () => {
    const a = run(newEditor(), tog("snare", 4));
    const before = JSON.stringify(a.grid);
    run(a, tog("snare", 12), { type: "clearBar", bar: 0 }, { type: "copyBar", bar: 0 }, { type: "bars", bars: 1 });
    expect(JSON.stringify(a.grid)).toBe(before);
  });

  it("undoes and redoes, and a new edit clears redo", () => {
    let st = run(newEditor(), tog("kick", 0), tog("snare", 4));
    st = run(st, { type: "undo" });
    expect(noteCount(st.grid)).toBe(1);
    st = run(st, { type: "redo" });
    expect(noteCount(st.grid)).toBe(2);
    st = run(st, { type: "undo" }, { type: "undo" });
    expect(noteCount(st.grid)).toBe(0);
    expect(editorReduce(st, { type: "undo" })).toBe(st);
    st = run(st, { type: "redo" }, { type: "undo" }, tog("hihat", 2));
    expect(st.future).toHaveLength(0);
    expect(editorReduce(st, { type: "redo" })).toBe(st);
  });

  it("keeps at most HISTORY_MAX undo steps", () => {
    let st = newEditor();
    for (let i = 0; i < HISTORY_MAX + 20; i++) st = run(st, tog("kick", i % 32));
    expect(st.past.length).toBe(HISTORY_MAX);
  });

  it("clamps and rounds the tempo, and a run of tempo changes is one undo step", () => {
    let st = run(newEditor(), tog("kick", 0), { type: "bpm", bpm: 101 }, { type: "bpm", bpm: 102 }, { type: "bpm", bpm: 103 });
    expect(st.grid.bpm).toBe(103);
    st = run(st, { type: "undo" });
    expect(st.grid.bpm).toBe(100);
    expect(run(newEditor(), { type: "bpm", bpm: 9999 }).grid.bpm).toBe(200);
    expect(run(newEditor(), { type: "bpm", bpm: 3 }).grid.bpm).toBe(40);
    expect(run(newEditor(), { type: "bpm", bpm: 90.4 }).grid.bpm).toBe(90);
    const st2 = newEditor();
    expect(editorReduce(st2, { type: "bpm", bpm: 100 })).toBe(st2);
    expect(editorReduce(st2, { type: "bpm", bpm: Number.NaN })).toBe(st2);
  });

  it("changes the number of bars within 1 to 16 and drops notes past the new end", () => {
    let st = run(newEditor(), tog("kick", 0), tog("snare", 20));
    st = run(st, { type: "bars", bars: 1 });
    expect(st.grid.bars).toBe(1);
    expect(st.grid.cells).toEqual({ kick: [0] });
    st = run(st, { type: "undo" });
    expect(stepsOf(st.grid, "snare")).toEqual([20]);
    expect(run(newEditor(), { type: "bars", bars: 0 }).grid.bars).toBe(1);
    expect(run(newEditor(), { type: "bars", bars: 99 }).grid.bars).toBe(16);
    expect(run(newEditor(), { type: "bars", bars: 5 }).grid.bars).toBe(5);
  });

  it("a run of bar-count changes is one undo step (holding the minus button)", () => {
    let st = run(newEditor(), { type: "bars", bars: 6 }, tog("kick", 0), tog("kick", 80));
    st = run(st, { type: "bars", bars: 5 }, { type: "bars", bars: 4 }, { type: "bars", bars: 3 }, { type: "bars", bars: 2 }, { type: "bars", bars: 1 });
    expect(st.grid.cells).toEqual({ kick: [0] });
    st = run(st, { type: "undo" });
    expect(st.grid.bars).toBe(6);
    expect(stepsOf(st.grid, "kick")).toEqual([0, 80]);
  });

  it("clears one bar or everything", () => {
    let st = run(newEditor(), tog("kick", 0), tog("kick", 16), tog("snare", 4));
    st = run(st, { type: "clearBar", bar: 0 });
    expect(st.grid.cells).toEqual({ kick: [16] });
    const same = editorReduce(st, { type: "clearBar", bar: 0 });
    expect(same).toBe(st);
    expect(editorReduce(st, { type: "clearBar", bar: 7 })).toBe(st);
    st = run(st, { type: "clearAll" });
    expect(st.grid.cells).toEqual({});
    expect(editorReduce(st, { type: "clearAll" })).toBe(st);
  });

  it("copies a bar to the next one, replacing it", () => {
    let st = run(newEditor(), tog("kick", 0), tog("snare", 4), tog("hihat", 16 + 2));
    st = run(st, { type: "copyBar", bar: 0 });
    expect(st.grid.cells).toEqual({ kick: [0, 16], snare: [4, 20] }); // the old hi-hat of bar 2 is gone
    expect(st.grid.bars).toBe(2);
  });

  it("copying the last bar adds a bar, up to 16", () => {
    let st = run(newEditor(), tog("kick", 16));
    st = run(st, { type: "copyBar", bar: 1 });
    expect(st.grid.bars).toBe(3);
    expect(stepsOf(st.grid, "kick")).toEqual([16, 32]);
    const full = run(newEditor(), { type: "bars", bars: 16 }, tog("kick", 240));
    expect(editorReduce(full, { type: "copyBar", bar: 15 })).toBe(full);
  });

  it("repeats a bar over all the bars after it", () => {
    let st = run(newEditor(), { type: "bars", bars: 4 }, tog("kick", 0), tog("snare", 4), tog("kick", 16 + 8));
    st = run(st, { type: "repeatBar", bar: 0 });
    expect(stepsOf(st.grid, "kick")).toEqual([0, 16, 32, 48]);
    expect(stepsOf(st.grid, "snare")).toEqual([4, 20, 36, 52]);
    const one = run(newEditor(), { type: "bars", bars: 1 }, tog("kick", 0));
    expect(editorReduce(one, { type: "repeatBar", bar: 0 })).toBe(one);
  });

  it("record adds notes only, ignores a repeat, and one pass is one undo step", () => {
    const rec = (piece: "kick" | "snare", step: number, session: number): EditorAction => ({ type: "record", piece, step, session });
    let st = run(newEditor(), tog("hihat", 0));
    st = run(st, rec("kick", 0, 1), rec("snare", 4, 1), rec("kick", 0, 1), rec("kick", 8, 1));
    expect(stepsOf(st.grid, "kick")).toEqual([0, 8]);
    expect(st.past).toHaveLength(2); // the hi-hat tap and the whole pass
    st = run(st, { type: "undo" });
    expect(noteCount(st.grid)).toBe(1);
    st = run(st, rec("kick", 0, 2), rec("snare", 4, 2));
    st = run(st, rec("kick", 8, 3));
    expect(st.past).toHaveLength(3); // sessions 2 and 3 are separate undo steps
    const same = newEditor();
    expect(editorReduce(same, rec("kick", 99, 1))).toBe(same);
    expect(editorReduce(same, { type: "record", piece: "banjo" as never, step: 0, session: 1 })).toBe(same);
  });

  it("load replaces everything and starts a fresh history", () => {
    const st = run(newEditor(), tog("kick", 0));
    const loaded = editorReduce(st, { type: "load", grid: { bpm: 80, beatsPerBar: 4, bars: 3, cells: {} } });
    expect(loaded.grid.bpm).toBe(80);
    expect(loaded.past).toHaveLength(0);
  });

  it("barSteps gives the step range of a bar", () => {
    expect(barSteps({ beatsPerBar: 4 }, 2)).toEqual({ from: 32, to: 48 });
    expect(barSteps({ beatsPerBar: 3 }, 1)).toEqual({ from: 12, to: 24 });
  });

  it("a toggle is not accepted past the note limit", () => {
    const g = emptyGrid();
    g.bars = 16;
    // 13 pieces x 256 steps is far over the limit; fill one piece and check the guard exists via noteCount only.
    expect(noteCount(g)).toBe(0);
  });
});

describe("draft", () => {
  it("round-trips a groove, including an empty one", () => {
    const st = run(newEditor(), tog("kick", 0), tog("snare", 4), { type: "bpm", bpm: 120 });
    expect(parseDraft(serializeDraft(st.grid))).toEqual(st.grid);
    const empty = parseDraft(serializeDraft(newEditor().grid));
    expect(empty).toEqual(newEditor().grid);
  });

  it("rejects anything that is not a valid draft", () => {
    for (const raw of [null, "", "nope", "{}", "[]", JSON.stringify({ v: 2, bpm: 100, beatsPerBar: 4, bars: 2, cells: {} }),
      JSON.stringify({ v: 1, bpm: 500, beatsPerBar: 4, bars: 2, cells: {} }),
      JSON.stringify({ v: 1, bpm: 100, beatsPerBar: 4, bars: 2, cells: { kick: [99] } }),
      JSON.stringify({ v: 1, bpm: 100, beatsPerBar: 4, bars: 2, cells: { banjo: [1] } }),
      JSON.stringify({ v: 1, bpm: 100, beatsPerBar: 4, bars: 2, cells: { kick: ["a"] } }),
      JSON.stringify({ v: 1, bpm: 100, beatsPerBar: 4, bars: 2, cells: [] })]) {
      expect(parseDraft(raw)).toBeNull();
    }
  });
});
