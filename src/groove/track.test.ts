import { describe, expect, it, vi } from "vitest";
import { buildEditorSong } from "./buildSong";
import { editorReduce, newEditor, parseDraft, serializeDraft, type EditorAction } from "./editor";
import { grooveProblems, notesToGrid, type GrooveGrid } from "./grid";
import { createBacking, tapTempo, tempoFromBar, type MediaLike } from "./backing";
import { createPreview } from "./preview";

const grid = (over: Partial<GrooveGrid> = {}): GrooveGrid => ({ bpm: 123.45, beatsPerBar: 4, bars: 100, cells: { kick: [0, 1592] }, track: { startSec: 12.345 }, ...over });
const run = (g: GrooveGrid, ...actions: EditorAction[]) => actions.reduce(editorReduce, newEditor(g));

describe("grooves that follow a backing track", () => {
  it("may be song length with a two-decimal tempo, which a plain groove may not", () => {
    expect(grooveProblems(grid())).toEqual([]);
    expect(grooveProblems(grid({ track: undefined }))).toHaveLength(2);
    expect(grooveProblems(grid({ track: { startSec: 181 } }))).toHaveLength(1);
    expect(grooveProblems(grid({ bpm: 123.456 }))).toHaveLength(1);
  });

  it("setting where bar 1 starts turns a groove into a track groove", () => {
    const st = run({ bpm: 100, beatsPerBar: 4, bars: 2, cells: {} }, { type: "start", sec: 3.20049 }, { type: "bpm", bpm: 98.766 }, { type: "bars", bars: 150 });
    expect(st.grid).toMatchObject({ track: { startSec: 3.2 }, bpm: 98.77, bars: 150 });
    expect(run(grid(), { type: "start", sec: -1 }).grid.track!.startSec).toBe(0);
  });

  it("keeps tempo, length and start through saving and reading back", () => {
    const g = grid();
    const song = buildEditorSong({ title: "Long", grid: g, audio: { name: "a/b.mp3", blob: new Blob() } });
    expect(song.meta.delayMs).toBe(12345);
    expect(song.audio).toMatchObject([{ name: "a_b.mp3", role: "full" }]);
    const back = notesToGrid(song.notesByDifficulty.medium!, song.meta, true);
    expect(back.dropped).toBe(0);
    expect(back.grid).toMatchObject({ bpm: 123.45, bars: 100, track: { startSec: 12.345 } });
    // Audio lost (light backup on a new phone): still recognised, nothing cut.
    expect(notesToGrid(song.notesByDifficulty.medium!, song.meta).grid).toMatchObject({ bars: 100, track: { startSec: 12.345 } });
    expect(parseDraft(serializeDraft(g))).toEqual(g);
  });

  it("keeps every note of a long groove filled with Repeat to end", () => {
    const bar = [...Array.from({ length: 16 }, (_, s) => s)];
    const st = run({ bpm: 100, beatsPerBar: 4, bars: 200, cells: { hihat: bar, kick: [0, 4, 8, 12], snare: [4, 12] }, track: { startSec: 0 } }, { type: "repeatBar", bar: 0 });
    expect(st.grid.cells.hihat).toHaveLength(3200);
    expect(parseDraft(serializeDraft(st.grid))).not.toBeNull();
  });

  it("undo does not take the track rules away again", () => {
    const st = run({ bpm: 100, beatsPerBar: 4, bars: 2, cells: {} }, { type: "toggle", piece: "kick", step: 0 }, { type: "start", sec: 0 }, { type: "undo" });
    expect(st.grid.track).toEqual({ startSec: 0 });
    expect(st.grid.cells).toEqual({});
  });

  it("finds the tempo from taps or from a later bar", () => {
    expect(tapTempo([0, 0.5, 1])).toBeNull();
    expect(tapTempo([0, 0.5, 1.01, 1.5])).toBeCloseTo(120);
    expect(tempoFromBar(2, 2 + 8 * 2, 9, 4)).toBeCloseTo(120);
    expect(tempoFromBar(2, 1, 9, 4)).toBeNull();
  });

  it("previews from a chosen bar, after its count-in", () => {
    let now = 0;
    let tick = () => {};
    const hit = vi.fn();
    const g: GrooveGrid = { bpm: 150, beatsPerBar: 4, bars: 2, cells: { kick: [0, 16] } }; // 100 ms a step
    const pv = createPreview({ now: () => now, getGrid: () => g, noteFor: () => 36, hit, click: () => {}, clickOn: () => false, setTimer: (fn) => { tick = fn; return 1; }, clearTimer: () => {} });
    const advance = (ms: number) => { for (let t = 0; t < ms; t += 10) { now += 10; tick(); } };
    pv.start(4, 16);
    advance(200);
    expect(pv.countInLeft()).toBeCloseTo(2);
    expect(hit).not.toHaveBeenCalled(); // step 0 is not part of this pass
    advance(250);
    expect(pv.countInLeft()).toBe(0);
    expect(hit).toHaveBeenCalledTimes(1);
    expect(pv.position()).toBeCloseTo(16.5);
  });

  it("with a track the preview follows the track's position and does not loop", () => {
    let now = 0;
    let at = -0.2;
    let tick = () => {};
    const hit = vi.fn();
    const g: GrooveGrid = { bpm: 150, beatsPerBar: 4, bars: 1, cells: { kick: [0, 8] }, track: { startSec: 0 } }; // 100 ms a step
    const pv = createPreview({ now: () => now, trackSec: () => at, getGrid: () => g, noteFor: () => 36, hit, click: () => {}, clickOn: () => false, setTimer: (fn) => { tick = fn; return 1; }, clearTimer: () => {} });
    pv.start(2, 0);
    for (let i = 0; i < 300; i++) { now += 10; at += 0.01; tick(); }
    expect(hit).toHaveBeenCalledTimes(2); // one pass of the single bar, although the track ran on for two more
    expect(pv.position()).toBeGreaterThan(16);
    at = 0.55;
    tick();
    expect(pv.position()).toBeCloseTo(5.5); // moved back: the preview goes with it
  });

  it("the player reports its lead-in and ignores events after it is disposed", () => {
    vi.useFakeTimers();
    const listeners: Record<string, () => void> = {};
    const el = { currentTime: 0, duration: 200, paused: true, ended: false, src: "", play: vi.fn(async () => { el.paused = false; }), pause: vi.fn(() => { el.paused = true; }), addEventListener: (t: string, fn: () => void) => { listeners[t] = fn; } };
    const revoke = vi.fn();
    const ready = vi.fn();
    const failed = vi.fn();
    const b = createBacking(new Blob(), { ready, error: failed, change: () => {} }, () => el as unknown as MediaLike, { createObjectURL: () => "blob:x", revokeObjectURL: revoke });
    listeners.loadedmetadata!();
    expect(ready).toHaveBeenCalledWith(200);
    b.play(30);
    expect(el.currentTime).toBe(30);
    expect(b.position()).toBe(30);
    b.pause();
    el.play.mockClear();
    b.play(-1.5); // the count-in is longer than the intro: wait, then start at the top
    expect(b.playing()).toBe(true);
    expect(el.play).not.toHaveBeenCalled();
    expect(b.position()).toBeCloseTo(-1.5);
    vi.advanceTimersByTime(1500);
    expect(el.play).toHaveBeenCalledTimes(1);
    expect(el.currentTime).toBe(0);
    b.dispose();
    expect(revoke).toHaveBeenCalledWith("blob:x");
    listeners.error!();
    expect(failed).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
