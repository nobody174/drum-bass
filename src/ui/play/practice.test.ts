import { describe, expect, it } from "vitest";
import {
  clampRate, dragHandle, hiddenFlags, hiddenToParam, isPracticeRun, nudgeHandle, parseHidden, parsePractice, passLabel, presetLabel, rateLabel,
  sanitizeHidden, secToFrac, snapToBeat, stepRate, toggleHidden, xToSec,
} from "./practice";

describe("rate", () => {
  it("clamps to 25..120% on the 5% grid", () => {
    expect(clampRate(0.1)).toBe(0.25);
    expect(clampRate(2)).toBe(1.2);
    expect(clampRate(0.77)).toBe(0.75);
    expect(clampRate(NaN)).toBe(1);
  });
  it("steps by 5% and stops at the ends", () => {
    expect(stepRate(1, -1)).toBe(0.95);
    expect(stepRate(1.2, 1)).toBe(1.2);
    expect(stepRate(0.25, -1)).toBe(0.25);
    expect(stepRate(0.7, 1)).toBe(0.75);
  });
  it("labels as a percent", () => expect(rateLabel(0.75)).toBe("75%"));
  it("drawer presets: full speed reads Normal, so the value shows only once", () => {
    expect(presetLabel(1)).toBe("Normal");
    expect(presetLabel(0.5)).toBe("50%");
  });
});

describe("hidden pieces", () => {
  it("parses and round-trips the h param, dropping junk and duplicates", () => {
    expect(parseHidden("snare,kick,snare,<x>,")).toEqual(["snare", "kick"]);
    expect(parseHidden(null)).toEqual([]);
    expect(hiddenToParam(new Set(["kick", "snare"] as const))).toBe("kick,snare");
  });
  it("refuses to hide the last visible piece", () => {
    const all = ["kick", "snare"] as const;
    let h = toggleHidden(new Set(), "kick", all);
    expect([...h]).toEqual(["kick"]);
    h = toggleHidden(h, "snare", all);
    expect([...h]).toEqual(["kick"]);
    h = toggleHidden(h, "kick", all);
    expect(h.size).toBe(0);
  });
  it("sanitize drops unknown pieces and never hides everything", () => {
    expect([...sanitizeHidden(["kick", "ride"], ["kick", "snare"])]).toEqual(["kick"]);
    expect(sanitizeHidden(["kick", "snare"], ["kick", "snare"]).size).toBe(0);
  });
  it("builds per-lane flags, reusing the buffer", () => {
    const buf = new Uint8Array(3);
    const out = hiddenFlags(["kick", "snare", "hihat"], new Set(["snare"] as const), buf);
    expect(out).toBe(buf);
    expect([...out]).toEqual([0, 1, 0]);
  });
});

describe("per-song settings", () => {
  it("parses stored JSON defensively", () => {
    expect(parsePractice(null)).toEqual({ rate: 1, wait: false, hidden: [] });
    expect(parsePractice("not json")).toEqual({ rate: 1, wait: false, hidden: [] });
    expect(parsePractice('{"rate":0.5,"wait":true,"hidden":["kick",3]}')).toEqual({ rate: 0.5, wait: true, hidden: ["kick"] });
    expect(parsePractice('{"rate":"x"}').rate).toBe(1);
  });
});

describe("loop handle math", () => {
  it("maps pointer x to seconds and back to a fraction", () => {
    expect(xToSec(150, 100, 200, 60)).toBe(15);
    expect(xToSec(0, 100, 200, 60)).toBe(0);
    expect(xToSec(999, 100, 200, 60)).toBe(60);
    expect(xToSec(5, 0, 0, 60)).toBe(0);
    expect(secToFrac(30, 60)).toBe(0.5);
    expect(secToFrac(30, 0)).toBe(0);
  });
  it("snaps to the nearest beat of the active tempo segment", () => {
    const pts = [{ timeSec: 0, bpm: 120 }, { timeSec: 10, bpm: 60 }];
    expect(snapToBeat(1.3, pts)).toBeCloseTo(1.5);
    expect(snapToBeat(10.4, pts)).toBeCloseTo(10);
    expect(snapToBeat(11.6, pts)).toBeCloseTo(12);
    expect(snapToBeat(3.3, undefined)).toBe(3.3);
    expect(snapToBeat(3.3, [])).toBe(3.3);
  });
  it("keeps handles ordered, inside the song and at least 1 s apart", () => {
    expect(dragHandle("a", 29.9, 10, 30, 60)).toEqual([29, 30]);
    expect(dragHandle("b", 10.2, 10, 30, 60)).toEqual([10, 11]);
    expect(dragHandle("a", -5, 10, 30, 60)).toEqual([0, 30]);
    expect(dragHandle("b", 99, 10, 30, 60)).toEqual([10, 60]);
    expect(nudgeHandle("b", 10, 30, 0.5, 60)).toEqual([10, 30.5]);
  });
});

describe("practice run flag", () => {
  const base = { minRate: 1, maxRate: 1, wait: false, loopPasses: 0, loopUsed: false, hiddenUsed: false };
  it("is false for a plain run and true for any aid", () => {
    expect(isPracticeRun(base)).toBe(false);
    expect(isPracticeRun({ ...base, minRate: 0.9 })).toBe(true);
    expect(isPracticeRun({ ...base, maxRate: 1.1 })).toBe(true);
    expect(isPracticeRun({ ...base, wait: true })).toBe(true);
    expect(isPracticeRun({ ...base, loopUsed: true })).toBe(true);
    expect(isPracticeRun({ ...base, hiddenUsed: true })).toBe(true);
  });
  it("formats the pass toast", () => expect(passLabel(3, 90.6)).toBe("Pass 3: 91%"));
});

import { Judge } from "../../game";
import type { NoteEvent } from "../../chart/types";
import { detectWrap, minLoopForHandles, movedEnough, waitTransportAction } from "./practice";

const note = (timeSec: number): NoteEvent => ({ timeSec, piece: "snare", velocity: 100 });

describe("loop wrap detection", () => {
  it("uses the synchronous wrap counter when available", () => {
    expect(detectWrap(true, 9.9, 1.0, 0, 1)).toBe(true);
    expect(detectWrap(true, 5, 5.02, 1, 1)).toBe(false);
    expect(detectWrap(false, 9.9, 1.0, 0, 1)).toBe(false);
  });
  it("falls back to songTime going backwards by more than a frame step", () => {
    expect(detectWrap(true, 9.9, 1.0, 0, undefined)).toBe(true);
    expect(detectWrap(true, 5.02, 5.0, 0, undefined)).toBe(false); // wait-mode hold seek-back is tiny
  });
});

const notes = Array.from({ length: 12 }, (_, i) => note(1 + i * 0.5));
describe("wrap then update (loop scoring)", () => {
  // Loop 1..5 s, notes every 0.5 s. Reset in the same frame as the wrap, before update.
  it("does not mark any note of the new pass as missed", () => {
    const j = new Judge(notes);
    for (let t = 0.9; t < 4.99; t += 0.016) {
      // The player hits every note of pass 1 on time.
      for (const nn of notes) if (nn.timeSec < 5 && Math.abs(nn.timeSec - t) < 0.009) j.hit("snare", nn.timeSec);
      j.update(t);
    }
    const missesBefore = j.summary().miss;
    // Frame where the transport wrapped: songTime is now 1.01 (post-wrap).
    j.resetFrom(1, { passEnd: 5 });
    j.update(1.01);
    j.update(1.03);
    expect(j.summary().miss - missesBefore).toBeLessThanOrEqual(0);
    expect(j.lastPass()!.resolved).toBeGreaterThan(0);
    expect(j.state[0]).toBe(NOTE_PENDING_FOR_TEST);
    expect(j.state[1]).toBe(NOTE_PENDING_FOR_TEST);
  });
  it("update(post-wrap time) BEFORE the reset would misjudge nothing but leaves old-pass results: the reset must come first", () => {
    const j = new Judge(notes);
    j.update(4.95);
    j.resetFrom(1, { passEnd: 5 }); // finishes the pass: late notes before 5 are misses of pass 1
    expect(j.lastPass()!.miss).toBeGreaterThan(0);
    j.update(1.0);
    expect(j.snapshot().miss).toBe(0); // the new pass starts clean
  });
});

describe("finishAt (loop session end)", () => {
  it("only resolves notes up to the last played position", () => {
    const j = new Judge(notes);
    j.update(2.0);
    j.finishAt(2.0);
    const s = j.summary();
    expect(s.miss).toBe(3); // notes at 1.0, 1.5, 2.0
    expect(s.total).toBe(12); // the rest stays unresolved, not scored
    expect(j.state[11]).toBe(NOTE_PENDING_FOR_TEST);
  });
  it("plain finish() still misses everything", () => {
    const j = new Judge(notes);
    j.finish();
    expect(j.summary().miss).toBe(12);
  });
});

describe("wait transport action", () => {
  it("pauses once, then holds", () => {
    expect(waitTransportAction("hold", false, "playing", false)).toBe("pause");
    expect(waitTransportAction("hold", true, "paused", false)).toBe("none");
  });
  it("resumes after a hold and when the transport is paused although the hold was cleared (loop commit)", () => {
    expect(waitTransportAction("run", true, "paused", false)).toBe("resume");
    expect(waitTransportAction("run", false, "paused", false)).toBe("resume");
    expect(waitTransportAction("run", false, "playing", false)).toBe("none");
    expect(waitTransportAction("run", true, "paused", true)).toBe("none");
  });
});

describe("handle gesture helpers", () => {
  it("a tap is not a move", () => {
    expect(movedEnough(100, 102)).toBe(false);
    expect(movedEnough(100, 94)).toBe(true);
  });
  it("short loops keep a visual gap between handles", () => {
    expect(minLoopForHandles(200, 300)).toBeCloseTo(20);
    expect(minLoopForHandles(20, 600)).toBe(1);
  });
});
const NOTE_PENDING_FOR_TEST = 0;

import { loopInside, rateNoticeText, waitLimit } from "./practice";
import { createWaitMode } from "../../game";

describe("wait mode inside a loop with a note exactly on B", () => {
  const ns = [note(1), note(2), note(3), note(4)]; // loop 1..3: note at 3 sits on B
  it("pendingNotes(beforeSec) hides notes at/after the loop end", () => {
    const j = new Judge(ns, { mode: "wait" });
    j.resetFrom(1);
    expect(j.pendingNotes(64, waitLimit(3)).map((n) => n.timeSec)).toEqual([1, 2]);
    expect(j.pendingNotes(64, waitLimit(null)).map((n) => n.timeSec)).toEqual([1, 2, 3, 4]);
  });
  it("wait mode never holds on the note at B, so the transport is never parked at/after B", () => {
    const j = new Judge(ns, { mode: "wait" });
    j.resetFrom(1);
    const wm = createWaitMode();
    for (const n of j.pendingNotes(64, waitLimit(3))) {
      const r = wm.update(n.timeSec, [n], [{ piece: n.piece, songTime: n.timeSec }]);
      for (const c of r.completed) j.resolveWaited(c.piece, c.timeSec);
    }
    const r = wm.update(2.99, j.pendingNotes(64, waitLimit(3)), []);
    expect(r.action).toBe("run");
    expect(r.holdAtSec).toBeNull();
  });
});

describe("loop arming with output latency", () => {
  it("is not inside when the audio position (heard + latency x rate) is already at/after B", () => {
    expect(loopInside(2.95, 1, 3, 0, 1)).toBe(true);
    expect(loopInside(2.95, 1, 3, 0.1, 1)).toBe(false); // audio position 3.05 >= B
    expect(loopInside(2.89, 1, 3, 0.1, 1)).toBe(true);
    expect(loopInside(2.9, 1, 3, 0.1, 0.5)).toBe(true); // 0.05 chart seconds ahead at half speed
    expect(loopInside(0.5, 1, 3, 0.1, 1)).toBe(false);
  });
});

describe("rate notice", () => {
  it("fires in both directions and not for a match", () => {
    expect(rateNoticeText(0.25, 0.35, "memory")).toContain("limits the slowest speed to 35%");
    expect(rateNoticeText(1.2, 1, null)).toContain("could not render 120%");
    expect(rateNoticeText(0.5, 0.5, "x")).toBeNull();
  });
});
