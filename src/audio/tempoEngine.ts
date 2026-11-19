/**
 * TempoEngine: the swappable "change speed, keep pitch" strategy used by the transport.
 *
 * Contract: stretch(buffers, rate) returns one AudioBuffer per input, same order, same channel count and sample
 * rate, with duration ~= input.duration / rate, and EVERY output uses the same time map (output time t <-> input
 * time t * rate) so stems stay aligned with each other. The default engine pre-renders WSOLA-stretched buffers
 * (see tempoEngineCore.ts and docs/m5-audio-report.md for why this was chosen over media elements / a worklet).
 */
import {
  DEFAULT_WSOLA,
  buildReference,
  computePlan,
  makeYielder,
  outputLength,
  searchDecimation,
  synthesizeChannel,
  type WsolaParams,
  type Yielder,
} from "./tempoEngineCore";

/** Opaque per-song analysis (engine specific), computed once and reused for every rate change of that song. */
export interface TempoAnalysis {
  readonly engine: string;
}

export interface TempoStretchOptions {
  /** Result of analyse() for the same `input` buffers; skips the per-call analysis pass. */
  analysis?: TempoAnalysis | null;
  /** Polled during the work; when it returns true the engine stops and resolves with null. */
  isCancelled?: () => boolean;
  /** 0..1 */
  onProgress?: (fraction: number) => void;
}

export interface TempoEngine {
  readonly name: string;
  /** Optional rate-independent pre-pass over the song's buffers (WSOLA: the mono similarity reference). */
  analyse?(input: readonly AudioBuffer[], opts?: { isCancelled?: () => boolean }): Promise<TempoAnalysis | null>;
  stretch(
    input: readonly AudioBuffer[],
    rate: number,
    ctx: Pick<BaseAudioContext, "createBuffer">,
    opts?: TempoStretchOptions,
  ): Promise<AudioBuffer[] | null>;
}

export const MIN_RATE = 0.25;
export const MAX_RATE = 1.2;

interface WsolaAnalysis extends TempoAnalysis {
  engine: "wsola-prerender";
  decim: number;
  ref: Float32Array;
}

export function createWsolaEngine(params: WsolaParams = DEFAULT_WSOLA, yielder: Yielder = makeYielder()): TempoEngine {
  const channelsOf = (input: readonly AudioBuffer[]) =>
    input.map((b) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)));
  const analyse = async (input: readonly AudioBuffer[], opts: { isCancelled?: () => boolean } = {}): Promise<WsolaAnalysis | null> => {
    const decim = searchDecimation(input[0]?.sampleRate ?? 44100);
    const ref = await buildReference(channelsOf(input), decim, yielder, opts.isCancelled);
    return ref ? { engine: "wsola-prerender", decim, ref } : null;
  };
  return {
    name: "wsola-prerender",
    analyse,
    async stretch(input, rate, ctx, opts = {}) {
      if (!input.length) return [];
      const isCancelled = opts.isCancelled ?? (() => false);
      const sr = input[0]!.sampleRate;
      const chans = channelsOf(input);
      const inputLen = input.reduce((m, b) => Math.max(m, b.length), 0);
      const given = opts.analysis as WsolaAnalysis | null | undefined;
      const an = given && given.engine === "wsola-prerender" ? given : await analyse(input, { isCancelled });
      if (!an) return null;
      const { decim, ref } = an;
      const plan = await computePlan(ref, decim, inputLen, sr, rate, params, yielder, isCancelled);
      if (!plan) return null;
      opts.onProgress?.(0.5);
      const out: AudioBuffer[] = [];
      for (let i = 0; i < input.length; i++) {
        const b = input[i]!;
        const ob = ctx.createBuffer(b.numberOfChannels, outputLength(b.length, rate), b.sampleRate);
        for (let c = 0; c < b.numberOfChannels; c++) {
          const ok = await synthesizeChannel(chans[i]![c]!, ob.getChannelData(c), plan, yielder, isCancelled);
          if (!ok) return null; // partially built buffers are dropped
        }
        out.push(ob);
        opts.onProgress?.(0.5 + (0.5 * (i + 1)) / input.length);
      }
      return out;
    },
  };
}

let defaultEngine: TempoEngine | null = null;
export function getDefaultTempoEngine(): TempoEngine {
  return (defaultEngine ??= createWsolaEngine());
}
