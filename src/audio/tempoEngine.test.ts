import { describe, expect, it } from "vitest";
import { createWsolaEngine } from "./tempoEngine";
import { buildReference, computePlan, noYield, outputLength, searchDecimation } from "./tempoEngineCore";

const SR = 44100;

/** Plain-object AudioBuffer stand-in (the engine only uses these members). */
function buf(chs: Float32Array[]): AudioBuffer {
  return {
    numberOfChannels: chs.length,
    length: chs[0]!.length,
    sampleRate: SR,
    duration: chs[0]!.length / SR,
    getChannelData: (c: number) => chs[c]!,
  } as unknown as AudioBuffer;
}
const ctx = {
  createBuffer: (n: number, len: number, sr: number) => buf(Array.from({ length: n }, () => new Float32Array(len))).constructor && {
    numberOfChannels: n,
    length: len,
    sampleRate: sr,
    duration: len / sr,
    getChannelData: ((d) => (c: number) => d[c]!)(Array.from({ length: n }, () => new Float32Array(len))),
  },
} as unknown as BaseAudioContext;
const engine = createWsolaEngine(undefined, noYield);

const sine = (freq: number, sec: number, amp = 0.8) => Float32Array.from({ length: Math.round(sec * SR) }, (_, i) => amp * Math.sin((2 * Math.PI * freq * i) / SR));

function zeroCrossFreq(x: Float32Array, from: number, to: number): number {
  let n = 0;
  for (let i = from + 1; i < to; i++) if (x[i - 1]! < 0 && x[i]! >= 0) n++;
  return n / ((to - from) / SR);
}
const rms = (x: Float32Array, from: number, to: number) => Math.sqrt(x.slice(from, to).reduce((a, v) => a + v * v, 0) / (to - from));

describe("WSOLA tempo engine (offline DSP, headless: measures pitch/length/alignment, NOT sound quality)", () => {
  for (const rate of [0.5, 0.75, 1.2]) {
    it(`keeps pitch and level at rate ${rate}, output length = input / rate`, async () => {
      const x = sine(440, 3);
      const [y] = (await engine.stretch([buf([x])], rate, ctx))!;
      const out = y!.getChannelData(0);
      expect(out.length).toBe(outputLength(x.length, rate));
      const a = Math.round(0.5 * SR);
      const b = out.length - Math.round(0.5 * SR);
      expect(Math.abs(zeroCrossFreq(out, a, b) - 440)).toBeLessThan(4); // pitch unchanged (a resample would give 440/rate)
      expect(rms(out, a, b)).toBeGreaterThan(0.8 * 0.7071 * 0.95);
      expect(rms(out, a, b)).toBeLessThan(0.8 * 0.7071 * 1.05);
    });
  }

  it("applies the identical time map to every stem (sample aligned, linear)", async () => {
    // Noise-like source so the similarity search makes non-trivial choices.
    let seed = 1;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
    const n = Float32Array.from({ length: 2 * SR }, (_, i) => rnd() * 0.3 + 0.5 * Math.sin(i / 20));
    const a = buf([n]);
    const b = buf([Float32Array.from(n, (v) => v * 0.5)]);
    const c = buf([n, Float32Array.from(n, (v) => -v)]);
    const [oa, ob, oc] = (await engine.stretch([a, b, c], 0.6, ctx))!;
    const A = oa!.getChannelData(0);
    const B = ob!.getChannelData(0);
    for (let i = 0; i < A.length; i += 97) expect(B[i]!).toBeCloseTo(A[i]! * 0.5, 5);
    const C1 = oc!.getChannelData(1);
    for (let i = 0; i < A.length; i += 97) expect(C1[i]!).toBeCloseTo(-A[i]!, 5);
  });

  it("keeps event timing within the search tolerance (energy centroid of each click)", async () => {
    const x = new Float32Array(6 * SR);
    const clicks = [0.5, 1.5, 2.5, 3.5, 4.5];
    for (const t of clicks) for (let k = 0; k < 40; k++) x[Math.round(t * SR) + k] = (k % 2 ? -1 : 1) * 0.9 * Math.exp(-k / 10);
    for (const rate of [0.5, 0.75]) {
      const [y] = (await engine.stretch([buf([x])], rate, ctx))!;
      const out = y!.getChannelData(0);
      for (const t of clicks) {
        const lo = Math.round((t / rate - 0.15) * SR);
        const hi = Math.round((t / rate + 0.15) * SR);
        let e = 0;
        let m = 0;
        for (let i = lo; i < hi; i++) {
          const v = out[i]! * out[i]!;
          e += v;
          m += v * i;
        }
        expect(e).toBeGreaterThan(0);
        const centroidSec = m / e / SR;
        expect(Math.abs(centroidSec - t / rate)).toBeLessThan(0.008); // search tol is 6 ms
      }
    }
  });

  it("is cancellable and reports empty input", async () => {
    expect(await engine.stretch([], 0.5, ctx)).toEqual([]);
    const x = sine(220, 5);
    let calls = 0;
    const r = await engine.stretch([buf([x])], 0.5, ctx, { isCancelled: () => ++calls > 3 });
    expect(r).toBeNull();
  });

  it("plan cost: 4 minutes of reference at 50% (informational, must stay in the low seconds on desktop)", async () => {
    const sec = 240;
    const decim = searchDecimation(SR);
    const ref = new Float32Array(Math.ceil((sec * SR) / decim));
    for (let i = 0; i < ref.length; i++) ref[i] = Math.sin(i / 7) * Math.sin(i / 1999) + ((i * 2654435761) % 1000) / 8000;
    const t0 = performance.now();
    const plan = await computePlan(ref, decim, sec * SR, SR, 0.5);
    const ms = performance.now() - t0;
    expect(plan!.starts.length).toBeGreaterThan(20000);
    console.log(`computePlan 240 s @0.5: ${ms.toFixed(0)} ms for ${plan!.starts.length} frames`);
    expect(ms).toBeLessThan(15000);
    expect((await buildReference([[new Float32Array(10)]], 4))!.length).toBe(3);
  });
});
