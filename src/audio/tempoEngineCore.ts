/**
 * WSOLA (waveform-similarity overlap-add) time stretching, pure functions (no Web Audio, no DOM).
 *
 * Key property for a multi-stem player: the splice positions ("plan") are computed ONCE from a mono reference
 * (sum of all stems) and then applied identically to every stem. All stems therefore get exactly the same
 * time map and stay sample-aligned with each other, which independent per-stem WSOLA would not guarantee.
 *
 * Time map: output sample j corresponds to input sample j * rate (rate < 1 = slower = longer output).
 * Every output frame reads the input at its nominal position plus a search offset within +-tolSec, so the local
 * timing error against the ideal map is bounded by tolSec (it never accumulates).
 *
 * Known weakness (inherent to WSOLA): at strong slow-downs a sharp transient is covered by several overlapping
 * frames and can sound smeared or doubled by up to (window/2)*(1-rate). Hence the short default window.
 */

export interface WsolaParams {
  /** Frame length in seconds (hop is half of it). Shorter = tighter transients, worse bass. */
  winSec: number;
  /** Search tolerance in seconds (max deviation from the ideal time map). */
  tolSec: number;
}

export const DEFAULT_WSOLA: WsolaParams = { winSec: 0.024, tolSec: 0.006 };

export interface WsolaPlan {
  /** Input sample index where frame k starts (may be negative at the beginning). Frame k lands at (k-1)*hop; nominal start = k*hop*rate - hop. */
  starts: Int32Array;
  win: number;
  hop: number;
  rate: number;
}

/** Called regularly inside long loops so the caller can yield to the event loop. May return a promise. */
export type Yielder = () => Promise<void> | void;

export const noYield: Yielder = () => {};

/** Yields to the event loop (setTimeout 0) whenever `budgetMs` of work has passed since the last yield. */
export function makeYielder(budgetMs = 8): Yielder {
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  let last = now();
  return () => {
    if (now() - last < budgetMs) return;
    return new Promise<void>((resolve) =>
      setTimeout(() => {
        last = now();
        resolve();
      }, 0),
    );
  };
}

/** Decimation factor used for the similarity search (about 11-12 kHz reference). */
export const searchDecimation = (sampleRate: number): number => Math.max(1, Math.round(sampleRate / 11025));

/**
 * Mono, decimated reference: the sum of every stem (channels averaged, `decim` samples box-averaged).
 * `stems[i][c]` is channel c of stem i. Length = ceil(longest / decim).
 */
export async function buildReference(
  stems: readonly (readonly Float32Array[])[],
  decim: number,
  yielder: Yielder = noYield,
  isCancelled: () => boolean = () => false,
): Promise<Float32Array | null> {
  let longest = 0;
  for (const st of stems) for (const ch of st) longest = Math.max(longest, ch.length);
  const out = new Float32Array(Math.ceil(longest / decim));
  const CHUNK = 1 << 15; // reference samples between yield points (about 0.4 M input samples at decim 4... bounded slice)
  for (const st of stems) {
    const nch = st.length;
    if (!nch) continue;
    const scale = 1 / (decim * nch);
    for (const ch of st) {
      const full = Math.floor(ch.length / decim);
      for (let i = 0; i < full; i++) {
        if ((i & (CHUNK - 1)) === 0) {
          await yielder();
          if (isCancelled()) return null;
        }
        let sum = 0;
        const base = i * decim;
        for (let d = 0; d < decim; d++) sum += ch[base + d]!;
        out[i] = out[i]! + sum * scale;
      }
      if (full * decim < ch.length) {
        let sum = 0;
        for (let p = full * decim; p < ch.length; p++) sum += ch[p]!;
        out[full] = out[full]! + sum * scale;
      }
    }
  }
  return out;
}

export function outputLength(inputLen: number, rate: number): number {
  return Math.max(1, Math.ceil(inputLen / rate));
}

/** Normalised cross-correlation of ref[0..L) against x[c..c+L). */
function score(x: Float32Array, c: number, r: Float32Array, rs: number, L: number): number {
  let dot = 0;
  let en = 0;
  for (let i = 0; i < L; i++) {
    const v = x[c + i]!;
    dot += v * r[rs + i]!;
    en += v * v;
  }
  return dot / Math.sqrt(en + 1e-9);
}

/**
 * Computes the splice plan for stretching `inputLen` samples at `rate`.
 * `ref` is the reference from buildReference with the same `decim`.
 */
export async function computePlan(
  ref: Float32Array,
  decim: number,
  inputLen: number,
  sampleRate: number,
  rate: number,
  params: WsolaParams = DEFAULT_WSOLA,
  yielder: Yielder = noYield,
  isCancelled: () => boolean = () => false,
): Promise<WsolaPlan | null> {
  const win = Math.max(8, Math.round(params.winSec * sampleRate) & ~1);
  const hop = win / 2;
  const outLen = outputLength(inputLen, rate);
  const frames = Math.ceil(outLen / hop) + 1;
  const starts = new Int32Array(frames);
  const L = Math.max(1, Math.floor(hop / decim));
  const tolD = Math.max(1, Math.round((params.tolSec * sampleRate) / decim));
  const COARSE = 3;

  for (let k = 0; k < frames; k++) {
    // Centre-aligned time map: output frame centre (o + hop) <-> input frame centre (o + hop) * rate, so the
    // overlapping copies of a transient scatter symmetrically around the ideal position instead of all before it.
    const nominal = Math.round(k * hop * rate - hop);
    starts[k] = nominal;
    if (k < 2 || nominal < 0) continue;
    if ((k & 63) === 0) {
      await yielder();
      if (isCancelled()) return null;
    }
    const rs = Math.round((starts[k - 1]! + hop) / decim); // natural continuation of the previous frame
    const nomD = Math.round(nominal / decim);
    const lo = Math.max(0, nomD - tolD);
    const hi = Math.min(ref.length - L, nomD + tolD);
    if (rs < 0 || rs + L > ref.length || lo > hi) continue;
    // Coarse search (step COARSE, always including the nominal position), then refine +-(COARSE-1).
    const center = Math.min(Math.max(nomD, lo), hi);
    let best = center;
    let bestScore = score(ref, center, ref, rs, L);
    for (let c = lo; c <= hi; c += COARSE) {
      const s = score(ref, c, ref, rs, L);
      if (s > bestScore + 1e-12) {
        bestScore = s;
        best = c;
      }
    }
    const rlo = Math.max(lo, best - (COARSE - 1));
    const rhi = Math.min(hi, best + (COARSE - 1));
    for (let c = rlo; c <= rhi; c++) {
      const s = score(ref, c, ref, rs, L);
      if (s > bestScore + 1e-12) {
        bestScore = s;
        best = c;
      }
    }
    starts[k] = nominal + (best - nomD) * decim;
  }
  return { starts, win, hop, rate };
}

/** Overlap-adds one channel into `out` (zero-initialised, length = this stem's output length). */
export async function synthesizeChannel(
  input: Float32Array,
  out: Float32Array,
  plan: WsolaPlan,
  yielder: Yielder = noYield,
  isCancelled: () => boolean = () => false,
): Promise<boolean> {
  const { starts, win, hop } = plan;
  const w = new Float32Array(win);
  for (let i = 0; i < win; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win); // periodic Hann: sums to 1 at 50% overlap
  const outLen = out.length;
  const inLen = input.length;
  for (let k = 0; k < starts.length; k++) {
    const o = (k - 1) * hop;
    if (o >= outLen) break;
    if ((k & 63) === 0) {
      await yielder();
      if (isCancelled()) return false;
    }
    const s = starts[k]!;
    const i0 = Math.max(0, -o, -s);
    const i1 = Math.min(win, outLen - o, inLen - s);
    for (let i = i0; i < i1; i++) out[o + i] = out[o + i]! + w[i]! * input[s + i]!;
  }
  // Final clamp. Overlap-add is a convex combination of input samples (the windows sum to 1), so it cannot exceed the
  // input peak, but float rounding at the edges and inputs that already exceed full scale (decoded lossy files,
  // intersample peaks) must not leave the stretched path louder than the DAC would allow at rate 1.
  for (let i = 0; i < outLen; i++) {
    if ((i & 0x3ffff) === 0 && i > 0) {
      await yielder();
      if (isCancelled()) return false;
    }
    const v = out[i]!;
    if (v > 1) out[i] = 1;
    else if (v < -1) out[i] = -1;
  }
  return true;
}
