import { describe, expect, it } from "vitest";
import type { NoteEvent } from "../chart/types";
import {
  Judge,
  NOTE_HIDDEN,
  NOTE_HIT,
  NOTE_MISSED,
  NOTE_PENDING,
  NOTE_SKIPPED,
  createWaitMode,
  filterNotes,
  normalizeLoop,
  snapLoopToBeats,
  type JudgeEvent,
} from "./index";

const n = (timeSec: number, piece: NoteEvent["piece"] = "snare"): NoteEvent => ({ timeSec, piece, velocity: 100 });
const sorted = (a: NoteEvent[]) => a.sort((x, y) => x.timeSec - y.timeSec);

describe("Judge rate and latency scaling", () => {
  // windows are real ms: at rate r the chart-time window is window * r
  it("rate 1 is unchanged", () => {
    const j = new Judge([n(1), n(2)]);
    expect(j.hit("snare", 1.034).kind).toBe("perfect");
    expect(j.hit("snare", 2.036).kind).toBe("good");
  });
  it("rate 0.5 halves the chart-time windows", () => {
    const j = new Judge([n(1), n(2), n(3)], { rate: 0.5 });
    // 35 ms real = 17.5 ms chart
    expect(j.hit("snare", 1.017).kind).toBe("perfect");
    expect(j.hit("snare", 2.019).kind).toBe("good");
    expect(j.hit("snare", 3.061).kind).toBe("stray"); // > 60 ms chart = OK window at 0.5
  });
  it("rate 0.75 and reported delta is real ms", () => {
    const j = new Judge([n(1)], { rate: 0.75 });
    const e = j.hit("snare", 1.03);
    expect(e.kind).toBe("good"); // 30 chart ms = 40 real ms
    expect(e.deltaMs).toBeCloseTo(40, 6);
  });
  it("setRate changes the windows live", () => {
    const j = new Judge([n(1), n(2)]);
    j.setRate(0.5);
    expect(j.hit("snare", 1.02).kind).toBe("good");
    j.setRate(1);
    expect(j.hit("snare", 2.02).kind).toBe("perfect");
  });
  it("miss limit scales with rate", () => {
    const j = new Judge([n(1)], { rate: 0.5 });
    j.update(1.059);
    expect(j.state[0]).toBe(NOTE_PENDING);
    j.update(1.061);
    expect(j.state[0]).toBe(NOTE_MISSED);
  });
  it("input and output latency are real ms scaled to chart seconds", () => {
    const j = new Judge([n(1)], { rate: 0.5, latencyMs: 40, outputLatencyMs: 20 });
    // 60 real ms = 30 chart ms offset
    const e = j.hit("snare", 1.03);
    expect(e.kind).toBe("perfect");
    expect(e.deltaMs).toBeCloseTo(0, 6);
  });
  it("output latency alone at rate 1", () => {
    const j = new Judge([n(1)], { outputLatencyMs: 50 });
    expect(j.hit("snare", 1.05).kind).toBe("perfect");
  });
  it("ignores invalid rate", () => {
    const j = new Judge([n(1)], { rate: NaN });
    expect(j.playbackRate).toBe(1);
  });
});

describe("hidden pieces", () => {
  const notes = sorted([n(1, "snare"), n(1.5, "kick"), n(2, "snare"), n(2.5, "kick")]);
  it("hidden notes are not judged, not missed, not in totals", () => {
    const j = new Judge(notes);
    j.setHiddenPieces(new Set(["kick"]));
    expect(j.state[1]).toBe(NOTE_HIDDEN);
    j.hit("snare", 1);
    j.hit("snare", 2);
    j.update(10);
    const s = j.summary();
    expect(s.total).toBe(2);
    expect(s.miss).toBe(0);
    expect(s.accuracy).toBe(100);
    expect(j.finished).toBe(true);
    expect(s.perPiece.find((p) => p.piece === "kick")!.total).toBe(0);
  });
  it("hits on hidden pieces are ignored, not strays, no event", () => {
    const ev: JudgeEvent[] = [];
    const j = new Judge(notes, { onEvent: (e) => ev.push(e) });
    j.setHiddenPieces(new Set(["kick"]));
    const e = j.hit("kick", 1.5);
    expect(e.ignored).toBe(true);
    expect(ev).toHaveLength(0);
    expect(j.summary().stray).toBe(0);
  });
  it("visibleNotes / visibleIndices / filterNotes agree", () => {
    const j = new Judge(notes, { hiddenPieces: new Set(["kick"]) });
    expect(j.visibleNotes().map((x) => x.timeSec)).toEqual([1, 2]);
    expect(Array.from(j.visibleIndices())).toEqual([0, 2]);
    expect(filterNotes(notes, new Set(["snare"])).map((x) => x.piece)).toEqual(["kick", "kick"]);
    expect(filterNotes(notes, new Set())).toHaveLength(4);
  });
  it("un-hiding restores future notes as pending and passed ones as skipped", () => {
    const j = new Judge(notes);
    j.setHiddenPieces(new Set(["kick"]));
    j.update(2);
    j.setHiddenPieces(new Set());
    expect(j.state[1]).toBe(NOTE_SKIPPED); // 1.5 is long past
    expect(j.state[3]).toBe(NOTE_PENDING);
    expect(j.hit("kick", 2.5).kind).toBe("perfect");
  });
  it("hiding after a note was hit keeps its result", () => {
    const j = new Judge(notes);
    j.hit("kick", 1.5);
    j.setHiddenPieces(new Set(["kick"]));
    expect(j.state[1]).toBe(NOTE_HIT);
    expect(j.summary().perfect).toBe(1);
  });
});

describe("resetFrom and per-pass stats", () => {
  const notes = [n(1), n(2), n(3), n(4)];
  it("skips earlier pending notes, re-arms later ones, resets combo", () => {
    const j = new Judge(notes);
    j.hit("snare", 1);
    j.hit("snare", 2);
    j.resetFrom(2);
    expect(j.state[0]).toBe(NOTE_HIT); // resolved history kept
    expect(j.state[1]).toBe(NOTE_PENDING);
    expect(j.state[2]).toBe(NOTE_PENDING);
    expect(j.combo).toBe(0);
    j.resetFrom(3);
    expect(j.state[1]).toBe(NOTE_SKIPPED);
    expect(j.state[2]).toBe(NOTE_PENDING);
  });
  it("skipped notes are neither hit nor miss", () => {
    const j = new Judge(notes);
    j.resetFrom(3);
    expect(j.state[0]).toBe(NOTE_SKIPPED);
    j.update(10);
    const s = j.summary();
    expect(s.miss).toBe(2); // only notes 3 and 4
    expect(s.total).toBe(2);
  });
  it("a hit right after resetFrom judges the re-armed note", () => {
    const j = new Judge(notes);
    j.hit("snare", 2);
    j.resetFrom(2);
    expect(j.hit("snare", 2.01).kind).toBe("perfect");
  });
  it("loops wrapping repeatedly: per-pass stats, cumulative overall", () => {
    const loop = [n(1), n(2), n(3)];
    const j = new Judge(loop);
    j.resetFrom(1); // enter loop
    // pass 1: hit all
    for (const t of [1, 2, 3]) j.hit("snare", t);
    expect(j.snapshot().accuracy).toBe(100);
    j.resetFrom(1, { passEnd: 3.2 });
    expect(j.lastPass()!.perfect).toBe(3);
    expect(j.snapshot().resolved).toBe(0);
    // pass 2: miss the last two
    j.hit("snare", 1);
    j.resetFrom(1, { passEnd: 3.2 });
    const p2 = j.lastPass()!;
    expect(p2.perfect).toBe(1);
    expect(p2.miss).toBe(2);
    expect(p2.accuracy).toBeCloseTo(100 / 3, 6);
    // pass 3: perfect again
    for (const t of [1, 2, 3]) j.hit("snare", t);
    j.resetFrom(1, { passEnd: 3.2 });
    expect(j.lastPass()!.accuracy).toBe(100);
    expect(j.passes).toBe(4);
    const s = j.summary();
    expect(s.perfect).toBe(7);
    expect(s.miss).toBe(2);
    expect(s.total).toBe(9 + 3); // 9 events + 3 re-armed pending
  });
  it("passEnd resolves leftover pending notes as misses", () => {
    const j = new Judge([n(1), n(2)]);
    j.resetFrom(1);
    j.hit("snare", 1);
    j.resetFrom(1, { passEnd: 2.05 });
    expect(j.lastPass()!.miss).toBe(1);
  });
  it("statsSince derives the current pass from per-note results", () => {
    const j = new Judge([n(1), n(2), n(3), n(4)]);
    j.hit("snare", 1);
    j.hit("snare", 2.06); // good
    j.update(3.5); // miss 3
    const all = j.statsSince(0);
    expect([all.perfect, all.good, all.miss]).toEqual([1, 1, 1]);
    const late = j.statsSince(2);
    expect([late.perfect, late.good, late.miss, late.resolved]).toEqual([0, 1, 1, 2]);
    expect(late.accuracy).toBeCloseTo(37.5, 6);
  });
  it("pass stats include strays", () => {
    const j = new Judge([n(1)]);
    j.hit("kick", 1);
    expect(j.snapshot().stray).toBe(1);
    j.resetFrom(0);
    expect(j.snapshot().stray).toBe(0);
  });
  it("hidden notes stay hidden across resetFrom", () => {
    const j = new Judge([n(1, "kick"), n(2)], { hiddenPieces: new Set(["kick"]) });
    j.resetFrom(0);
    expect(j.state[0]).toBe(NOTE_HIDDEN);
  });
});

describe("pendingNotes", () => {
  it("returns visible pending notes in order, capped", () => {
    const j = new Judge(sorted([n(1), n(2, "kick"), n(3), n(4)]), { hiddenPieces: new Set(["kick"]) });
    j.hit("snare", 1);
    expect(j.pendingNotes().map((x) => x.timeSec)).toEqual([3, 4]);
    expect(j.pendingNotes(1)).toHaveLength(1);
  });
});

describe("wait mode scoring in Judge", () => {
  it("resolveWaited scores perfect, flags waited, no timing data", () => {
    const j = new Judge([n(1), n(2)], { mode: "wait" });
    const e = j.resolveWaited("snare", 1)!;
    expect(e.waited).toBe(true);
    expect(j.resolveWaited("snare", 1)).toBeNull();
    j.resolveWaited("snare", 2);
    const s = j.summary();
    expect(s.mode).toBe("wait");
    expect(s.waited).toBe(2);
    expect(s.perfect).toBe(2);
    expect(s.accuracy).toBe(100);
    expect(s.meanDeltaMs).toBe(0);
    expect(s.histogram.bins.every((b) => b === 0)).toBe(true);
    expect(j.finished).toBe(true);
  });
  it("update never misses in wait mode, hit() is ignored (no stray, no event)", () => {
    const events: unknown[] = [];
    const j = new Judge([n(1)], { mode: "wait", onEvent: (e) => events.push(e) });
    j.update(100);
    expect(j.state[0]).toBe(NOTE_PENDING);
    const ev = j.hit("snare", 1);
    expect(ev.kind).toBe("stray");
    expect(ev.ignored).toBe(true);
    expect(j.summary().stray).toBe(0);
    expect(j.snapshot().stray).toBe(0);
    expect(events).toHaveLength(0);
  });
  it("play mode summary is tagged play with zero waited", () => {
    const s = new Judge([n(1)]).summary();
    expect(s.mode).toBe("play");
    expect(s.waited).toBe(0);
  });
});

describe("wait mode machine", () => {
  const h = (piece: NoteEvent["piece"], songTime: number) => ({ piece, songTime });
  it("runs until the note, then holds at its time", () => {
    const w = createWaitMode();
    const pend = [n(1)];
    expect(w.update(0.5, pend, []).action).toBe("run");
    const r = w.update(0.98, pend, []);
    expect(r.action).toBe("hold");
    expect(r.holdAtSec).toBe(1);
    expect(r.requiredPieces).toEqual(["snare"]);
  });
  it("releases when the piece is hit and reports completed notes", () => {
    const w = createWaitMode();
    const pend = [n(1), n(2)];
    w.update(1, pend, []);
    const r = w.update(1, pend, [h("snare", 1)]);
    expect(r.completed.map((x) => x.timeSec)).toEqual([1]);
    expect(r.action).toBe("run");
  });
  it("chords need all pieces, any order, across calls", () => {
    const w = createWaitMode();
    const pend = [n(1, "kick"), n(1.03, "snare"), n(1.03, "hihat"), n(2, "kick")];
    expect(w.update(1, pend, []).requiredPieces.sort()).toEqual(["hihat", "kick", "snare"]);
    let r = w.update(1, pend, [h("hihat", 1)]);
    expect(r.action).toBe("hold");
    expect(r.requiredPieces.sort()).toEqual(["kick", "snare"]);
    r = w.update(1, pend, [h("snare", 1)]);
    expect(r.requiredPieces).toEqual(["kick"]);
    r = w.update(1, pend, [h("kick", 1)]);
    expect(r.completed).toHaveLength(3);
    expect(r.action).toBe("run");
  });
  it("notes outside the chord window are separate groups", () => {
    const w = createWaitMode({ chordWindowMs: 60 });
    const pend = [n(1, "kick"), n(1.1, "snare")];
    expect(w.update(1, pend, []).requiredPieces).toEqual(["kick"]);
  });
  it("stray hits during a hold do not count or break", () => {
    const w = createWaitMode();
    const pend = [n(1, "kick"), n(1.01, "snare")];
    w.update(1, pend, []);
    let r = w.update(1, pend, [h("tom1", 1), h("kick", 1), h("tom1", 1), h("kick", 1)]);
    expect(r.requiredPieces).toEqual(["snare"]);
    r = w.update(1, pend, [h("crash1", 1), h("snare", 1)]);
    expect(r.completed).toHaveLength(2);
  });
  it("repeated holds: each note waits in turn, and next hits in the same call carry over", () => {
    const w = createWaitMode();
    const all = [n(1), n(2), n(3)];
    let pend = all;
    expect(w.update(1, pend, []).action).toBe("hold");
    let r = w.update(1, pend, [h("snare", 1)]);
    expect(r.action).toBe("run");
    pend = all.slice(1);
    expect(w.update(1.5, pend, []).action).toBe("run");
    expect(w.update(1.99, pend, []).action).toBe("hold");
    r = w.update(2, pend, [h("snare", 2)]);
    expect(r.completed).toHaveLength(1);
    pend = all.slice(2);
    r = w.update(2.99, pend, []);
    expect(r.holdAtSec).toBe(3);
  });
  it("early hits within grace count before the hold; too-early ones do not", () => {
    const w = createWaitMode({ graceMs: 120 });
    const pend = [n(1)];
    let r = w.update(0.9, pend, [h("snare", 0.5)]);
    expect(r.completed).toHaveLength(0);
    r = w.update(0.95, pend, [h("snare", 0.93)]);
    expect(r.completed).toHaveLength(1);
    expect(r.action).toBe("run");
  });
  it("completed notes are not reported again if the UI is slow to resolve them", () => {
    const w = createWaitMode();
    const pend = [n(1), n(2)];
    w.update(1, pend, [h("snare", 1)]);
    const r = w.update(1.1, pend, []); // same pending list again
    expect(r.completed).toHaveLength(0);
    expect(r.action).toBe("run");
  });
  it("runs when nothing is pending; reset clears progress", () => {
    const w = createWaitMode();
    expect(w.update(5, [], []).action).toBe("run");
    const pend = [n(1, "kick"), n(1, "snare")];
    w.update(1, pend, [h("kick", 1)]);
    w.reset();
    expect(w.update(1, pend, []).requiredPieces.sort()).toEqual(["kick", "snare"]);
  });
  it("integrates with Judge.pendingNotes + resolveWaited, hidden pieces skipped", () => {
    const j = new Judge(sorted([n(1, "kick"), n(1.5, "tom1"), n(2, "snare")]), { mode: "wait", hiddenPieces: new Set(["tom1"]) });
    const w = createWaitMode();
    let r = w.update(1, j.pendingNotes(), []);
    expect(r.requiredPieces).toEqual(["kick"]);
    r = w.update(1, j.pendingNotes(), [h("kick", 1)]);
    for (const c of r.completed) j.resolveWaited(c.piece, c.timeSec);
    r = w.update(2, j.pendingNotes(), [h("snare", 2)]);
    for (const c of r.completed) j.resolveWaited(c.piece, c.timeSec);
    expect(j.finished).toBe(true);
    expect(j.summary().waited).toBe(2);
  });
});

describe("loop helpers", () => {
  it("normalizeLoop orders, clamps, rejects short", () => {
    expect(normalizeLoop(10, 4, 100)).toEqual({ startSec: 4, endSec: 10 });
    expect(normalizeLoop(-5, 200, 100)).toEqual({ startSec: 0, endSec: 100 });
    expect(normalizeLoop(5, 5.5, 100)).toBeNull();
    expect(normalizeLoop(5, 5.5, 100, 0.25)).toEqual({ startSec: 5, endSec: 5.5 });
    expect(normalizeLoop(NaN, 5, 100)).toBeNull();
    expect(normalizeLoop(1, 5, 0)).toBeNull();
  });
  it("snapLoopToBeats snaps to beats at 120 bpm (0.5 s)", () => {
    expect(snapLoopToBeats(1.1, 4.4, 60, [{ timeSec: 0, bpm: 120 }])).toEqual({ startSec: 1, endSec: 4.5 });
  });
  it("snaps to bars", () => {
    const r = snapLoopToBeats(1.1, 7.9, 60, [{ timeSec: 0, bpm: 120 }], { unit: "bar", beatsPerBar: 4 });
    expect(r).toEqual({ startSec: 2, endSec: 8 });
  });
  it("follows tempo changes", () => {
    // 120 bpm until 4 s, then 60 bpm (1 s beats)
    const map = [{ timeSec: 0, bpm: 120 }, { timeSec: 4, bpm: 60 }];
    expect(snapLoopToBeats(0.1, 6.9, 60, map)).toEqual({ startSec: 0, endSec: 7 });
  });
  it("without a tempo map it only validates; too-short snaps return null", () => {
    expect(snapLoopToBeats(2, 9, 60, undefined)).toEqual({ startSec: 2, endSec: 9 });
    expect(snapLoopToBeats(1.1, 1.4, 60, [{ timeSec: 0, bpm: 120 }])).toBeNull();
  });
});

describe("performance", () => {
  it("20k notes: hit/update/resetFrom/pendingNotes stay fast", () => {
    const notes: NoteEvent[] = [];
    for (let i = 0; i < 20000; i++) notes.push(n(i * 0.1, i % 2 ? "kick" : "snare"));
    const j = new Judge(notes, { rate: 0.75, hiddenPieces: new Set(["kick"]) });
    const t0 = performance.now();
    for (let i = 0; i < 20000; i += 2) {
      j.hit("snare", i * 0.1 + 0.005);
      j.update(i * 0.1);
      j.pendingNotes(8);
    }
    for (let k = 0; k < 50; k++) j.resetFrom(100, { passEnd: 200 });
    j.statsSince(0);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
