import { afterEach, describe, expect, it, vi } from "vitest";
import type { ImportedAudio } from "../chart/types";
import { fakeBlob, makeFakeCtx, makeFakeTempoEngine } from "./fakeAudio.testutil";
import { createWsolaEngine } from "./tempoEngine";
import { buildReference, makeYielder, synthesizeChannel, computePlan, searchDecimation } from "./tempoEngineCore";
import { deviceBudgetBytes, lowestFeasibleRate } from "./tempoBudget";
import type { TempoEngine } from "./tempoEngine";
import { createTransport, START_LEAD_SEC } from "./transportImpl";

const L = START_LEAD_SEC;
const stem = (name: string, role: ImportedAudio["role"]): ImportedAudio => ({ name, role, blob: fakeBlob() });

async function setup(opts: { budget?: number; debounce?: number; latency?: number } = {}, roles: ImportedAudio["role"][] = ["drums", "song"]) {
  const f = makeFakeCtx();
  f.nextDurations = roles.map(() => 10);
  const eng = makeFakeTempoEngine();
  const t = createTransport(f.ctx, { tempoEngine: eng as unknown as TempoEngine, rateDebounceMs: opts.debounce ?? 0, memoryBudgetBytes: opts.budget });
  await t.load(roles.map((r, i) => stem(`s${i}`, r)));
  t.outputLatencySec = opts.latency ?? 0;
  return { f, t, eng };
}
afterEach(() => vi.useRealTimers());

describe("loop wrap vs output latency (HIGH 1)", () => {
  for (const rate of [1, 0.5]) {
    it(`loopWraps and onLoop flip exactly when songTime wraps, latency 100 ms, rate ${rate}`, async () => {
      vi.useFakeTimers();
      const { f, t } = await setup({ latency: 0.1 });
      await t.setRate(rate);
      const cb = vi.fn();
      t.onLoop(cb);
      t.setLoop(2, 4);
      await t.play(); // anchor at ctx L, song 0; raw song 4 at ctx L + 4/rate; heard 0.1 s later
      const wrapCtx = L + 4 / rate + 0.1;
      const step = (to: number) => {
        while (f.ctx.currentTime < to - 1e-9) {
          f.advance(0.005);
          vi.advanceTimersByTime(5);
        }
      };
      step(wrapCtx - 0.02);
      expect(t.loopWraps).toBe(0);
      expect(t.songTime).toBeGreaterThan(3.5);
      expect(cb).not.toHaveBeenCalled(); // the old code fired 100 ms early
      step(wrapCtx + 0.001);
      expect(t.loopWraps).toBe(1);
      // first songTime after the counter increments is within one frame (16 ms) of the loop start
      expect(Math.abs(t.songTime - 2)).toBeLessThan(0.016 * rate + 1e-6);
      f.advance(0.03);
      vi.advanceTimersByTime(30);
      expect(cb).toHaveBeenCalledTimes(1);
      expect(cb).toHaveBeenLastCalledWith({ startSec: 2, endSec: 4, wraps: 1 });
      // second pass
      step(wrapCtx + 2 / rate + 0.001);
      expect(t.loopWraps).toBe(2);
      expect(Math.abs(t.songTime - 2)).toBeLessThan(0.016 * rate + 1e-6);
      t.dispose();
    });
  }

  it("loopWraps survives pause, resets on setLoop, and keeps counting across a rate swap", async () => {
    const { f, t } = await setup({ latency: 0.1 });
    t.setLoop(2, 4);
    await t.play();
    f.setTime(L + 4.3); // one wrap passed
    expect(t.loopWraps).toBe(1);
    t.pause();
    f.advance(10);
    expect(t.loopWraps).toBe(1);
    await t.play();
    f.advance(L + 2.3); // another wrap
    expect(t.loopWraps).toBe(2);
    await t.setRate(0.5);
    const before = t.loopWraps;
    expect(before).toBeGreaterThanOrEqual(2);
    f.advance(1);
    expect(t.loopWraps).toBeGreaterThanOrEqual(before);
    t.setLoop(1, 3);
    expect(t.loopWraps).toBe(0);
  });
});

describe("songTime monotonic across a rate swap (LOW 4)", () => {
  it("never steps backwards with 100 ms output latency", async () => {
    const { f, t } = await setup({ latency: 0.1 });
    await t.play();
    f.setTime(L + 4);
    let prev = t.songTime;
    await t.setRate(0.5); // swap at T = now + 50 ms
    for (let i = 0; i < 400; i++) {
      f.advance(0.002);
      const v = t.songTime;
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
      expect(v - prev).toBeLessThan(0.004);
      prev = v;
    }
  });
});

describe("memory budget (HIGH 2)", () => {
  // 2 groups x 10 s x 1000 Hz x 1 ch x 4 B = 80,000 B of originals.
  it("clamps to the lowest feasible rate and reports it", async () => {
    const { t, eng } = await setup({ budget: 200_000 });
    expect(t.rateLimit.minRate).toBeCloseTo(0.67, 2);
    expect(t.rateLimit.reason).toMatch(/67%/);
    const eff = await t.setRate(0.25);
    expect(eff).toBeCloseTo(0.67, 2);
    expect(t.rate).toBeCloseTo(0.67, 2);
    expect(eng.calls.at(-1)!.rate).toBeCloseTo(0.67, 2);
    expect(await t.setRate(1)).toBe(1);
  });

  it("an unconstrained device is not limited", async () => {
    const { t } = await setup({ budget: 600_000_000 });
    expect(t.rateLimit.minRate).toBe(0.25);
    expect(t.rateLimit.reason).toBeNull();
    expect(await t.setRate(0.25)).toBe(0.25);
  });

  it("while playing, the old stretched set counts toward the peak: refuses what cannot fit, rate unchanged", async () => {
    const { f, t, eng } = await setup({ budget: 200_000 });
    await t.play();
    expect(await t.setRate(0.7)).toBeCloseTo(0.7); // orig 80k + new 114k = 194k fits
    const calls = eng.calls.length;
    const eff = await t.setRate(0.8); // 80k + old 114k + new 100k > 200k
    expect(eff).toBeCloseTo(0.7);
    expect(t.rate).toBeCloseTo(0.7);
    expect(eng.calls).toHaveLength(calls);
    expect(t.rateLimit.reason).toMatch(/Pause/);
    expect(await t.setRate(1)).toBe(1); // back to the originals is always allowed
    expect(f.sources.filter((s) => !s.stopped)).toHaveLength(2);
  });

  it("paused: the old copy is freed first when old + new do not fit, and the state stays consistent", async () => {
    const { t, eng } = await setup({ budget: 200_000 });
    await t.setRate(0.7);
    expect(await t.setRate(0.67)).toBeCloseTo(0.67);
    expect(eng.calls.at(-1)!.n).toBe(2);
  });

  it("an allocation failure never throws and rate matches what plays (old copy kept when it fits)", async () => {
    const { f, t, eng } = await setup({ budget: 600_000_000 });
    await t.setRate(0.8);
    eng.failNext = true;
    const eff = await t.setRate(0.5);
    expect(eff).toBeCloseTo(0.8);
    expect(t.rate).toBeCloseTo(0.8);
    await t.play();
    expect((f.sources.at(-1)!.buffer as unknown as { stretchedFor: number }).stretchedFor).toBeCloseTo(0.8);
  });

  it("a failure when the old copy had to be freed falls back to rate 1 and says so", async () => {
    const { f, t, eng } = await setup({ budget: 200_000 });
    await t.setRate(0.7);
    eng.failNext = true;
    const eff = await t.setRate(0.67);
    expect(eff).toBe(1);
    expect(t.rate).toBe(1);
    await t.play();
    expect(f.sources.at(-1)!.buffer).not.toHaveProperty("stretchedFor");
  });

  it("a failure while playing leaves the playing rate untouched", async () => {
    const { t, eng } = await setup({ budget: 600_000_000 });
    await t.play();
    eng.failNext = true;
    expect(await t.setRate(0.5)).toBe(1);
    expect(t.rate).toBe(1);
    expect(t.state).toBe("playing");
  });

  it("budget helpers: deviceMemory tiers and the feasibility maths", () => {
    expect(deviceBudgetBytes({ deviceMemory: 8 })).toBe(600_000_000);
    expect(deviceBudgetBytes({})).toBe(600_000_000);
    expect(deviceBudgetBytes({ deviceMemory: 4 })).toBe(350_000_000);
    expect(deviceBudgetBytes({ deviceMemory: 2 })).toBe(200_000_000);
    const MB = 1_000_000;
    // 5 stems x 4 min stereo grouped into 2 buffers: 169.3 MB originals, default budget.
    const orig = 2 * 240 * 44100 * 2 * 4;
    const f = lowestFeasibleRate(orig, 0, 600 * MB);
    expect(f.minRate).toBeGreaterThan(0.39);
    expect(f.minRate).toBeLessThan(0.41);
    expect(lowestFeasibleRate(orig, 0, 200 * MB).refuseAll).toBe(true); // 169 MB leaves too little on a 2 GB phone
  });
});

describe("debounce, coalescing and analysis cache (MEDIUM 3)", () => {
  it("coalesces rapid calls: one render for the last value, every promise gets the final effective rate", async () => {
    vi.useFakeTimers();
    const { f, t, eng } = await setup({ debounce: 250 });
    const a = t.setRate(0.5);
    vi.advanceTimersByTime(100);
    const b = t.setRate(0.6);
    vi.advanceTimersByTime(100);
    const c = t.setRate(0.75);
    expect(eng.calls).toHaveLength(0);
    vi.advanceTimersByTime(250);
    expect(await Promise.all([a, b, c])).toEqual([0.75, 0.75, 0.75]);
    expect(eng.calls.map((x) => x.rate)).toEqual([0.75]);
    expect(t.rate).toBe(0.75);
    // play() requested while a burst is pending waits for it
    const d = t.setRate(0.5);
    const pl = t.play();
    await Promise.resolve();
    expect(f.sources).toHaveLength(0);
    vi.advanceTimersByTime(300);
    await Promise.all([d, pl]);
    expect(t.rate).toBe(0.5);
    expect(f.sources.at(-1)!.buffer).toHaveProperty("stretchedFor", 0.5);
  });

  it("a new call during a running render cancels it and the older promise still resolves with the final rate", async () => {
    const { t, eng } = await setup();
    let release!: () => void;
    eng.delay = new Promise<void>((r) => (release = r));
    const a = t.setRate(0.5);
    await Promise.resolve();
    eng.delay = null;
    const b = t.setRate(0.8);
    release();
    expect(await Promise.all([a, b])).toEqual([0.8, 0.8]);
    expect(t.rate).toBe(0.8);
  });

  it("the song analysis is computed once per loaded song, not per rate change", async () => {
    const { t, eng } = await setup();
    await t.setRate(0.5);
    await t.setRate(0.75);
    await t.setRate(0.6);
    expect(eng.analyseCalls).toBe(1);
    expect(eng.calls.every((c) => (c.analysis as { engine: string }).engine === "fake")).toBe(true);
    await t.load([stem("a", "drums"), stem("b", "song")]);
    await t.setRate(0.5);
    expect(eng.analyseCalls).toBe(2);
  });
});

describe("engine: yielding, cancellation and clamp (MEDIUM 3, LOW 5)", () => {
  const SR = 44100;
  const peak = (a: Float32Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  it("buildReference yields in slices and stops promptly when cancelled", async () => {
    const x = new Float32Array(SR * 30);
    let yields = 0;
    const r = await buildReference(
      [[x]],
      4,
      () => {
        yields++;
      },
      () => false,
    );
    expect(r!.length).toBe(Math.ceil(x.length / 4));
    expect(yields).toBeGreaterThan(5);
    let n = 0;
    expect(await buildReference([[x]], 4, () => {}, () => ++n > 2)).toBeNull();
    expect(n).toBeLessThan(5);
  });

  it("synthesis clamps to full scale even if the input exceeds it", async () => {
    const x = Float32Array.from({ length: SR }, (_, i) => 1.6 * Math.sin(i / 9));
    const ref = (await buildReference([[x]], 4))!;
    const plan = (await computePlan(ref, 4, x.length, SR, 0.5))!;
    const out = new Float32Array(Math.ceil(x.length / 0.5));
    await synthesizeChannel(x, out, plan);
    expect(peak(out)).toBeLessThanOrEqual(1);
  });

  it("overlap-add of in-range input stays within the input peak", async () => {
    const x = Float32Array.from({ length: 2 * SR }, (_, i) => 0.99 * Math.sin(i / 7) * Math.sin(i / 3001));
    const ref = (await buildReference([[x]], 4))!;
    for (const rate of [0.5, 0.75, 1.2]) {
      const plan = (await computePlan(ref, 4, x.length, SR, rate))!;
      const out = new Float32Array(Math.ceil(x.length / rate));
      await synthesizeChannel(x, out, plan);
      expect(peak(out)).toBeLessThanOrEqual(0.99 + 1e-5);
    }
  });

  it("longest synchronous slice for a real-size render (informational)", async () => {
    const sec = 240;
    const mk = (seed: number) => {
      const a = new Float32Array(sec * SR);
      for (let i = 0; i < a.length; i++) a[i] = 0.4 * Math.sin(i / (5 + seed)) + (((i * 2654435761 + seed) >>> 0) % 1000) / 5000 - 0.1;
      return a;
    };
    const mkBuf = (ch: Float32Array[], sr = SR) =>
      ({ numberOfChannels: ch.length, length: ch[0]!.length, sampleRate: sr, duration: ch[0]!.length / sr, getChannelData: (c: number) => ch[c]! }) as unknown as AudioBuffer;
    const inputs = [mkBuf([mk(1), mk(2)]), mkBuf([mk(3), mk(4)])];
    const inner = makeYielder(8);
    let sliceStart = performance.now();
    let longest = 0;
    const measured = () => {
      const r = inner();
      if (!r) return;
      longest = Math.max(longest, performance.now() - sliceStart);
      return r.then(() => {
        sliceStart = performance.now();
      });
    };
    const eng = createWsolaEngine(undefined, measured);
    const ctx = {
      createBuffer: (n: number, len: number, sr: number) => mkBuf(Array.from({ length: n }, () => new Float32Array(len)), sr),
    } as unknown as BaseAudioContext;
    const t0 = performance.now();
    sliceStart = t0;
    const out = await eng.stretch(inputs, 0.5, ctx);
    longest = Math.max(longest, performance.now() - sliceStart);
    console.log(`full render 2 groups x 240 s @0.5: ${(performance.now() - t0).toFixed(0)} ms total, longest synchronous slice ${longest.toFixed(1)} ms; decim=${searchDecimation(SR)}`);
    expect(out).toHaveLength(2);
    expect(longest).toBeLessThan(250);
  }, 60000);
});
