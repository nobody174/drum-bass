import { afterEach, describe, expect, it, vi } from "vitest";
import type { ImportedAudio } from "../chart/types";
import { fakeBlob, makeFakeCtx, makeFakeTempoEngine } from "./fakeAudio.testutil";
import { createTransport, START_LEAD_SEC } from "./transportImpl";
import type { TempoEngine } from "./tempoEngine";

const L = START_LEAD_SEC;
const stem = (name: string, role: ImportedAudio["role"]): ImportedAudio => ({ name, role, blob: fakeBlob() });

async function setup(durations: number[], roles: ImportedAudio["role"][], delayMs = 0) {
  const f = makeFakeCtx();
  f.nextDurations = durations;
  const eng = makeFakeTempoEngine();
  const t = createTransport(f.ctx, { tempoEngine: eng as unknown as TempoEngine, rateDebounceMs: 0 });
  await t.load(
    roles.map((r, i) => stem(`s${i}`, r)),
    { delayMs },
  );
  return { f, t, eng };
}

afterEach(() => vi.useRealTimers());

describe("setRate while paused/ready (time mapping, fake clock)", () => {
  it("clamps, exposes rate, and plays stretched buffers at the scaled buffer offset", async () => {
    const { f, t, eng } = await setup([10], ["song"]);
    await t.setRate(5);
    expect(t.rate).toBe(1.2);
    await t.setRate(0.01);
    expect(t.rate).toBe(0.25);
    await t.setRate(0.5);
    expect(t.rate).toBe(0.5);
    expect(eng.calls.at(-1)).toMatchObject({ rate: 0.5, n: 1 });
    expect(t.durationSec).toBe(10); // chart seconds, unchanged
    t.seek(3);
    await t.play();
    const src = f.sources[0]!;
    expect(src.buffer!.duration).toBe(20);
    expect(src.offset).toBeCloseTo(6); // chart 3 s = buffer 6 s
    expect(src.when).toBeCloseTo(L);
    f.setTime(L + 1);
    expect(t.songTime).toBeCloseTo(3.5); // 1 real second = 0.5 chart seconds
  });

  it("rate 1 uses the decoded originals and drops the stretched copy", async () => {
    const { f, t, eng } = await setup([10], ["song"]);
    await t.setRate(0.5);
    await t.setRate(1);
    expect(eng.calls).toHaveLength(1); // no engine call for 1
    await t.play();
    expect(f.sources[0]!.buffer!.duration).toBe(10);
  });

  it("play() waits for a pending render started while paused", async () => {
    const { f, t, eng } = await setup([10], ["song"]);
    let release!: () => void;
    eng.delay = new Promise<void>((r) => (release = r));
    const p = t.setRate(0.75);
    const pp = t.play();
    await Promise.resolve();
    expect(f.sources).toHaveLength(0);
    release();
    await Promise.all([p, pp]);
    expect(f.sources[0]!.buffer!.duration).toBeCloseTo(10 / 0.75);
  });

  it("applies song.ini delay in buffer seconds", async () => {
    const { f, t } = await setup([10], ["song"], 500);
    await t.setRate(0.5);
    await t.play();
    expect(f.sources[0]!.offset).toBeCloseTo(1); // (0 + 0.5 s delay) / 0.5
    expect(t.durationSec).toBeCloseTo(9.5);
  });

  it("load() resets rate and loop", async () => {
    const { t } = await setup([10], ["song"]);
    await t.setRate(0.5);
    t.setLoop(1, 2);
    await t.load([stem("x", "song")]);
    expect(t.rate).toBe(1);
  });
});

describe("setRate while playing: gapless swap, continuous position", () => {
  it("stops old sources at T and starts new ones at T at the matching offset", async () => {
    const { f, t } = await setup([10, 10], ["drums", "song"]);
    await t.play();
    f.setTime(L + 4); // song 4
    await t.setRate(0.5);
    const T = L + 4 + L;
    const S = 4 + L;
    expect(f.sources).toHaveLength(4);
    expect(f.sources[0]!.stopAt).toBeCloseTo(T);
    expect(f.sources[1]!.stopAt).toBeCloseTo(T);
    expect(f.sources[2]!.when).toBeCloseTo(T);
    expect(f.sources[2]!.offset).toBeCloseTo(S / 0.5);
    expect(f.sources[3]!.offset).toBeCloseTo(S / 0.5); // both stems at the same offset: stay aligned
    // position is continuous across the swap and then runs at half speed
    expect(t.songTime).toBeCloseTo(4); // still on the old anchor during the lead
    f.setTime(L + 4 + 0.02);
    expect(t.songTime).toBeCloseTo(4.02);
    f.setTime(T);
    expect(t.songTime).toBeCloseTo(S);
    f.setTime(T + 2);
    expect(t.songTime).toBeCloseTo(S + 1);
    expect(t.state).toBe("playing");
  });

  it("can go faster than 1 and back to 1 (originals again)", async () => {
    const { f, t } = await setup([10], ["song"]);
    await t.play();
    f.setTime(L + 2);
    await t.setRate(1.2);
    expect(f.sources[1]!.buffer!.duration).toBeCloseTo(10 / 1.2);
    f.setTime(L + 2 + L + 1.2);
    expect(t.songTime).toBeCloseTo(2 + L * 1 + 1.44, 1);
    await t.setRate(1);
    expect(f.sources[2]!.buffer!.duration).toBe(10);
    expect(f.sources[1]!.stopAt).toBeDefined();
  });

  it("keeps playing at the old speed while rendering; a newer call supersedes", async () => {
    const { f, t, eng } = await setup([10], ["song"]);
    await t.play();
    let release!: () => void;
    eng.delay = new Promise<void>((r) => (release = r));
    const a = t.setRate(0.5);
    const b = t.setRate(0.75);
    f.setTime(L + 1);
    expect(t.songTime).toBeCloseTo(1); // old speed
    expect(t.rate).toBe(1);
    release();
    await Promise.all([a, b]);
    expect(t.rate).toBe(0.75);
    expect(f.sources.filter((s) => !s.stopped)).toHaveLength(1);
    expect(f.sources.at(-1)!.buffer!.duration).toBeCloseTo(10 / 0.75);
  });

  it("pausing during a render just stores the new rate", async () => {
    const { f, t, eng } = await setup([10], ["song"]);
    await t.play();
    let release!: () => void;
    eng.delay = new Promise<void>((r) => (release = r));
    const a = t.setRate(0.5);
    f.setTime(L + 2);
    t.pause();
    release();
    await a;
    expect(t.rate).toBe(0.5);
    await t.play();
    expect(f.sources.at(-1)!.offset).toBeCloseTo(4);
  });

  it("mix switching, pause/resume and seek still work at a non-1 rate", async () => {
    const { f, t } = await setup([10, 10], ["drums", "song"]);
    await t.setRate(0.5);
    await t.play();
    f.setTime(L + 2);
    const n = f.sources.length;
    t.setMix("nodrums");
    expect(f.sources).toHaveLength(n);
    expect(t.songTime).toBeCloseTo(1);
    t.pause();
    expect(t.songTime).toBeCloseTo(1);
    await t.play();
    expect(f.sources.at(-1)!.offset).toBeCloseTo(2);
    t.seek(5);
    expect(f.sources.at(-1)!.offset).toBeCloseTo(10);
    expect(t.state).toBe("playing");
  });

  it("ends when the stretched buffer ends", async () => {
    const { f, t } = await setup([4], ["song"]);
    await t.setRate(0.5);
    const cb = vi.fn();
    t.onEnded(cb);
    await t.play();
    f.sources[0]!.onended?.();
    expect(cb).toHaveBeenCalledTimes(1);
    expect(t.songTime).toBe(4);
  });
});

describe("count-in and metronome at a non-1 rate", () => {
  it("count-in at 50%: clicks twice as far apart, audio starts twice as late", async () => {
    const { f, t } = await setup([10], ["song"]);
    await t.setRate(0.5);
    f.setTime(2);
    await t.play({ countInBeats: 4, bpm: 120 }); // 2 chart s = 4 real s
    const at = 2 + L;
    expect(f.oscStarts.map((x) => +x.toFixed(6))).toEqual([at, at + 1, at + 2, at + 3]);
    expect(f.sources[0]!.when).toBeCloseTo(at + 4);
    expect(f.sources[0]!.offset).toBe(0);
    f.setTime(at + 2);
    expect(t.songTime).toBeCloseTo(-1);
    f.setTime(at + 5);
    expect(t.songTime).toBeCloseTo(0.5);
  });

  it("pausing in a 50% count-in resumes with the remaining clicks only", async () => {
    const { f, t } = await setup([10], ["song"]);
    await t.setRate(0.5);
    await t.play({ countInBeats: 4, bpm: 120 });
    f.setTime(L + 2.2); // songTime -0.9: beat at -0.5 remains
    t.pause();
    expect(t.songTime).toBeCloseTo(-0.9);
    const before = f.oscStarts.length;
    await t.play();
    expect(f.oscStarts.length).toBe(before + 1);
    expect(f.oscStarts.at(-1)).toBeCloseTo(f.ctx.currentTime + L + 0.8); // 0.4 chart s = 0.8 real s
  });

  it("clickonly metronome ticks at the scaled tempo", async () => {
    vi.useFakeTimers();
    const { f, t } = await setup([10], ["song"]);
    t.setClickTrack({ points: [{ timeSec: 0, bpm: 120 }], beatsPerBar: 4 });
    t.setMix("clickonly");
    await t.setRate(0.5);
    await t.play();
    for (let i = 0; i < 40; i++) {
      f.advance(0.05);
      vi.advanceTimersByTime(50);
    }
    expect(f.oscStarts.slice(0, 3).map((x) => +x.toFixed(6))).toEqual([L, L + 1, L + 2]);
    t.dispose();
  });
});

describe("A-B loop", () => {
  it("arms native loop points in buffer seconds and wraps songTime", async () => {
    const { f, t } = await setup([10], ["song"]);
    t.setLoop(2, 5);
    await t.play();
    const s = f.sources[0]!;
    expect([s.loop, s.loopStart, s.loopEnd]).toEqual([true, 2, 5]);
    f.setTime(L + 1);
    expect(t.songTime).toBeCloseTo(1); // before the loop: normal
    f.setTime(L + 6); // raw 6 -> 2 + (6-2)%3 = 3
    expect(t.songTime).toBeCloseTo(3);
    f.setTime(L + 4.99);
    expect(t.songTime).toBeCloseTo(4.99);
    f.setTime(L + 5.01);
    expect(t.songTime).toBeCloseTo(2.01);
  });

  it("loop points follow rate and delay (buffer seconds)", async () => {
    const { f, t } = await setup([10], ["song"], 500);
    await t.setRate(0.5);
    t.setLoop(2, 5);
    await t.play();
    const s = f.sources[0]!;
    expect(s.loopStart).toBeCloseTo((2 + 0.5) / 0.5);
    expect(s.loopEnd).toBeCloseTo((5 + 0.5) / 0.5);
    f.setTime(L + 12); // 6 chart s raw -> 3
    expect(t.songTime).toBeCloseTo(3);
  });

  it("clamps the end to the song, ignores empty ranges, null clears", async () => {
    const { f, t } = await setup([10], ["song"]);
    t.setLoop(2, 99);
    await t.play();
    expect(f.sources[0]!.loopEnd).toBe(10);
    t.pause();
    t.setLoop(5, 5);
    await t.play();
    expect(f.sources.at(-1)!.loop).toBe(false);
    t.pause();
    t.setLoop(1, 3);
    t.setLoop(null);
    await t.play();
    expect(f.sources.at(-1)!.loop).toBe(false);
  });

  it("onLoop fires per wrap on the audio clock with a running count", async () => {
    vi.useFakeTimers();
    const { f, t } = await setup([10], ["song"]);
    const cb = vi.fn();
    const off = t.onLoop(cb);
    t.setLoop(2, 4);
    await t.play(); // raw 4 at ctx L+4, then every 2 s
    const step = (to: number) => {
      while (f.ctx.currentTime < to) {
        f.advance(0.025);
        vi.advanceTimersByTime(25);
      }
    };
    step(L + 3.9);
    expect(cb).not.toHaveBeenCalled();
    step(L + 4.1);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb).toHaveBeenLastCalledWith({ startSec: 2, endSec: 4, wraps: 1 });
    step(L + 8.1);
    expect(cb).toHaveBeenCalledTimes(3);
    expect(cb).toHaveBeenLastCalledWith({ startSec: 2, endSec: 4, wraps: 3 });
    off();
    step(L + 10.1);
    expect(cb).toHaveBeenCalledTimes(3);
    t.dispose();
  });

  it("wrap period is real-time length / rate", async () => {
    vi.useFakeTimers();
    const { f, t } = await setup([10], ["song"]);
    await t.setRate(0.5);
    const cb = vi.fn();
    t.onLoop(cb);
    t.setLoop(2, 4);
    t.seek(3);
    await t.play(); // 1 chart s to the end = 2 real s, then 4 real s per pass
    const step = (to: number) => {
      while (f.ctx.currentTime < to) {
        f.advance(0.025);
        vi.advanceTimersByTime(25);
      }
    };
    step(L + 1.9);
    expect(cb).not.toHaveBeenCalled();
    step(L + 2.1);
    expect(cb).toHaveBeenCalledTimes(1);
    step(L + 6.1);
    expect(cb).toHaveBeenCalledTimes(2);
    t.dispose();
  });

  it("seek during a loop: inside keeps looping, past the end plays on without wrapping, before it arms", async () => {
    const { f, t } = await setup([10], ["song"]);
    t.setLoop(2, 5);
    await t.play();
    t.seek(3.5);
    expect(f.sources.at(-1)!.loop).toBe(true);
    expect(f.sources.at(-1)!.offset).toBeCloseTo(3.5);
    t.seek(7);
    expect(f.sources.at(-1)!.loop).toBe(false);
    f.setTime(f.ctx.currentTime + L + 1);
    expect(t.songTime).toBeCloseTo(8);
    t.seek(0.5);
    expect(f.sources.at(-1)!.loop).toBe(true);
    f.setTime(f.ctx.currentTime + L + 5); // 0.5 -> raw 5.5 -> 2.5
    expect(t.songTime).toBeCloseTo(2.5);
  });

  it("setLoop while playing keeps the position and updates live sources without restarting", async () => {
    const { f, t } = await setup([10], ["song"]);
    await t.play();
    f.setTime(L + 3);
    const n = f.sources.length;
    t.setLoop(1, 4);
    expect(f.sources).toHaveLength(n);
    expect(f.sources[0]!.stopped).toBe(false);
    expect([f.sources[0]!.loop, f.sources[0]!.loopStart, f.sources[0]!.loopEnd]).toEqual([true, 1, 4]);
    expect(t.songTime).toBeCloseTo(3);
    f.advance(1.5); // raw 4.5 -> 1.5
    expect(t.songTime).toBeCloseTo(1.5);
    t.setLoop(null);
    expect(f.sources[0]!.loop).toBe(false);
    expect(t.songTime).toBeCloseTo(1.5);
    f.advance(1);
    expect(t.songTime).toBeCloseTo(2.5);
  });

  it("setLoop beyond the current position while playing past it does not arm", async () => {
    const { f, t } = await setup([10], ["song"]);
    await t.play();
    f.setTime(L + 8);
    t.setLoop(1, 4);
    expect(f.sources[0]!.loop).toBe(false);
    f.advance(1);
    expect(t.songTime).toBeCloseTo(9);
  });

  it("rate swap inside a loop keeps position and re-arms the loop in the new buffer seconds", async () => {
    const { f, t } = await setup([10], ["song"]);
    t.setLoop(2, 5);
    await t.play();
    f.setTime(L + 6); // raw 6 -> 3
    await t.setRate(0.5);
    const s = f.sources.at(-1)!;
    expect([s.loop, s.loopStart, s.loopEnd]).toEqual([true, 4, 10]);
    expect(s.offset).toBeCloseTo((3 + L * 1) * 2, 1); // song 3.05 -> buffer 6.1
    f.setTime(L + 6 + L + 4); // 4 real s at half speed = 2 chart s from 3.05 -> 5.05 -> wraps to 2.05
    expect(t.songTime).toBeCloseTo(2.05, 1);
  });

  it("metronome wraps with the loop (beats inside the loop only)", async () => {
    vi.useFakeTimers();
    const { f, t } = await setup([10], ["song"]);
    t.setClickTrack({ points: [{ timeSec: 0, bpm: 120 }], beatsPerBar: 4 });
    t.setMix("clickonly");
    t.setLoop(1, 2); // beats at 1, 1.5 per pass
    t.seek(1);
    await t.play();
    const base = f.ctx.currentTime + L;
    for (let i = 0; i < 100; i++) {
      f.advance(0.05);
      vi.advanceTimersByTime(50);
    }
    const rel = f.oscStarts.map((x) => +(x - base).toFixed(3)).filter((x) => x >= -1e-9 && x < 4.4);
    // pass 0: song 1, 1.5 at +0, +0.5; wrap at +1: song 1 again, ...
    expect(rel.slice(0, 8)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
    t.dispose();
  });
});
