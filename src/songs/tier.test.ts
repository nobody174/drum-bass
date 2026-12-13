import { describe, expect, it } from "vitest";
import type { NoteEvent } from "../chart/types";
import { busyRate, songTier, tierOfNotes } from "./tier";

const n = (piece: string, timeSec: number) => ({ piece, timeSec, velocity: 100 }) as NoteEvent;
/** A synthetic rock beat: hi-hat every `div` of a beat, kick on 1 and 3, snare on 2 and 4. */
const beat = (bpm: number, div: number, bars = 8, extra: string[] = []): NoteEvent[] => {
  const out: NoteEvent[] = [];
  const b = 60 / bpm;
  for (let i = 0; i < bars * 4 * div; i++) {
    const t = (i * b) / div;
    out.push(n("hihat", t));
    if (i % div === 0) out.push(n((i / div) % 2 === 0 ? "kick" : "snare", t));
    if (extra.length && i % 8 === 4) out.push(n(extra[(i >> 3) % extra.length]!, t));
  }
  return out;
};

describe("song tiers", () => {
  it("counts a chord as one hit moment", () => {
    expect(busyRate([0, 0, 1, 1, 2, 2])).toBeCloseTo(1);
    expect(busyRate([])).toBe(0);
  });

  it("an eighth-note beat at a medium tempo is Beginner", () => {
    expect(tierOfNotes(beat(100, 2))).toBe("beginner");
    expect(tierOfNotes(beat(124, 2))).toBe("beginner");
  });

  it("more main pieces or a busier beat is Intermediate", () => {
    expect(tierOfNotes(beat(100, 2, 8, ["tom1", "crash1"]))).toBe("intermediate");
    expect(tierOfNotes(beat(150, 2))).toBe("intermediate");
  });

  it("very fast hands or fast kick runs are Hard", () => {
    expect(tierOfNotes(beat(212, 2))).toBe("hard");
    expect(tierOfNotes(beat(110, 4))).toBe("hard");
    expect(tierOfNotes(Array.from({ length: 64 }, (_, i) => n("kick", i * 0.18)))).toBe("hard");
  });

  it("a short fill does not count as a main piece, and one quiet part does not hide the busy ones", () => {
    expect(tierOfNotes([...beat(100, 2, 16), n("crash1", 0), n("tom1", 20)])).toBe("beginner");
    const slowThenFast = [...beat(80, 1, 4), ...beat(212, 2, 16).map((x) => n(x.piece, x.timeSec + 12))];
    expect(tierOfNotes(slowThenFast)).toBe("hard");
  });

  it("two quick kicks in a short or quiet chart do not make it Hard", () => {
    expect(tierOfNotes([...beat(90, 2, 1), n("kick", 0.167)])).not.toBe("hard");
    const hats = Array.from({ length: 160 }, (_, i) => n("hihat", i));
    expect(tierOfNotes([...hats, n("kick", 10), n("kick", 10.2)])).toBe("beginner");
  });

  it("counts a burst at the very end of the chart", () => {
    expect(busyRate([0, 1, 2, 3, 4, 4.5, 4.55, 4.6, 4.65, 4.7, 4.75, 4.8, 4.85, 4.9])).toBeGreaterThan(2);
  });

  it("uses the fullest chart the song has", () => {
    expect(songTier({ easy: beat(100, 1), expert: beat(212, 2) })).toBe("hard");
    expect(songTier({ easy: beat(100, 1) })).toBe("beginner");
    expect(songTier({})).toBeNull();
  });
});
