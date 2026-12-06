import { describe, expect, it } from "vitest";
import type { NoteEvent } from "../../chart/types";
import { Judge, type JudgeEvent } from "../../game/judge";
import { buildTimeline } from "../../game/timeline";
import { createDefaultPreset } from "../../kit/model";
import { matchNote } from "../../kit";
import { TIMING_WINDOWS } from "../../settings/store";
import { kitLinkAction, padsVisible } from "./kitLink";

/**
 * Phase 4 changed the Play layout only. This golden test replays a recorded input (MIDI note numbers with song times)
 * through the same path Play uses (matchNote on the kit preset, then Judge.hit) and pins every result, so any change in
 * the input-to-judgement behaviour shows up here. The expected values were produced before the layout change.
 */
const preset = createDefaultPreset();
const piece = (id: NoteEvent["piece"], t: number): NoteEvent => ({ timeSec: t, piece: id, velocity: 100 });
const CHART: NoteEvent[] = [
  piece("kick", 1.0), piece("hihat", 1.0), piece("snare", 1.5), piece("hihat", 1.5),
  piece("kick", 2.0), piece("tom1", 2.25), piece("tom2", 2.5), piece("crash1", 3.0),
].sort((a, b) => a.timeSec - b.timeSec);

function noteFor(id: string): number {
  const p = preset.pieces.find((x) => x.id === id)!;
  return Object.values(p.midiNotes)[0]!;
}

const RECORDED: { note: number; at: number }[] = [
  { note: noteFor("kick"), at: 1.004 },
  { note: noteFor("hihat"), at: 0.97 },
  { note: noteFor("snare"), at: 1.56 },
  { note: noteFor("hihat"), at: 1.5 },
  { note: noteFor("snare"), at: 1.9 }, // stray
  { note: noteFor("kick"), at: 2.11 },
  { note: noteFor("tom1"), at: 2.25 },
  { note: 1, at: 2.4 }, // unmapped note: never reaches the judge
];

function replay() {
  const tl = buildTimeline(CHART, preset);
  const events: JudgeEvent[] = [];
  const judge = new Judge(tl.notes, { windows: TIMING_WINDOWS.normal, latencyMs: 0, rate: 1, mode: "play", hiddenPieces: new Set(), onEvent: (e) => events.push(e) });
  for (const r of RECORDED) {
    const m = matchNote(preset, r.note);
    if (!m) continue;
    judge.update(r.at);
    judge.hit(m.piece, r.at);
  }
  judge.update(10);
  judge.finish();
  return { events, summary: judge.summary() };
}

describe("input-to-judgement path (golden)", () => {
  it("is deterministic", () => {
    expect(replay().events).toEqual(replay().events);
  });
  it("gives the recorded results", () => {
    const { events, summary } = replay();
    expect(events.map((e) => `${e.piece}:${e.kind}:${Math.round(e.deltaMs)}:${e.combo}`)).toMatchInlineSnapshot(`
      [
        "kick:perfect:4:1",
        "hihat:perfect:-30:2",
        "snare:good:60:3",
        "hihat:perfect:0:4",
        "snare:stray:0:4",
        "kick:ok:110:5",
        "tom1:perfect:0:6",
        "tom2:miss:0:0",
        "crash1:miss:0:0",
      ]
    `);
    expect({ score: summary.score, perfect: summary.perfect, good: summary.good, ok: summary.ok, miss: summary.miss, stray: summary.stray, maxCombo: summary.maxCombo, grade: summary.grade }).toMatchInlineSnapshot(`
      {
        "good": 1,
        "grade": "C",
        "maxCombo": 6,
        "miss": 2,
        "ok": 1,
        "perfect": 4,
        "score": 525,
        "stray": 1,
      }
    `);
  });
});

describe("kit link and pad row rules", () => {
  it("pauses and warns only when a connected kit is lost during a run", () => {
    expect(kitLinkAction(true, false, "playing")).toBe("lost");
    expect(kitLinkAction(true, false, "paused")).toBe("lost");
    expect(kitLinkAction(true, false, "ready")).toBe("none");
    expect(kitLinkAction(true, false, "results")).toBe("none");
    expect(kitLinkAction(false, false, "playing")).toBe("none"); // never had a kit: pads were the input all along
    expect(kitLinkAction(false, true, "ready")).toBe("back");
    expect(kitLinkAction(true, true, "playing")).toBe("none");
  });
  it("hides the pad row only while a real kit is connected", () => {
    expect(padsVisible(false, false)).toBe(true);
    expect(padsVisible(true, false)).toBe(false);
    expect(padsVisible(true, true)).toBe(true);
  });
});
