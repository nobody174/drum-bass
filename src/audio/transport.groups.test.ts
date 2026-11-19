import { describe, expect, it } from "vitest";
import type { ImportedAudio, StemRole } from "../chart/types";
import { FAKE_SR, fakeBlob, makeFakeCtx, makeFakeTempoEngine } from "./fakeAudio.testutil";
import { createWsolaEngine } from "./tempoEngine";
import { noYield } from "./tempoEngineCore";
import { groupStemsByMix, softLimit } from "./stems";
import type { TempoEngine } from "./tempoEngine";
import { createTransport, START_LEAD_SEC } from "./transportImpl";

const L = START_LEAD_SEC;
const mk = (roles: StemRole[]): ImportedAudio[] => roles.map((r, i) => ({ name: `s${i}`, role: r, blob: fakeBlob() }));
const tone = (n: number, v: number) => new Float32Array(n).fill(v);

describe("groupStemsByMix (pure)", () => {
  it("merges stems with identical gains in all modes", () => {
    const g = groupStemsByMix(["drums", "bass", "guitar", "song", "vocals"]);
    expect(g.map((x) => x.members)).toEqual([[0], [1, 2, 3, 4]]);
    expect(g[0]!.gains).toEqual({ full: 1, nodrums: 0, drumsonly: 1, clickonly: 0 });
    expect(g[1]!.gains).toEqual({ full: 1, nodrums: 1, drumsonly: 0, clickonly: 0 });
  });
  it("keeps a full stem separate from drums and backing when all exist", () => {
    const g = groupStemsByMix(["full", "drums", "bass"]);
    expect(g).toHaveLength(3);
    expect(g.find((x) => x.members[0] === 0)!.gains).toEqual({ full: 1, nodrums: 0, drumsonly: 0, clickonly: 0 });
  });
  it("a lone full stem is one group", () => {
    expect(groupStemsByMix(["full"]).map((x) => x.members)).toEqual([[0]]);
  });
  it("softLimit is identity below the knee, continuous, monotonic and bounded below 1", () => {
    expect(softLimit(0.5)).toBe(0.5);
    expect(softLimit(-0.9)).toBe(-0.9);
    expect(softLimit(0.9001)).toBeCloseTo(0.9, 3);
    let prev = 0;
    for (let x = 0; x < 20; x += 0.1) {
      const y = softLimit(x);
      expect(y).toBeGreaterThanOrEqual(prev);
      expect(y).toBeLessThanOrEqual(1);
      prev = y;
    }
    expect(softLimit(-5)).toBeCloseTo(-1, 3);
  });
});

describe("transport groups (memory + mix)", () => {
  async function setup(roles: StemRole[], data: Float32Array[]) {
    const f = makeFakeCtx();
    f.nextData = data;
    const eng = makeFakeTempoEngine();
    const t = createTransport(f.ctx, { tempoEngine: eng as unknown as TempoEngine, rateDebounceMs: 0 });
    await t.load(mk(roles));
    return { f, t, eng };
  }

  it("5 stems play as 2 sources, summed per group, and never exceed full scale", async () => {
    const n = 2 * FAKE_SR;
    const { f, t } = await setup(["drums", "bass", "guitar", "song", "vocals"], [tone(n, 0.5), tone(n, 0.4), tone(n, 0.4), tone(n, 0.4), tone(n, 0.4)]);
    await t.play();
    expect(f.sources).toHaveLength(2);
    const drums = f.sources[0]!.buffer as unknown as AudioBuffer;
    const back = f.sources[1]!.buffer as unknown as AudioBuffer;
    expect(drums.getChannelData(0)[10]).toBeCloseTo(0.5); // single stem: untouched
    const v = back.getChannelData(0)[10]!;
    expect(v).toBeGreaterThan(0.9); // raw sum 1.6 is limited, not hard clipped
    expect(v).toBeLessThan(1);
    expect(t.durationSec).toBeCloseTo(2);
  });

  it("small sums below the knee are exact", async () => {
    const n = FAKE_SR;
    const { f, t } = await setup(["drums", "bass", "guitar"], [tone(n, 0.3), tone(n, 0.2), tone(n, 0.1)]);
    await t.play();
    expect((f.sources[1]!.buffer as unknown as AudioBuffer).getChannelData(0)[5]).toBeCloseTo(0.3, 6);
  });

  it("mix gains per group follow planMix (full / nodrums / drumsonly / clickonly)", async () => {
    const n = FAKE_SR;
    const { f, t } = await setup(["drums", "bass", "song"], [tone(n, 0.1), tone(n, 0.1), tone(n, 0.1)]);
    await t.play();
    const gains = () => f.sources.map((s) => s.gainNode!.gain.target ?? s.gainNode!.gain.value);
    expect(gains()).toEqual([1, 1]);
    t.setMix("nodrums");
    expect(gains()).toEqual([0, 1]);
    t.setMix("drumsonly");
    expect(gains()).toEqual([1, 0]);
    t.setMix("clickonly");
    expect(gains()).toEqual([0, 0]);
    expect(f.sources).toHaveLength(2); // never restarted
  });

  it("with a full stem present the full mix plays only that stem", async () => {
    const n = FAKE_SR;
    const { f, t } = await setup(["full", "drums", "bass"], [tone(n, 0.1), tone(n, 0.1), tone(n, 0.1)]);
    await t.play();
    expect(f.sources.map((s) => s.gainNode!.gain.value)).toEqual([1, 0, 0]);
    t.setMix("nodrums");
    expect(f.sources.map((s) => s.gainNode!.gain.target)).toEqual([0, 0, 1]);
  });

  it("stretching processes 2 buffers, not 5, and rate 1 goes back to the same original group buffers", async () => {
    const n = 2 * FAKE_SR;
    const { f, t, eng } = await setup(["drums", "bass", "guitar", "song", "vocals"], Array.from({ length: 5 }, () => tone(n, 0.1)));
    await t.play();
    const origs = f.sources.map((s) => s.buffer);
    await t.setRate(0.5);
    expect(eng.calls.map((c) => [c.rate, c.n])).toEqual([[0.5, 2]]);
    const live = f.sources.filter((s) => !s.stopped);
    expect(live).toHaveLength(2);
    expect(live.every((s) => (s.buffer as unknown as { stretchedFor?: number }).stretchedFor === 0.5)).toBe(true);
    await t.setRate(1);
    const back = f.sources.filter((s) => !s.stopped).map((s) => s.buffer);
    expect(back).toEqual(origs); // same objects: no re-decode, no copy
  });

  it("different stem lengths and a late longer stem are summed into one group buffer", async () => {
    const { f, t } = await setup(["drums", "bass", "guitar"], [tone(1000, 0.1), tone(500, 0.2), tone(1500, 0.3)]);
    await t.play();
    const b = f.sources[1]!.buffer as unknown as AudioBuffer;
    expect(b.length).toBe(1500);
    expect(b.getChannelData(0)[100]).toBeCloseTo(0.5);
    expect(b.getChannelData(0)[1000]).toBeCloseTo(0.3);
  });

  it("real WSOLA on group buffers keeps drums and backing aligned (backing = 0.5 x drums)", async () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
    const n = 4 * FAKE_SR;
    const a = Float32Array.from({ length: n }, (_, i) => 0.3 * rnd() + 0.3 * Math.sin(i / 6));
    const b = Float32Array.from(a, (v) => v * 0.5);
    const f = makeFakeCtx();
    f.nextData = [a, b];
    const t = createTransport(f.ctx, { tempoEngine: createWsolaEngine(undefined, noYield), rateDebounceMs: 0 });
    await t.load(mk(["drums", "song"]));
    await t.setRate(0.6);
    await t.play();
    const live = f.sources.filter((s) => !s.stopped).map((s) => s.buffer as unknown as AudioBuffer);
    const A = live[0]!.getChannelData(0);
    const B = live[1]!.getChannelData(0);
    expect(A.length).toBe(B.length);
    for (let i = 0; i < A.length; i += 13) expect(B[i]!).toBeCloseTo(A[i]! * 0.5, 5);
    expect(f.sources.at(-1)!.when).toBeCloseTo(L);
  });
});
