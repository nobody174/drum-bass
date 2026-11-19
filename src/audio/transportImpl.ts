/**
 * Web Audio implementation of the Transport contract.
 *
 * Timing model: all positions derive from AudioContext.currentTime. While playing,
 *   songTime = (ctx.currentTime - anchorCtxTime) + anchorSongTime - outputLatencySec
 * where the anchor is set every time the sources are (re)started. Audio position of a stem
 * for a given song time is `songTime + delayMs/1000` (song.ini delay: positive = the chart is
 * delayed relative to the audio, so chart time 0 sits `delay` seconds into the audio).
 * Buffer sources are one-shot, so they are recreated on every play/seek/resume; mix changes only
 * move the per-stem gains and never touch the sources.
 *
 * Playback speed (M5): `rate` chart-seconds pass per real second, so the formula becomes
 *   songTime = (ctx.currentTime - latency - anchorCtx) * rate + anchorSong      (then loop-wrapped)
 * Speed changes use pre-stretched buffers from a TempoEngine (pitch preserved, identical time map for all stems);
 * buffer position = (song time + delay) / rate. A speed change while playing swaps the sources at a scheduled
 * audio-clock time T (old stop(T), new start(T)), so the position is continuous. The A-B loop uses the native
 * AudioBufferSourceNode loop (loopStart/loopEnd), which wraps sample-accurately on the audio thread.
 */
import type { ImportedAudio, StemRole } from "../chart/types";
import { createBeatGrid, type BeatGrid, type TempoPoint } from "../chart/tempo";
import { ClickGroup, countInBeats } from "./click";
import { groupStemsByMix, planMix, softLimit } from "./stems";
import { MAX_RATE, MIN_RATE, getDefaultTempoEngine, type TempoAnalysis, type TempoEngine } from "./tempoEngine";
import { deviceBudgetBytes, lowestFeasibleRate, pcmBytes, rateLimitReason } from "./tempoBudget";
import type { MixMode, Transport, TransportState } from "./transport";

export interface TransportImpl extends Transport {
  readonly mix: MixMode;
  /** False when `nodrums` cannot remove drums (only a full mix, or nothing but drums). */
  readonly nodrumsAvailable: boolean;
  /** False when there is no drums stem. */
  readonly drumsonlyAvailable: boolean;
  /** Seconds subtracted from songTime to account for output latency. Calibration is M4. */
  outputLatencySec: number;
  readonly context: AudioContext;
  /**
   * Chart tempo map used by the "clickonly" mix: a metronome is scheduled on the audio clock for the whole
   * song (accent on beat 1, tempo changes honoured). Without it clickonly is silent after the count-in.
   */
  setClickTrack(track: { points: readonly TempoPoint[]; beatsPerBar?: number } | null): void;
  /**
   * Metronome during play for the non-clickonly mixes (M4 setting). Uses the same click track as "clickonly",
   * so the two can never double up. Takes effect immediately when playing.
   */
  setMetronome(on: boolean): void;
}

/** Lead between "now" and the first scheduled sample, so the start is sample-accurate. */
export const START_LEAD_SEC = 0.05;
const GAIN_RAMP = 0.01;
/** Click-track scheduling: how far ahead of the audio clock ticks are created, and how often we top up. */
const CLICK_LOOKAHEAD_SEC = 0.5;
const CLICK_PUMP_MS = 50;

let shared: AudioContext | null = null;

/** Lazily creates the app-wide AudioContext for playback. */
export function getSharedAudioContext(): AudioContext {
  if (shared && shared.state !== "closed") return shared;
  const Ctor: typeof AudioContext | undefined =
    (globalThis as { AudioContext?: typeof AudioContext }).AudioContext ??
    (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) throw new Error("Web Audio is not supported in this browser.");
  shared = new Ctor({ latencyHint: "interactive" });
  return shared;
}

/** Browser-reported output latency (seconds), a starting point for M4 calibration. */
export function reportedOutputLatencySec(ctx: AudioContext): number {
  const c = ctx as AudioContext & { outputLatency?: number };
  const v = c.outputLatency ?? ctx.baseLatency ?? 0;
  return Number.isFinite(v) && v > 0 ? v : 0;
}

interface Stem {
  name: string;
  role: StemRole;
}

/**
 * Stems that share the same gain in every mix mode are summed into ONE buffer at load (usually: drums, and everything
 * else), so playback and tempo stretching only ever hold/process a handful of buffers instead of one per stem.
 */
interface Group {
  members: number[];
  gains: Record<MixMode, number>;
  orig: AudioBuffer;
  gain: GainNode;
}

const chanOf = (b: AudioBuffer, c: number): Float32Array => b.getChannelData(Math.min(c, b.numberOfChannels - 1));

/** dst += src (channel-wise; a mono source feeds every destination channel). Does not grow dst. */
function addInto(dst: AudioBuffer, src: AudioBuffer): void {
  const n = Math.min(dst.length, src.length);
  for (let c = 0; c < dst.numberOfChannels; c++) {
    const d = dst.getChannelData(c);
    const x = chanOf(src, c);
    for (let i = 0; i < n; i++) d[i] = d[i]! + x[i]!;
  }
}

/** Returns a buffer at least as long / wide as both inputs, holding `a` (reuses `a` when it already fits). */
function growTo(ctx: BaseAudioContext, a: AudioBuffer, len: number, channels: number): AudioBuffer {
  if (a.length >= len && a.numberOfChannels >= channels) return a;
  const out = ctx.createBuffer(Math.max(a.numberOfChannels, channels), Math.max(a.length, len), a.sampleRate);
  for (let c = 0; c < out.numberOfChannels; c++) out.getChannelData(c).set(chanOf(a, c));
  return out;
}

export interface TransportOptions {
  /** Pitch-preserving stretcher; defaults to the WSOLA pre-render engine. Injectable for tests/swapping. */
  tempoEngine?: TempoEngine;
  /** Cap for decoded originals + stretched copies. Default: 600 MB, 350 MB if deviceMemory <= 4, 200 MB if <= 2. */
  memoryBudgetBytes?: number;
  /** setRate calls closer together than this are coalesced (last one wins). Default 250 ms; 0 = apply immediately. */
  rateDebounceMs?: number;
}

type LoopRange = { start: number; end: number };
interface Anchor {
  ctx: number;
  song: number;
  rate: number;
  armed: boolean;
  loop: LoopRange | null;
  /** Wrap count at this anchor (see totalWraps). */
  base: number;
  /** False for a regime that belongs to a replaced loop: its wraps are not counted. */
  count: boolean;
}

const LOOP_WATCH_MS = 25;
const RATE_EPS = 1e-3;
const LOOP_EPS = 1e-6;

/** Maps an un-wrapped chart position into the loop (only when the sources were started with the loop armed). */
function wrapIntoLoop(raw: number, armed: boolean, loop: LoopRange | null): number {
  if (armed && loop && raw >= loop.end) return loop.start + ((raw - loop.start) % (loop.end - loop.start));
  return raw;
}

export function createTransport(injected?: AudioContext, options: TransportOptions = {}): TransportImpl {
  let ctxRef: AudioContext | null = injected ?? null;
  const getCtx = (): AudioContext => (ctxRef ??= getSharedAudioContext());
  const engine = options.tempoEngine ?? getDefaultTempoEngine();

  let master: GainNode | null = null;
  let clicks: ClickGroup | null = null;
  let trackClicks: ClickGroup | null = null;
  let clickBus: GainNode | null = null;
  const ensureGraph = (): AudioContext => {
    const ctx = getCtx();
    if (!master) {
      master = ctx.createGain();
      master.connect(ctx.destination);
      clickBus = ctx.createGain();
      clickBus.connect(master);
      clicks = new ClickGroup(ctx, clickBus);
      trackClicks = new ClickGroup(ctx, clickBus);
    }
    return ctx;
  };

  let state: TransportState = "empty";
  let stems: Stem[] = [];
  let groups: Group[] = [];
  let delaySec = 0;
  let mix: MixMode = "full";
  let metronome = false;
  let latency = 0;
  let sources: { src: AudioBufferSourceNode; idx: number }[] = [];
  let gen = 0; // bumped whenever sources are stopped; stale onended callbacks are ignored
  let token = 0; // bumped on pause/seek/dispose/load; aborts a play() waiting on resume()
  let anchorCtx = 0;
  let anchorSong = 0;
  let prevAnchor: Anchor | null = null; // only during the lead of a gapless rate swap
  let pausedPos = 0;
  let countIn: { beats: number; bpm: number } | null = null;
  let grid: BeatGrid | null = null;
  let clickTimer: ReturnType<typeof setInterval> | null = null;
  const endedCbs = new Set<() => void>();

  // Speed. `rate` is the applied (logical) speed; `bufRate` the speed the buffers in use were rendered for.
  let rate = 1;
  let bufRate = 1;
  let stretched: AudioBuffer[] | null = null; // null = play the decoded originals (rate 1)
  let stretchedBytes = 0; // estimate of the stretched set (buffers are not inspected)
  let rateTok = 0; // newest setRate call wins
  const budgetBytes = options.memoryBudgetBytes ?? deviceBudgetBytes();
  const debounceMs = options.rateDebounceMs ?? 250;
  let desiredRate = 1;
  let rateWaiters: ((effective: number) => void)[] = [];
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let rateBusy: Promise<void> | null = null; // a setRate burst is pending/rendering
  let rateBusyDone: (() => void) | null = null;
  let rateBlocksPlay = false; // burst started while not playing: play() waits for it
  let analysis: TempoAnalysis | null = null; // rate-independent pre-pass, cached per loaded song

  // A-B loop (chart seconds).
  let loop: LoopRange | null = null;
  let loopArmed = false; // sources of the current run were started with loop=true
  let baseWraps = 0; // wraps (since setLoop) already behind the current anchor
  let fired = 0; // wraps announced through onLoop
  let loopTimer: ReturnType<typeof setInterval> | null = null;
  const loopCbs = new Set<(info: { startSec: number; endSec: number; wraps: number }) => void>();

  const durationSec = (): number => groups.reduce((m, g) => Math.max(m, g.orig.duration), 0) - delaySec;
  const finiteOr0 = (n: number) => (Number.isFinite(n) ? n : 0);
  const bufOf = (g: number): AudioBuffer => stretched?.[g] ?? groups[g]!.orig;
  /** Buffer seconds per chart/audio second for the buffers currently in use. */
  const bufScale = (): number => (stretched ? 1 / bufRate : 1);

  /** Chart position at audio-clock time `t` (no latency, loop-wrapped). */
  function songAt(t: number): number {
    if (prevAnchor && t < anchorCtx) {
      const p = prevAnchor;
      return wrapIntoLoop(p.song + (t - p.ctx) * p.rate, p.armed, p.loop);
    }
    return wrapIntoLoop(anchorSong + (t - anchorCtx) * rate, loopArmed, loop);
  }
  const chartNow = (): number => songAt(getCtx().currentTime);

  function currentSongTime(): number {
    if (state === "playing") {
      const eff = getCtx().currentTime - latency;
      if (prevAnchor && eff >= anchorCtx) prevAnchor = null; // the old regime is needed until the HEARD position passes the anchor
      return songAt(eff);
    }
    if (state === "ended") return durationSec();
    return pausedPos;
  }

  function applyGains(immediate: boolean): void {
    if (!groups.length) return;
    const ctx = getCtx();
    for (const grp of groups) {
      const g = grp.gains[mix];
      if (immediate) {
        grp.gain.gain.value = g;
      } else {
        grp.gain.gain.cancelScheduledValues?.(ctx.currentTime);
        grp.gain.gain.setTargetAtTime(g, ctx.currentTime, GAIN_RAMP / 3);
      }
    }
  }

  function stopSources(): void {
    gen++;
    for (const { src } of sources) {
      src.onended = null;
      try {
        src.stop();
      } catch {
        /* never started or already stopped */
      }
      try {
        src.disconnect();
      } catch {
        /* ignore */
      }
    }
    sources = [];
    prevAnchor = null;
    clicks?.cancelAll();
    stopClickTrack();
    stopLoopWatch();
  }

  function stopClickTrack(): void {
    if (clickTimer !== null) clearInterval(clickTimer);
    clickTimer = null;
    trackClicks?.cancelAll();
  }

  function stopLoopWatch(): void {
    if (loopTimer !== null) clearInterval(loopTimer);
    loopTimer = null;
  }

  /** Wraps passed by the (heard) position at effective time `effT` inside one anchor regime. */
  function passesIn(ctxT: number, song: number, r: number, armed: boolean, lp: LoopRange | null, effT: number): number {
    if (!armed || !lp) return 0;
    const raw = song + (effT - ctxT) * r;
    if (raw < lp.end) return 0;
    return 1 + Math.floor((raw - lp.end) / (lp.end - lp.start));
  }

  /**
   * Total wraps since setLoop as seen by songTime at effective time `effT` (= ctx time minus output latency).
   * It increments at exactly the instant songTime wraps, so it can be read synchronously (no 25 ms poll).
   */
  function totalWraps(effT: number): number {
    if (prevAnchor && effT < anchorCtx) {
      const p = prevAnchor;
      return p.count ? p.base + passesIn(p.ctx, p.song, p.rate, p.armed, p.loop, effT) : 0;
    }
    return baseWraps + passesIn(anchorCtx, anchorSong, rate, loopArmed, loop, effT);
  }

  /** Announces wraps that songTime has already passed (onLoop). */
  function announceWraps(): void {
    if (!loop || state !== "playing") return;
    const total = totalWraps(getCtx().currentTime - latency);
    while (fired < total) {
      fired++;
      const info = { startSec: loop.start, endSec: loop.end, wraps: fired };
      for (const cb of [...loopCbs]) {
        try {
          cb(info);
        } catch {
          /* listener errors must not break the transport */
        }
      }
    }
  }

  /** Freezes the wrap count at "now" before anchors are replaced (pause/seek), announcing what has passed. */
  function foldWraps(): void {
    if (state !== "playing" || !loop) return;
    announceWraps();
    baseWraps = totalWraps(getCtx().currentTime - latency);
    fired = Math.max(fired, baseWraps);
  }

  function loopWatch(): void {
    announceWraps();
  }

  function startLoopWatch(): void {
    stopLoopWatch();
    if (loopArmed) loopTimer = setInterval(loopWatch, LOOP_WATCH_MS);
  }

  /** Metronome from chart time `from` (anchored by anchorCtx/anchorSong/rate), wrapping with the loop. Only in clickonly/metronome. */
  function startClickTrack(from: number): void {
    stopClickTrack();
    if ((mix !== "clickonly" && !metronome) || !grid || !trackClicks) return;
    const g = grid;
    const group = trackClicks;
    const end = durationSec();
    const lp = loopArmed ? loop : null;
    let pass = 0;
    let next = g.firstBeatAtOrAfter(Math.max(0, from));
    const ctxOf = (songT: number): number =>
      pass === 0 || !lp
        ? anchorCtx + (songT - anchorSong) / rate
        : anchorCtx + (lp.end - anchorSong + (pass - 1) * (lp.end - lp.start) + (songT - lp.start)) / rate;
    const done = () => {
      if (clickTimer !== null) clearInterval(clickTimer);
      clickTimer = null;
    };
    const pump = () => {
      const horizon = getCtx().currentTime + CLICK_LOOKAHEAD_SEC;
      for (;;) {
        const songT = g.timeOfBeat(next);
        if (lp && songT >= lp.end - 1e-9) {
          pass++;
          next = g.firstBeatAtOrAfter(lp.start);
          if (g.timeOfBeat(next) >= lp.end - 1e-9) return done(); // no beat inside the loop
          continue;
        }
        if (songT > end) return done();
        const when = ctxOf(songT);
        if (when > horizon) return;
        group.tick(when, g.isAccent(next));
        next++;
      }
    };
    clickTimer = setInterval(pump, CLICK_PUMP_MS);
    pump(); // may call done(), which clears the timer just created
  }

  function fireEnded(): void {
    state = "ended";
    stopClickTrack();
    stopLoopWatch();
    pausedPos = durationSec();
    for (const cb of [...endedCbs]) {
      try {
        cb();
      } catch {
        /* listener errors must not break the transport */
      }
    }
  }

  function applyLoopTo(src: AudioBufferSourceNode): void {
    const k = bufScale();
    if (loopArmed && loop) {
      src.loop = true;
      src.loopStart = Math.max(0, (loop.start + delaySec) * k);
      src.loopEnd = (loop.end + delaySec) * k;
    } else {
      src.loop = false;
    }
  }

  /** Starts sources + count-in clicks so that song time `from` happens at ctx time `at`. */
  function startAt(from: number, at: number): void {
    const ctx = getCtx();
    const myGen = ++gen;
    anchorCtx = at;
    anchorSong = from;
    loopArmed = !!loop && from < loop.end - LOOP_EPS;
    const k = bufScale();
    let longest = -1;
    let longestEnd = -Infinity;
    const plan: { idx: number; b: AudioBuffer; when: number; off: number }[] = [];
    groups.forEach((_, idx) => {
      const b = bufOf(idx);
      const bufPos = (from + delaySec) * k;
      if (bufPos >= b.duration) return;
      const when = bufPos >= 0 ? at : at - bufPos;
      const off = Math.max(0, bufPos);
      plan.push({ idx, b, when, off });
      const end = when + (b.duration - off);
      if (end > longestEnd) {
        longestEnd = end;
        longest = plan.length - 1;
      }
    });
    sources = plan.map((p, i) => {
      const src = ctx.createBufferSource();
      src.buffer = p.b;
      src.connect(groups[p.idx]!.gain);
      applyLoopTo(src);
      if (i === longest) {
        src.onended = () => {
          if (myGen === gen && state === "playing") fireEnded();
        };
      }
      src.start(p.when, p.off);
      return { src, idx: p.idx };
    });
    // Count-in clicks that are still ahead of `from`; the count-in is musical time, so it stretches with the rate.
    if (countIn && clicks) {
      for (const b of countInBeats(countIn.beats, countIn.bpm)) {
        if (b.songTime >= from - 1e-9) clicks.tick(at + (b.songTime - from) / rate, b.accent);
      }
    }
    startClickTrack(from);
    startLoopWatch();
  }

  /** Gapless switch of speed while playing: old sources stop at T exactly when the new ones start at T. */
  function swapRateWhilePlaying(nr: number, bufs: AudioBuffer[] | null): void {
    const ctx = getCtx();
    const T = ctx.currentTime + START_LEAD_SEC;
    const S = songAt(T);
    const before: Anchor = { ctx: anchorCtx, song: anchorSong, rate, armed: loopArmed, loop, base: baseWraps, count: true };
    // The new regime starts (as heard) at effective time T: carry the wraps the old regime reaches by then.
    if (loop) baseWraps = totalWraps(T);
    for (const { src } of sources) {
      src.onended = null;
      try {
        src.stop(T);
      } catch {
        /* already stopped */
      }
    }
    sources = [];
    clicks?.cancelAll();
    rate = nr;
    bufRate = nr;
    stretched = bufs;
    stretchedBytes = bufs ? pcmBytes(groupShapes(), nr) : 0;
    if (S >= durationSec() - 1e-3) {
      // About to end anyway: nothing sensible to restart.
      gen++;
      fireEnded();
      return;
    }
    startAt(S, T);
    prevAnchor = before;
  }

  const groupShapes = () => groups.map((g) => ({ channels: g.orig.numberOfChannels, length: g.orig.length }));
  const origBytes = () => pcmBytes(groupShapes());
  const clampRate = (r: number): number => {
    const c = Math.min(MAX_RATE, Math.max(MIN_RATE, Number.isFinite(r) ? r : rate));
    return Math.abs(c - 1) < RATE_EPS ? 1 : c;
  };

  function rateLimitNow(): { minRate: number; budgetBytes: number; reason: string | null } {
    const playing = state === "playing";
    const f = lowestFeasibleRate(origBytes(), playing && stretched ? stretchedBytes : 0, budgetBytes);
    let reason = rateLimitReason(f.minRate, budgetBytes, f.refuseAll);
    if (f.refuseAll && playing) reason = "Pause to change speed further: not enough memory to render a second copy while playing.";
    return { minRate: f.refuseAll ? rate : f.minRate, budgetBytes, reason };
  }

  /** Lowest rate honoured for a request, and whether the old stretched set may stay alive during the render. */
  function effectiveRateFor(req: number): { eff: number; keepOld: boolean } {
    if (req === 1) return { eff: 1, keepOld: false };
    const playing = state === "playing";
    const held = stretched ? stretchedBytes : 0;
    const f = lowestFeasibleRate(origBytes(), playing ? held : 0, budgetBytes);
    if (f.refuseAll) return { eff: rate, keepOld: true };
    const eff = Math.max(req, f.minRate);
    if (playing) return { eff, keepOld: true };
    // Not playing: keep the old copy (safe fallback if allocation fails) only when old + new both fit.
    const both = lowestFeasibleRate(origBytes(), held, budgetBytes);
    return { eff, keepOld: !both.refuseAll && eff >= both.minRate };
  }

  async function doRate(req: number, cancelled: () => boolean): Promise<void> {
    const { eff, keepOld } = effectiveRateFor(req);
    if (eff === rate && bufRate === eff) return;
    const playing = state === "playing";
    if (eff === 1) {
      if (playing) swapRateWhilePlaying(1, null);
      else {
        stretched = null;
        stretchedBytes = 0;
        rate = 1;
        bufRate = 1;
      }
      return;
    }
    const ctx = getCtx();
    const origs = groups.map((g) => g.orig);
    if (engine.analyse && !analysis) {
      analysis = await engine.analyse(origs, { isCancelled: cancelled });
      if (cancelled() || !analysis) return;
    }
    if (!playing && stretched && !keepOld) {
      // Free the old copy BEFORE allocating the new one; rate and buffers stay consistent (back to 1).
      stretched = null;
      stretchedBytes = 0;
      rate = 1;
      bufRate = 1;
    }
    const bufs = await engine.stretch(origs, eff, ctx, { isCancelled: cancelled, analysis });
    if (cancelled() || !bufs) return;
    if (state === "playing") swapRateWhilePlaying(eff, bufs);
    else {
      stretched = bufs;
      stretchedBytes = pcmBytes(groupShapes(), eff);
      rate = eff;
      bufRate = eff;
    }
  }

  function finishRate(): void {
    if (debounceTimer !== null) clearTimeout(debounceTimer);
    debounceTimer = null;
    const waiters = rateWaiters;
    const done = rateBusyDone;
    rateWaiters = [];
    rateBusy = null;
    rateBusyDone = null;
    rateBlocksPlay = false;
    for (const w of waiters) w(rate);
    done?.();
  }

  async function runRate(my: number): Promise<void> {
    const cancelled = () => my !== rateTok;
    try {
      await doRate(desiredRate, cancelled);
    } catch {
      /* e.g. allocation failure: buffers and `rate` are consistent; the waiters get the unchanged/fallback rate */
    }
    if (!cancelled()) finishRate();
  }

  /** Cancels any pending/rendering setRate and answers its callers with the current rate. */
  function abortRate(): void {
    rateTok++;
    finishRate();
  }

  function requireReady(): void {
    if (!stems.length) throw new Error("Nothing is loaded: call load() with at least one audio stem first.");
  }

  const api: TransportImpl = {
    get state() {
      return state;
    },
    get songTime() {
      return currentSongTime();
    },
    get mix() {
      return mix;
    },
    get rate() {
      return rate;
    },
    get rateLimit() {
      return rateLimitNow();
    },
    get loopWraps() {
      return state === "playing" && loop ? totalWraps(getCtx().currentTime - latency) : baseWraps;
    },
    get nodrumsAvailable() {
      return planMix(
        stems.map((s) => s.role),
        "nodrums",
      ).nodrumsAvailable;
    },
    get drumsonlyAvailable() {
      return planMix(
        stems.map((s) => s.role),
        "drumsonly",
      ).drumsonlyAvailable;
    },
    get outputLatencySec() {
      return latency;
    },
    set outputLatencySec(v: number) {
      latency = Math.max(0, finiteOr0(v));
    },
    get durationSec() {
      return stems.length ? durationSec() : 0;
    },
    get context() {
      return getCtx();
    },

    async load(files: ImportedAudio[], opts?: { delayMs?: number }) {
      const ctx = ensureGraph();
      token++;
      abortRate();
      analysis = null;
      stopSources();
      for (const g of groups) g.gain.disconnect();
      groups = [];
      stems = [];
      stretched = null;
      rate = 1;
      bufRate = 1;
      loop = null;
      loopArmed = false;
      baseWraps = 0;
      fired = 0;
      stretchedBytes = 0;
      state = "empty";
      pausedPos = 0;
      delaySec = finiteOr0(opts?.delayMs ?? 0) / 1000;
      // Memory: stems are decoded one at a time and each encoded ArrayBuffer is dropped as soon as it is decoded.
      // Each decoded stem is then added into its mix group's buffer (see Group) and released, so the peak is
      // (group buffers so far + ONE decoded stem + ONE encoded file) and the steady state is one buffer per
      // group (usually 2) instead of one per stem. Cost: loading is slower (no parallel decode).
      const roles = files.map((f) => f.role);
      const plan = groupStemsByMix(roles);
      const acc: (AudioBuffer | null)[] = plan.map(() => null);
      const groupOf = new Map<number, number>();
      plan.forEach((g, gi) => g.members.forEach((m) => groupOf.set(m, gi)));
      const failed: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i]!;
        let data: ArrayBuffer | null = null;
        try {
          data = await f.blob.arrayBuffer();
        } catch (e) {
          failed.push(`Could not read audio file "${f.name}": ${(e as Error)?.message ?? e}`);
          continue;
        }
        try {
          let b: AudioBuffer | null = await ctx.decodeAudioData(data);
          const gi = groupOf.get(i)!;
          const cur = acc[gi];
          if (!cur) acc[gi] = b; // first member: keep the decoded buffer itself, no copy
          else {
            const dst = growTo(ctx, cur, b.length, b.numberOfChannels);
            addInto(dst, b);
            acc[gi] = dst;
          }
          b = null;
        } catch (e) {
          const why = (e as Error)?.message || "unsupported or corrupt data";
          failed.push(`Could not decode audio "${f.name}" (${why}). Try re-exporting it as ogg, mp3 or wav.`);
        } finally {
          data = null; // release our reference right away (decodeAudioData also detaches it)
        }
      }
      if (failed.length) throw new Error(failed.join(" "));
      // Summing can exceed full scale: soft-limit multi-stem groups once, so rate 1 and stretched playback match.
      plan.forEach((g, gi) => {
        if (g.members.length < 2) return;
        const b = acc[gi]!;
        for (let c = 0; c < b.numberOfChannels; c++) {
          const d = b.getChannelData(c);
          for (let k = 0; k < d.length; k++) d[k] = softLimit(d[k]!);
        }
      });
      stems = files.map((f) => ({ name: f.name, role: f.role }));
      groups = plan.map((g, gi) => {
        const gain = ctx.createGain();
        gain.connect(master!);
        return { members: g.members, gains: g.gains, orig: acc[gi]!, gain };
      });
      applyGains(true);
      state = stems.length ? "ready" : "empty";
    },

    setMix(mode: MixMode) {
      mix = mode;
      applyGains(false); // gains only: sources and position are untouched
      // The click track follows the mix without touching the audio sources.
      if (state === "playing") {
        if (mix === "clickonly" || metronome) startClickTrack(chartNow());
        else stopClickTrack();
      }
    },

    setMetronome(on: boolean) {
      if (metronome === on) return;
      metronome = on;
      if (state === "playing") {
        if (mix === "clickonly" || metronome) startClickTrack(chartNow());
        else stopClickTrack();
      }
    },

    setClickTrack(track) {
      grid = track ? createBeatGrid(track.points, track.beatsPerBar ?? 4) : null;
    },

    setRate(r: number): Promise<number> {
      const req = clampRate(r);
      if (!groups.length) {
        rate = req; // nothing to stretch; load() resets it anyway
        return Promise.resolve(rate);
      }
      desiredRate = req;
      const my = ++rateTok; // cancels a render that is already running
      if (!rateBusy) rateBusy = new Promise<void>((res) => (rateBusyDone = res));
      rateBlocksPlay = state !== "playing";
      const answer = new Promise<number>((res) => rateWaiters.push(res));
      if (debounceTimer !== null) clearTimeout(debounceTimer);
      if (debounceMs > 0) {
        debounceTimer = setTimeout(() => {
          debounceTimer = null;
          void runRate(my);
        }, debounceMs);
      } else {
        debounceTimer = null;
        void runRate(my);
      }
      return answer;
    },

    setLoop(startSec: number | null, endSec?: number) {
      const dur = groups.length ? durationSec() : Infinity;
      const wasPlaying = state === "playing";
      const P = wasPlaying ? chartNow() : 0; // position under the OLD loop, before it is replaced
      const before: Anchor = { ctx: anchorCtx, song: anchorSong, rate, armed: loopArmed, loop, base: baseWraps, count: false };
      loop = null;
      if (startSec !== null && Number.isFinite(startSec)) {
        const s = Math.max(0, startSec);
        const e = Math.min(endSec === undefined ? dur : finiteOr0(endSec), dur);
        if (Number.isFinite(e) && e > s + 0.01) loop = { start: s, end: e };
      }
      baseWraps = 0;
      fired = 0;
      if (!wasPlaying) {
        loopArmed = false;
        return;
      }
      // Re-anchor at "now" without touching the audio, then update the live sources' loop points.
      anchorCtx = getCtx().currentTime;
      anchorSong = P;
      prevAnchor = before; // songTime keeps the old mapping until the heard position reaches the new anchor
      loopArmed = !!loop && P < loop.end - LOOP_EPS;
      for (const { src } of sources) applyLoopTo(src);
      startClickTrack(P);
      startLoopWatch();
    },

    onLoop(cb) {
      loopCbs.add(cb);
      return () => {
        loopCbs.delete(cb);
      };
    },

    async play(opts?: { countInBeats?: number; bpm?: number }) {
      requireReady();
      if (state === "playing") return;
      const ctx = ensureGraph();
      const myToken = ++token;
      if (rateBusy && rateBlocksPlay) {
        await rateBusy; // never rejects; a speed change requested while stopped must be in place before the first sample
        if (myToken !== token) return;
      }
      // Must be called synchronously from the user gesture.
      if (ctx.state !== "running") {
        try {
          await ctx.resume();
        } catch (e) {
          throw new Error(`Audio is blocked by the browser (${(e as Error)?.message ?? "resume failed"}). Tap the screen and try again.`);
        }
        if (myToken !== token) return; // paused/seeked/disposed meanwhile
        if ((ctx.state as AudioContextState) !== "running") {
          throw new Error("Audio could not be started (the audio context is not running).");
        }
      }
      let from = state === "ended" ? 0 : pausedPos;
      const beats = opts?.countInBeats ?? 0;
      const bpm = opts?.bpm ?? 0;
      if (from === 0 && beats > 0 && bpm > 0) {
        countIn = { beats, bpm };
        from = -(beats * 60) / bpm;
      } else if (from >= 0) {
        countIn = null;
      } // from < 0: resume the stored count-in
      startAt(from, ctx.currentTime + START_LEAD_SEC);
      state = "playing";
    },

    pause() {
      token++;
      if (state !== "playing") return;
      foldWraps();
      pausedPos = currentSongTime();
      stopSources();
      state = "paused";
    },

    seek(sec: number) {
      token++;
      if (!stems.length) return;
      const minTime = countIn ? -(countIn.beats * 60) / countIn.bpm : 0;
      const target = Math.min(Math.max(finiteOr0(sec), minTime), durationSec());
      if (state === "playing") {
        foldWraps();
        stopSources();
        if (target >= durationSec()) return fireEnded();
        startAt(target, getCtx().currentTime + START_LEAD_SEC);
      } else {
        pausedPos = target;
        if (state === "ended") state = "paused";
        if (state === "ready" && target !== 0) state = "paused";
        if (target >= 0 && target !== 0) countIn = null;
      }
    },

    onEnded(cb: () => void) {
      endedCbs.add(cb);
      return () => {
        endedCbs.delete(cb);
      };
    },

    dispose() {
      token++;
      abortRate();
      analysis = null;
      stopSources();
      for (const g of groups) g.gain.disconnect();
      groups = [];
      stems = [];
      stretched = null;
      endedCbs.clear();
      loopCbs.clear();
      try {
        clickBus?.disconnect();
        master?.disconnect();
      } catch {
        /* ignore */
      }
      master = null;
      clickBus = null;
      clicks = null;
      trackClicks = null;
      state = "empty";
      pausedPos = 0;
    },
  };
  return api;
}
