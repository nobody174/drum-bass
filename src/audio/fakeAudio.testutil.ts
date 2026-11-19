/** Minimal fake AudioContext with a manual clock, for headless timing tests. Not a sound test. */
export interface FakeSource {
  buffer: { duration: number } | null;
  when?: number;
  offset?: number;
  stopped: boolean;
  stopAt?: number;
  loop?: boolean;
  loopStart?: number;
  loopEnd?: number;
  gainNode?: FakeGain;
  onended: (() => void) | null;
}
export interface FakeGain {
  gain: {
    value: number;
    target?: number;
    setTargetAtTime(v: number, t: number, tc: number): void;
    setValueAtTime(v: number, t: number): void;
    linearRampToValueAtTime(v: number, t: number): void;
    exponentialRampToValueAtTime(v: number, t: number): void;
    cancelScheduledValues(t: number): void;
  };
  connect(n: unknown): unknown;
  disconnect(): void;
}

export const FAKE_SR = 1000;

export function makeFakeCtx(opts: { state?: AudioContextState; durations?: Record<string, number> } = {}) {
  let now = 0;
  const f = {
    sources: [] as FakeSource[],
    oscStarts: [] as number[],
    oscFreqs: [] as number[],
    gains: [] as FakeGain[],
    resumeCalls: 0,
    decodeIndex: 0,
    resumeFails: false,
    decodeFails: new Set<number>(),
    nextDurations: [] as number[],
    /** Optional sample data per decode index (mono). Default: silence of nextDurations/10 s. Fake sample rate is 1000 Hz. */
    nextData: [] as (Float32Array | undefined)[],
    buffersCreated: 0,
    setTime(t: number) {
      now = t;
    },
    advance(dt: number) {
      now += dt;
    },
    ctx: null as unknown as AudioContext,
  };
  const mkGain = (): FakeGain => {
    const g: FakeGain = {
      gain: {
        value: 1,
        setTargetAtTime(v) {
          g.gain.target = v;
        },
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
        cancelScheduledValues() {},
      },
      connect: (n) => n,
      disconnect() {},
    };
    f.gains.push(g);
    return g;
  };
  let state: AudioContextState = opts.state ?? "running";
  const ctx = {
    get currentTime() {
      return now;
    },
    get state() {
      return state;
    },
    destination: {},
    baseLatency: 0.01,
    createGain: mkGain,
    createBufferSource() {
      const s: FakeSource = {
        buffer: null,
        stopped: false,
        onended: null,
        connect(n: FakeGain) {
          s.gainNode = n;
          return n;
        },
        disconnect() {},
        start(when: number, offset = 0) {
          s.when = when;
          s.offset = offset;
        },
        stop(when?: number) {
          s.stopped = true;
          s.stopAt = when;
        },
      } as unknown as FakeSource;
      f.sources.push(s);
      return s;
    },
    createOscillator() {
      const o = {
        type: "sine",
        frequency: { value: 0 },
        onended: null as (() => void) | null,
        connect: (n: unknown) => n,
        disconnect() {},
        start(t: number) {
          f.oscStarts.push(t);
          f.oscFreqs.push(o.frequency.value);
        },
        stop() {},
      };
      return o;
    },
    async resume() {
      f.resumeCalls++;
      if (f.resumeFails) throw new Error("NotAllowedError");
      state = "running";
    },
    createBuffer(channels: number, length: number, sampleRate: number) {
      f.buffersCreated++;
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c: number) => data[c]! };
    },
    async decodeAudioData(_data: ArrayBuffer) {
      const i = f.decodeIndex++;
      if (f.decodeFails.has(i)) throw new Error("EncodingError");
      const given = f.nextData[i];
      const len = given ? given.length : Math.round((f.nextDurations[i] ?? 10) * FAKE_SR);
      const b = ctx.createBuffer(1, len, FAKE_SR);
      if (given) b.getChannelData(0).set(given);
      f.buffersCreated--; // decoded buffers are not counted as engine/group allocations
      return b;
    },
  };
  f.ctx = ctx as unknown as AudioContext;
  return f;
}

export const fakeBlob = (): Blob => ({ arrayBuffer: async () => new ArrayBuffer(8) }) as unknown as Blob;

/** TempoEngine stand-in: no DSP, just returns buffers of duration/rate and records calls. */
export function makeFakeTempoEngine() {
  const calls: { rate: number; n: number; analysis?: unknown }[] = [];
  const e = {
    name: "fake",
    calls,
    analyseCalls: 0,
    failNext: false, // make the next stretch() throw (allocation failure)
    async analyse() {
      e.analyseCalls++;
      return { engine: "fake" };
    },
    delay: null as Promise<void> | null, // set to hold stretch() until resolved
    async stretch(input: readonly { duration: number }[], rate: number, _ctx: unknown, opts?: { isCancelled?: () => boolean; analysis?: unknown }) {
      calls.push({ rate, n: input.length, analysis: opts?.analysis });
      if (e.delay) await e.delay;
      if (e.failNext) {
        e.failNext = false;
        throw new RangeError("Array buffer allocation failed");
      }
      if (opts?.isCancelled?.()) return null;
      return input.map((b) => ({ duration: b.duration / rate, stretchedFor: rate })) as unknown as AudioBuffer[];
    },
  };
  return e;
}
