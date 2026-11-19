import type { NoteEvent } from "../chart/types";
import type { PieceId } from "../kit/types";

/** Timing windows in milliseconds (+- around the chart note). Adjustable. */
export interface JudgeWindows {
  perfect: number;
  good: number;
  ok: number;
}
export const DEFAULT_WINDOWS: Readonly<JudgeWindows> = { perfect: 35, good: 70, ok: 120 };

export type Judgement = "perfect" | "good" | "ok" | "miss";

/** Per-note state, shared with the renderer through `Judge.state`. */
export const NOTE_PENDING = 0;
export const NOTE_HIT = 1;
export const NOTE_MISSED = 2;
/** Note of a hidden piece: not judged, not scored, never a miss. Renderers should not draw it (or draw it ghosted). */
export const NOTE_HIDDEN = 3;
/** Note skipped by resetFrom() (before the loop/seek target): neither hit nor miss. */
export const NOTE_SKIPPED = 4;

export interface JudgeEvent {
  kind: Judgement | "stray";
  piece: PieceId;
  /** Index into the note array (-1 for stray). */
  noteIndex: number;
  /** hit time minus note time in ms; negative = early. 0 for misses. */
  deltaMs: number;
  /** Combo after this event. */
  combo: number;
  /** True when the note was satisfied by wait mode (resolveWaited), not by timing. */
  waited?: boolean;
  /** True when the hit was on a hidden piece: not counted anywhere, onEvent is not fired. */
  ignored?: boolean;
}

export type PlayMode = "play" | "wait";

/** Counts for one pass (loop pass) or an arbitrary range of the chart. */
export interface PassStats {
  perfect: number;
  good: number;
  ok: number;
  miss: number;
  /** Subset of perfect that came from wait mode. */
  waited: number;
  /** Strays during the pass (always 0 for statsSince, which is derived from per-note results). */
  stray: number;
  /** perfect + good + ok + miss. */
  resolved: number;
  /** 0..100 over resolved notes of the pass. */
  accuracy: number;
  grade: Grade;
  maxCombo: number;
}

export interface PieceStats {
  perfect: number;
  good: number;
  ok: number;
  miss: number;
  stray: number;
  waited: number;
  /** Sum of deltaMs over timed hit notes (waited hits carry no timing). */
  sumDelta: number;
}

export type Grade = "S" | "A" | "B" | "C" | "D" | "F";

export interface JudgeSummary {
  /** Play or wait mode. Wait-mode results must never share a best-score record with play mode. */
  mode: PlayMode;
  /**
   * Judged events + still pending notes. Hidden and skipped notes are excluded. Without loops/seeks this
   * equals the number of visible notes. With loop wraps each pass of a note counts again (events accumulate).
   */
  total: number;
  /** Subset of `perfect` that wait mode satisfied. */
  waited: number;
  perfect: number;
  good: number;
  ok: number;
  miss: number;
  stray: number;
  maxCombo: number;
  /** 0..100, over notes resolved so far. */
  accuracy: number;
  grade: Grade;
  score: number;
  /** Mean timing error over hit notes in ms (negative = early). */
  meanDeltaMs: number;
  histogram: { min: number; max: number; bins: number[] };
  perPiece: { piece: PieceId; hits: number; total: number; accuracy: number; meanDeltaMs: number; stats: PieceStats }[];
}

const POINTS: Record<Judgement, number> = { perfect: 1, good: 0.75, ok: 0.5, miss: 0 };
const SCORE_BASE: Record<Judgement, number> = { perfect: 100, good: 75, ok: 50, miss: 0 };
export const HIST_BIN_MS = 20;
export const HIST_BINS = 12; // -120..+120

export function gradeFor(accuracy: number): Grade {
  if (accuracy >= 95) return "S";
  if (accuracy >= 88) return "A";
  if (accuracy >= 75) return "B";
  if (accuracy >= 60) return "C";
  if (accuracy >= 40) return "D";
  return "F";
}

export interface JudgeOptions {
  windows?: Partial<JudgeWindows>;
  /** Input latency offset in ms. Positive = the player's hits arrive late, so they are shifted earlier. */
  latencyMs?: number;
  /** Output (audio) latency offset in real ms, same sign convention as latencyMs. Default 0. */
  outputLatencyMs?: number;
  /** Playback rate (chart seconds per real second). Default 1. */
  rate?: number;
  mode?: PlayMode;
  hiddenPieces?: ReadonlySet<PieceId>;
  onEvent?: (e: JudgeEvent) => void;
}

/** Notes whose piece is not hidden (new array, order kept). Use for renderers that want a plain list. */
export function filterNotes(notes: readonly NoteEvent[], hidden: ReadonlySet<PieceId>): NoteEvent[] {
  return hidden.size === 0 ? [...notes] : notes.filter((n) => !hidden.has(n.piece));
}

const RESULT_NONE = 0;
const RESULT_CODE: Record<Judgement, number> = { perfect: 1, good: 2, ok: 3, miss: 4 };
const RESULT_WAITED = 5;
const RESULT_KIND = ["perfect", "perfect", "good", "ok", "miss"] as const;
const clampRate = (r: number): number => (Number.isFinite(r) && r > 0 ? Math.min(4, Math.max(0.05, r)) : 1);

function newPass() {
  return { perfect: 0, good: 0, ok: 0, miss: 0, waited: 0, stray: 0, points: 0, combo: 0, maxCombo: 0 };
}
type PassAcc = ReturnType<typeof newPass>;

function passStats(a: PassAcc): PassStats {
  const resolved = a.perfect + a.good + a.ok + a.miss;
  const accuracy = resolved > 0 ? (a.points / resolved) * 100 : 0;
  return {
    perfect: a.perfect, good: a.good, ok: a.ok, miss: a.miss, waited: a.waited, stray: a.stray,
    resolved, accuracy, grade: gradeFor(accuracy), maxCombo: a.maxCombo,
  };
}

/**
 * Pure hit judging. `notes` must be sorted by timeSec; they are never mutated.
 * Each piece keeps a pointer to its first unresolved note, so hit() and update()
 * cost O(notes inside the OK window), not O(n).
 *
 * Rate: song time is chart seconds. Timing windows and latency offsets are REAL ms, so in chart time
 * they are multiplied by `rate`. Reported deltaMs is real ms (chart delta / rate).
 */
export class Judge {
  readonly state: Uint8Array;
  readonly windows: JudgeWindows;
  latencyMs: number;
  outputLatencyMs: number;
  readonly mode: PlayMode;
  combo = 0;
  maxCombo = 0;
  /** Completed passes (resetFrom calls). */
  passes = 0;
  private rate: number;
  private hidden: ReadonlySet<PieceId> = new Set();
  private readonly notes: readonly NoteEvent[];
  private readonly times: Float64Array;
  private readonly result: Uint8Array;
  private readonly byPiece = new Map<PieceId, Int32Array>();
  private readonly ptr = new Map<PieceId, number>();
  private readonly pieces: PieceId[] = [];
  private readonly stats = new Map<PieceId, PieceStats>();
  private readonly hist = new Array<number>(HIST_BINS).fill(0);
  private readonly counts = { perfect: 0, good: 0, ok: 0, miss: 0, stray: 0, waited: 0 };
  private points = 0;
  private score = 0;
  private resolved = 0;
  private pending: number;
  private sumDelta = 0;
  private timedHits = 0;
  private headIdx = 0;
  private lastUpdateSec = -Infinity;
  private pass: PassAcc = newPass();
  private last: PassStats | null = null;
  private visCache: NoteEvent[] | null = null;
  private visIdxCache: Int32Array | null = null;
  private readonly onEvent?: (e: JudgeEvent) => void;

  constructor(notes: readonly NoteEvent[], opts: JudgeOptions = {}) {
    this.notes = notes;
    this.windows = { ...DEFAULT_WINDOWS, ...opts.windows };
    this.latencyMs = opts.latencyMs ?? 0;
    this.outputLatencyMs = opts.outputLatencyMs ?? 0;
    this.rate = clampRate(opts.rate ?? 1);
    this.mode = opts.mode ?? "play";
    this.onEvent = opts.onEvent;
    this.state = new Uint8Array(notes.length);
    this.result = new Uint8Array(notes.length);
    this.times = new Float64Array(notes.length);
    this.pending = notes.length;
    const lists = new Map<PieceId, number[]>();
    for (let i = 0; i < notes.length; i++) {
      const p = notes[i]!.piece;
      this.times[i] = notes[i]!.timeSec;
      let l = lists.get(p);
      if (!l) lists.set(p, (l = []));
      l.push(i);
    }
    for (const [p, l] of lists) {
      this.byPiece.set(p, Int32Array.from(l));
      this.ptr.set(p, 0);
      this.pieces.push(p);
      this.stats.set(p, { perfect: 0, good: 0, ok: 0, miss: 0, stray: 0, waited: 0, sumDelta: 0 });
    }
    if (opts.hiddenPieces && opts.hiddenPieces.size > 0) this.setHiddenPieces(opts.hiddenPieces);
  }

  /** Judgeable notes: resolved events + still pending (hidden/skipped excluded). */
  get totalNotes(): number {
    return this.resolved + this.pending;
  }
  get finished(): boolean {
    return this.pending <= 0;
  }
  get playbackRate(): number {
    return this.rate;
  }

  /** Change the playback rate (chart s per real s). Windows/latency are real ms, so they scale with it. */
  setRate(rate: number): void {
    this.rate = clampRate(rate);
  }

  /** Chart-time offset (ms) of the combined input + output latency at the current rate. */
  private offsetChartMs(): number {
    return (this.latencyMs + this.outputLatencyMs) * this.rate;
  }

  /**
   * Hide pieces. Pending notes of hidden pieces become NOTE_HIDDEN (not judged, not scored, never a miss),
   * hits on them are ignored (not strays). Notes already hit or missed keep their result. Pieces that are
   * un-hidden get their notes back: future ones pending, already-passed ones NOTE_SKIPPED.
   */
  setHiddenPieces(hidden: ReadonlySet<PieceId>): void {
    this.hidden = new Set(hidden);
    this.visCache = null;
    this.visIdxCache = null;
    const limit = this.lastUpdateSec * 1000 - this.offsetChartMs() - this.windows.ok * this.rate;
    for (let i = 0; i < this.notes.length; i++) {
      const st = this.state[i]!;
      if (this.hidden.has(this.notes[i]!.piece)) {
        if (st === NOTE_PENDING) {
          this.state[i] = NOTE_HIDDEN;
          this.pending--;
        }
      } else if (st === NOTE_HIDDEN) {
        if (this.times[i]! * 1000 < limit) this.state[i] = NOTE_SKIPPED;
        else {
          this.state[i] = NOTE_PENDING;
          this.pending++;
        }
      }
    }
    this.headIdx = 0;
    for (const piece of this.pieces) this.ptr.set(piece, 0);
    for (const piece of this.pieces) this.advance(piece);
  }

  hiddenPieces(): ReadonlySet<PieceId> {
    return this.hidden;
  }

  /** Notes of non-hidden pieces (cached until setHiddenPieces). Index map: visibleIndices(). */
  visibleNotes(): readonly NoteEvent[] {
    if (!this.visCache) this.buildVisible();
    return this.visCache!;
  }
  /** For visibleNotes()[k], the index into the original array (and into `state`). */
  visibleIndices(): Int32Array {
    if (!this.visIdxCache) this.buildVisible();
    return this.visIdxCache!;
  }
  private buildVisible(): void {
    const out: NoteEvent[] = [];
    const idx: number[] = [];
    for (let i = 0; i < this.notes.length; i++) {
      if (!this.hidden.has(this.notes[i]!.piece)) {
        out.push(this.notes[i]!);
        idx.push(i);
      }
    }
    this.visCache = out;
    this.visIdxCache = Int32Array.from(idx);
  }

  /** Register a player hit. `songTimeSec` is the (unadjusted) song time of the hit. */
  hit(piece: PieceId, songTimeSec: number): JudgeEvent {
    if (this.hidden.has(piece)) {
      return { kind: "stray", piece, noteIndex: -1, deltaMs: 0, combo: this.combo, ignored: true };
    }
    if (this.mode === "wait") {
      // Wait mode: notes are satisfied through resolveWaited(); a raw hit has nothing to be judged against, so it is
      // neither a stray nor a miss (the Results screen must not report "N stray hits" for a whole wait run).
      return { kind: "stray", piece, noteIndex: -1, deltaMs: 0, combo: this.combo, ignored: true };
    }
    const rate = this.rate;
    const tMs = songTimeSec * 1000 - this.offsetChartMs();
    const list = this.byPiece.get(piece);
    let best = -1;
    let bestAbs = Infinity;
    let bestDelta = 0;
    if (list && this.mode === "play") {
      const ok = this.windows.ok * rate;
      for (let j = this.ptr.get(piece)!; j < list.length; j++) {
        const idx = list[j]!;
        if (this.state[idx] !== NOTE_PENDING) continue;
        const d = tMs - this.times[idx]! * 1000;
        if (d < -ok) break; // sorted: every later note is even further in the future
        const a = Math.abs(d);
        if (a <= ok && a < bestAbs) {
          best = idx;
          bestAbs = a;
          bestDelta = d;
        }
      }
    }
    if (best < 0) {
      this.counts.stray++;
      this.pass.stray++;
      const st = this.stats.get(piece);
      if (st) st.stray++;
      const ev: JudgeEvent = { kind: "stray", piece, noteIndex: -1, deltaMs: 0, combo: this.combo };
      this.onEvent?.(ev);
      return ev;
    }
    const w = this.windows;
    const kind: Judgement = bestAbs <= w.perfect * rate ? "perfect" : bestAbs <= w.good * rate ? "good" : "ok";
    this.state[best] = NOTE_HIT;
    const deltaMs = bestDelta / rate;
    this.resolve(best, piece, kind, deltaMs, false);
    const ev: JudgeEvent = { kind, piece, noteIndex: best, deltaMs, combo: this.combo };
    this.onEvent?.(ev);
    this.advance(piece);
    return ev;
  }

  /**
   * Wait mode: mark the pending note of `piece` at `noteTimeSec` as hit (perfect-equivalent, flagged waited,
   * no timing data). Returns null if there is no such pending note.
   */
  resolveWaited(piece: PieceId, noteTimeSec: number): JudgeEvent | null {
    const list = this.byPiece.get(piece);
    if (!list || this.hidden.has(piece)) return null;
    for (let j = this.ptr.get(piece)!; j < list.length; j++) {
      const idx = list[j]!;
      if (this.times[idx]! > noteTimeSec + 1e-6) break;
      if (this.state[idx] !== NOTE_PENDING || Math.abs(this.times[idx]! - noteTimeSec) > 1e-6) continue;
      this.state[idx] = NOTE_HIT;
      this.resolve(idx, piece, "perfect", 0, true);
      const ev: JudgeEvent = { kind: "perfect", piece, noteIndex: idx, deltaMs: 0, combo: this.combo, waited: true };
      this.onEvent?.(ev);
      this.advance(piece);
      return ev;
    }
    return null;
  }

  /**
   * Pending (unresolved, visible) notes in time order, at most `max`. Feed this to WaitMode.update().
   * Cost is O(skipped resolved notes + max); the scan start is cached.
   */
  pendingNotes(max = 64, beforeSec = Infinity): NoteEvent[] {
    const out: NoteEvent[] = [];
    let i = this.headIdx;
    while (i < this.notes.length && this.state[i] !== NOTE_PENDING) i++;
    this.headIdx = i;
    // `beforeSec`: wait mode inside an A-B loop only waits for notes of the current pass (strictly before the loop end).
    for (; i < this.notes.length && out.length < max && this.times[i]! < beforeSec; i++) if (this.state[i] === NOTE_PENDING) out.push(this.notes[i]!);
    return out;
  }

  /** Mark notes whose OK window has passed as missed. Call every frame with the current song time. */
  update(songTimeSec: number): void {
    if (songTimeSec > this.lastUpdateSec) this.lastUpdateSec = songTimeSec;
    if (this.mode === "wait") return; // wait mode never misses; finish() still resolves leftovers
    this.missUpTo(songTimeSec * 1000 - this.offsetChartMs() - this.windows.ok * this.rate);
  }

  private missUpTo(limitMs: number): void {
    for (const piece of this.pieces) {
      const list = this.byPiece.get(piece)!;
      let j = this.ptr.get(piece)!;
      while (j < list.length) {
        const idx = list[j]!;
        if (this.state[idx] === NOTE_PENDING) {
          if (this.times[idx]! * 1000 >= limitMs) break;
          this.state[idx] = NOTE_MISSED;
          this.resolve(idx, piece, "miss", 0, false);
          this.onEvent?.({ kind: "miss", piece, noteIndex: idx, deltaMs: 0, combo: 0 });
        }
        j++;
      }
      this.ptr.set(piece, j);
    }
  }

  /** Resolve every remaining note as a miss (song end). */
  finish(): void {
    this.lastUpdateSec = Infinity;
    this.missUpTo(Infinity);
  }

  /**
   * Early end (loop sessions): only pending notes at or before `songTimeSec` become misses. Notes after the last
   * played position stay unresolved and are not scored, so leaving a loop does not turn untouched notes into misses.
   */
  finishAt(songTimeSec: number): void {
    if (songTimeSec > this.lastUpdateSec) this.lastUpdateSec = songTimeSec;
    if (this.mode === "wait") return;
    this.missUpTo(songTimeSec * 1000 + 1e-6);
  }

  /**
   * Loop wrap or seek to `songTime`. Optionally `passEnd` (chart s, usually the loop end): pending notes
   * before it are first resolved as misses so the finished pass is complete (play mode only).
   * Then: the finished pass is frozen into lastPass(); notes before songTime that are still pending become
   * NOTE_SKIPPED (neither hit nor miss); non-hidden notes at/after songTime become pending again (their old
   * results stay in the cumulative overall counts); combo resets; per-pass counters restart.
   */
  resetFrom(songTime: number, opts: { passEnd?: number } = {}): void {
    if (opts.passEnd !== undefined && this.mode === "play") this.missUpTo(opts.passEnd * 1000);
    this.last = passStats(this.pass);
    this.pass = newPass();
    this.passes++;
    for (let i = 0; i < this.notes.length; i++) {
      const st = this.state[i]!;
      if (st === NOTE_HIDDEN) continue;
      if (this.times[i]! < songTime) {
        if (st === NOTE_PENDING) {
          this.state[i] = NOTE_SKIPPED;
          this.pending--;
        }
      } else {
        if (st !== NOTE_PENDING) this.pending++;
        this.state[i] = NOTE_PENDING;
        this.result[i] = RESULT_NONE;
      }
    }
    this.combo = 0;
    this.lastUpdateSec = songTime;
    this.headIdx = 0;
    for (const piece of this.pieces) {
      const list = this.byPiece.get(piece)!;
      let lo = 0;
      let hi = list.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (this.times[list[mid]!]! < songTime) lo = mid + 1;
        else hi = mid;
      }
      this.ptr.set(piece, lo);
    }
  }

  /** Stats of the current pass (since construction or the last resetFrom), strays included. */
  snapshot(): PassStats {
    return passStats(this.pass);
  }

  /** Stats of the pass that the last resetFrom() closed, or null before the first wrap. */
  lastPass(): PassStats | null {
    return this.last;
  }

  /** Per-note results of the current pass for notes at/after `songTime` (strays are not attributable: 0). */
  statsSince(songTime: number): PassStats {
    let lo = 0;
    let hi = this.times.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.times[mid]! < songTime) lo = mid + 1;
      else hi = mid;
    }
    const a = newPass();
    for (let i = lo; i < this.notes.length; i++) {
      const r = this.result[i]!;
      if (r === RESULT_NONE || this.state[i] === NOTE_HIDDEN) continue;
      const kind = RESULT_KIND[r === RESULT_WAITED ? 1 : r]!;
      a[kind]++;
      a.points += POINTS[kind];
      if (r === RESULT_WAITED) a.waited++;
      if (kind === "miss") a.combo = 0;
      else {
        a.combo++;
        if (a.combo > a.maxCombo) a.maxCombo = a.combo;
      }
    }
    return passStats(a);
  }

  private advance(piece: PieceId): void {
    const list = this.byPiece.get(piece)!;
    let j = this.ptr.get(piece)!;
    while (j < list.length && this.state[list[j]!] !== NOTE_PENDING) j++;
    this.ptr.set(piece, j);
  }

  private resolve(idx: number, piece: PieceId, kind: Judgement, delta: number, waited: boolean): void {
    this.pending--;
    this.resolved++;
    this.counts[kind]++;
    this.points += POINTS[kind];
    this.result[idx] = waited ? RESULT_WAITED : RESULT_CODE[kind];
    const pass = this.pass;
    pass[kind]++;
    pass.points += POINTS[kind];
    const st = this.stats.get(piece)!;
    st[kind]++;
    if (waited) {
      this.counts.waited++;
      pass.waited++;
      st.waited++;
    }
    if (kind === "miss") {
      this.combo = 0;
      pass.combo = 0;
      return;
    }
    this.combo++;
    pass.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    if (pass.combo > pass.maxCombo) pass.maxCombo = pass.combo;
    const mult = Math.min(4, 1 + Math.floor(this.combo / 10));
    this.score += SCORE_BASE[kind] * mult;
    if (waited) return; // no timing information
    st.sumDelta += delta;
    this.sumDelta += delta;
    this.timedHits++;
    const half = (HIST_BINS * HIST_BIN_MS) / 2;
    const b = Math.max(0, Math.min(HIST_BINS - 1, Math.floor((delta + half) / HIST_BIN_MS)));
    this.hist[b]!++;
  }

  summary(): JudgeSummary {
    const accuracy = this.resolved > 0 ? (this.points / this.resolved) * 100 : 0;
    const perPiece = this.pieces.map((piece) => {
      const s = this.stats.get(piece)!;
      const hits = s.perfect + s.good + s.ok;
      const total = hits + s.miss;
      const pts = s.perfect + s.good * POINTS.good + s.ok * POINTS.ok;
      const timed = hits - s.waited;
      return {
        piece,
        hits,
        total,
        accuracy: total > 0 ? (pts / total) * 100 : 0,
        meanDeltaMs: timed > 0 ? s.sumDelta / timed : 0,
        stats: { ...s },
      };
    });
    const { waited, ...c } = this.counts;
    return {
      mode: this.mode,
      total: this.resolved + this.pending,
      waited,
      ...c,
      maxCombo: this.maxCombo,
      accuracy,
      grade: gradeFor(accuracy),
      score: Math.round(this.score),
      meanDeltaMs: this.timedHits > 0 ? this.sumDelta / this.timedHits : 0,
      histogram: { min: -(HIST_BINS * HIST_BIN_MS) / 2, max: (HIST_BINS * HIST_BIN_MS) / 2, bins: [...this.hist] },
      perPiece,
    };
  }
}
