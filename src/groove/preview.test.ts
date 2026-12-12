import { describe, expect, it } from "vitest";
import type { KitPreset, PieceId } from "../kit/types";
import { createPreview, crossedSteps, noteForPiece, quantizeStep, type PreviewDeps } from "./preview";
import type { GrooveGrid } from "./grid";

describe("crossedSteps", () => {
  it("lists the whole steps passed, half open", () => {
    expect(crossedSteps(0, 1, 32)).toEqual([0]);
    expect(crossedSteps(0.2, 1, 32)).toEqual([]);
    expect(crossedSteps(0.2, 1.0001, 32)).toEqual([1]);
    expect(crossedSteps(3, 6, 32)).toEqual([3, 4, 5]);
  });
  it("fires a boundary once when the next window starts on it", () => {
    expect([...crossedSteps(0, 2, 32), ...crossedSteps(2, 4, 32)]).toEqual([0, 1, 2, 3]);
  });
  it("wraps at the end of the loop", () => {
    expect(crossedSteps(30.5, 33.5, 32)).toEqual([31, 0, 1]);
  });
  it("does nothing when time does not move or total is not positive", () => {
    expect(crossedSteps(5, 5, 32)).toEqual([]);
    expect(crossedSteps(5, 4, 32)).toEqual([]);
    expect(crossedSteps(0, 5, 0)).toEqual([]);
  });
});

describe("noteForPiece", () => {
  const preset = {
    pieces: [
      { id: "snare", midiNotes: { rim: 37, head: 38 } },
      { id: "hihat", midiNotes: { open: 46, closed: 42, pedal: 44 } },
      { id: "crash1", midiNotes: { bow: 49 } },
      { id: "tom1", midiNotes: { zone: 48 } },
      { id: "ride", midiNotes: {} },
    ],
  } as unknown as KitPreset;
  it("prefers the main zone, else the first note", () => {
    expect(noteForPiece(preset, "snare")).toBe(38);
    expect(noteForPiece(preset, "hihat")).toBe(42);
    expect(noteForPiece(preset, "crash1")).toBe(49);
    expect(noteForPiece(preset, "tom1")).toBe(48);
  });
  it("is null for a piece the kit lacks or without notes, and without a kit", () => {
    expect(noteForPiece(preset, "tom3")).toBeNull();
    expect(noteForPiece(preset, "ride")).toBeNull();
    expect(noteForPiece(null, "kick")).toBeNull();
  });
});

function rig(grid: GrooveGrid, clickOn = true) {
  let t = 1000;
  let timer: (() => void) | null = null;
  const log: string[] = [];
  const deps: PreviewDeps = {
    now: () => t,
    getGrid: () => grid,
    noteFor: (p: PieceId) => (p === "kick" ? 36 : p === "snare" ? 38 : null),
    hit: (n, v) => log.push(`hit${n}@${v}`),
    click: (a) => log.push(a ? "CLICK" : "click"),
    clickOn: () => clickOn,
    setTimer: (fn) => { timer = fn; return 1; },
    clearTimer: () => { timer = null; },
  };
  const advance = (ms: number) => { t += ms; timer?.(); };
  return { deps, log, advance, running: () => timer !== null };
}

describe("createPreview", () => {
  // 120 BPM: a 16th lasts 125 ms, a beat 500 ms, a bar 2 s.
  const grid: GrooveGrid = { bpm: 120, beatsPerBar: 4, bars: 1, cells: { kick: [0, 8], snare: [4, 12], tom3: [2] } };

  it("plays the notes and the click on time, with an accent on beat 1", () => {
    const r = rig(grid);
    const p = createPreview(r.deps);
    p.start();
    r.advance(10);
    expect(r.log).toEqual(["CLICK", "hit36@100"]);
    for (let i = 0; i < 50; i++) r.advance(10); // t = 510 ms: beat 2 started at step 4 (500 ms)
    expect(r.log.slice(2)).toEqual(["click", "hit38@100"]);
    expect(p.isPlaying()).toBe(true);
  });

  it("skips pieces the kit cannot play and the click when it is off", () => {
    const r = rig(grid, false);
    const p = createPreview(r.deps);
    p.start();
    for (let i = 0; i < 26; i++) r.advance(10); // steps 0, 1, 2 passed; tom3 has no note
    expect(r.log).toEqual(["hit36@100"]);
    p.stop();
    expect(p.isPlaying()).toBe(false);
    expect(r.running()).toBe(false);
  });

  it("loops: after one bar the first step plays again", () => {
    const r = rig(grid);
    const p = createPreview(r.deps);
    p.start();
    for (let i = 0; i < 210; i++) r.advance(10); // 2.1 s
    const kicks = r.log.filter((x) => x === "hit36@100").length;
    expect(kicks).toBeGreaterThanOrEqual(2);
    expect(r.log.filter((x) => x === "CLICK").length).toBeGreaterThanOrEqual(1);
  });

  it("does not replay a long gap as a burst", () => {
    const r = rig(grid);
    const p = createPreview(r.deps);
    p.start();
    r.advance(10);
    r.log.length = 0;
    r.advance(60_000);
    expect(r.log.length).toBeLessThanOrEqual(8);
  });

  it("reports the position in steps and picks up a tempo change at once", () => {
    const g: GrooveGrid = { ...grid, cells: {} };
    const r = rig(g);
    const p = createPreview(r.deps);
    expect(p.position()).toBe(0);
    p.start();
    for (let i = 0; i < 25; i++) r.advance(10);
    expect(p.position()).toBeCloseTo(2, 1);
    g.bpm = 240; // twice as fast: 62.5 ms a step
    for (let i = 0; i < 12; i++) r.advance(10);
    r.advance(5);
    expect(p.position()).toBeCloseTo(4, 1);
  });

  it("start twice does not run two timers, and a shorter groove wraps the position", () => {
    const g: GrooveGrid = { bpm: 120, beatsPerBar: 4, bars: 2, cells: {} };
    const r = rig(g);
    const p = createPreview(r.deps);
    p.start();
    p.start();
    for (let i = 0; i < 375; i++) r.advance(10);
    g.bars = 1;
    r.advance(10);
    expect(p.position()).toBeLessThan(16);
  });
});

describe("quantizeStep", () => {
  it("snaps to the nearest 16th, or 8th in the 8th view", () => {
    expect(quantizeStep(3.4, 32, 1)).toBe(3);
    expect(quantizeStep(3.6, 32, 1)).toBe(4);
    expect(quantizeStep(3.4, 32, 2)).toBe(4);
    expect(quantizeStep(2.9, 32, 2)).toBe(2);
    expect(quantizeStep(0, 32, 2)).toBe(0);
  });
  it("wraps a hit just before the end of the loop to the first step", () => {
    expect(quantizeStep(31.6, 32, 1)).toBe(0);
    expect(quantizeStep(31.2, 32, 2)).toBe(0);
    expect(quantizeStep(30.9, 32, 1)).toBe(31);
  });
  it("counts a hit up to half a step before the loop starts as step 0 and drops earlier ones", () => {
    expect(quantizeStep(-0.3, 32, 1)).toBe(0);
    expect(Object.is(quantizeStep(-0.3, 32, 1), 0)).toBe(true);
    expect(quantizeStep(-0.6, 32, 1)).toBeNull();
    expect(quantizeStep(-3, 32, 1)).toBeNull();
  });
  it("is null for no time, a bad number or no loop", () => {
    expect(quantizeStep(null, 32, 1)).toBeNull();
    expect(quantizeStep(Number.NaN, 32, 1)).toBeNull();
    expect(quantizeStep(Infinity, 32, 1)).toBeNull();
    expect(quantizeStep(4, 0, 1)).toBeNull();
  });
});

describe("count-in and positionAt", () => {
  // 120 BPM: a 16th lasts 125 ms.
  const grid = (): GrooveGrid => ({ bpm: 120, beatsPerBar: 4, bars: 1, cells: { kick: [0] } });

  it("clicks the count-in without notes, then starts the loop at step 0", () => {
    const r = rig(grid());
    const p = createPreview(r.deps);
    p.start(16); // one bar of count-in = 2 s
    expect(p.isCountIn()).toBe(true);
    for (let i = 0; i < 190; i++) r.advance(10); // 1.9 s
    expect(r.log).toEqual(["CLICK", "click", "click", "click"]);
    expect(p.position()).toBeLessThan(0);
    for (let i = 0; i < 20; i++) r.advance(10); // 2.1 s: the loop has started
    expect(p.isCountIn()).toBe(false);
    expect(r.log.slice(4)).toEqual(["CLICK", "hit36@100"]);
    expect(p.position()).toBeGreaterThan(0);
  });

  it("positionAt maps a time to a loop step, including a time slightly in the past", () => {
    const r = rig(grid());
    const p = createPreview(r.deps);
    expect(p.positionAt(1000)).toBeNull();
    p.start();
    for (let i = 0; i < 50; i++) r.advance(10); // now = 1500 ms, loop started at 1000 ms
    expect(p.positionAt(1500)).toBeCloseTo(4, 1);
    expect(p.positionAt(1250)).toBeCloseTo(2, 1);
    expect(p.positionAt(1000 + 2000 + 500)).toBeCloseTo(4, 1); // one loop later
  });

  it("positionAt is negative in the count-in, and a hit a little before or after step 0 snaps to it", () => {
    const r = rig(grid());
    const p = createPreview(r.deps);
    p.start(16);
    for (let i = 0; i < 100; i++) r.advance(10);
    expect(p.positionAt(1000 + 1000)).toBeCloseTo(-8, 1);
    expect(quantizeStep(p.positionAt(1000 + 2000 - 30), 16, 1)).toBe(0); // 30 ms early
    expect(quantizeStep(p.positionAt(1000 + 2000 + 30), 16, 1)).toBe(0); // 30 ms late
  });

  it("a time just before the loop wraps counts as the end of the loop, not as a count-in", () => {
    const r = rig(grid()); // 16 steps, 2 s a loop
    const p = createPreview(r.deps);
    p.start();
    for (let i = 0; i < 202; i++) r.advance(10); // 2.02 s: just past the first wrap
    const at = p.positionAt(1000 + 2020 - 70)!; // 70 ms before now, i.e. 50 ms before step 0 of the second pass
    expect(at).toBeGreaterThan(15);
    expect(quantizeStep(at, 16, 1)).toBe(0);
    expect(p.positionAt(1000 + 2020 - 300)!).toBeGreaterThan(13);
  });
});
