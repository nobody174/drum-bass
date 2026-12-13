import type { PieceId } from "../../kit/types";
import type { TempoPoint } from "../../chart/tempo";
import type { Difficulty } from "../../chart/types";
import type { MixMode } from "../../audio/transport";

/** Pure helpers for the M5 practice tools (speed, hidden pieces, loop handles). No DOM, no audio. */

export const MIN_RATE = 0.25;
export const MAX_RATE = 1.2;
export const RATE_STEP = 0.05;
export const RATE_PRESETS: readonly number[] = [0.5, 0.75, 1];

/** Snaps to the 5% grid inside 25..120%. Garbage becomes 1 (normal speed). */
export function clampRate(v: number): number {
  if (!Number.isFinite(v)) return 1;
  const stepped = Math.round(v / RATE_STEP) * RATE_STEP;
  return Math.round(Math.min(MAX_RATE, Math.max(MIN_RATE, stepped)) * 100) / 100;
}
export const stepRate = (rate: number, dir: 1 | -1): number => clampRate(clampRate(rate) + dir * RATE_STEP);
export const rateLabel = (rate: number): string => `${Math.round(rate * 100)}%`;
/** Preset chip text in the Practice drawer: the value is shown once next to - and +, so full speed reads "Normal". */
export const presetLabel = (rate: number): string => (Math.abs(rate - 1) < 0.001 ? "Normal" : rateLabel(rate));

// ---- hidden pieces ---------------------------------------------------------

const PIECE_RE = /^[a-z0-9_-]{1,24}$/i;

/** `h=snare,kick` -> ["snare","kick"] (invalid entries and duplicates dropped, max 16). */
export function parseHidden(raw: string | null | undefined): PieceId[] {
  if (!raw) return [];
  const out: PieceId[] = [];
  for (const p of raw.split(",")) {
    const id = p.trim();
    if (PIECE_RE.test(id) && !out.includes(id as PieceId)) out.push(id as PieceId);
    if (out.length >= 16) break;
  }
  return out;
}
export const hiddenToParam = (hidden: Iterable<PieceId>): string => [...hidden].join(",");

/** Toggles one piece. Hiding the last visible piece is refused (the song would be empty): returns the same set. */
export function toggleHidden(hidden: ReadonlySet<PieceId>, piece: PieceId, all: readonly PieceId[]): Set<PieceId> {
  const next = new Set(hidden);
  if (next.has(piece)) {
    next.delete(piece);
    return next;
  }
  const visibleAfter = all.filter((p) => p !== piece && !next.has(p)).length;
  if (visibleAfter === 0) return next;
  next.add(piece);
  return next;
}

/** Keeps only pieces the song uses, and never all of them. */
export function sanitizeHidden(hidden: readonly PieceId[], all: readonly PieceId[]): Set<PieceId> {
  const s = new Set(hidden.filter((p) => all.includes(p)));
  if (all.length > 0 && all.every((p) => s.has(p))) s.clear();
  return s;
}

/** Per-lane 0/1 flags for the renderers (reuses `into` when given, so no allocation per call site loop). */
export function hiddenFlags(laneIds: readonly PieceId[], hidden: ReadonlySet<PieceId>, into?: Uint8Array): Uint8Array {
  const out = into && into.length === laneIds.length ? into : new Uint8Array(laneIds.length);
  for (let i = 0; i < laneIds.length; i++) out[i] = hidden.has(laneIds[i]!) ? 1 : 0;
  return out;
}

// ---- per-song memory ---------------------------------------------------------

export interface PracticeSettings {
  rate: number;
  wait: boolean;
  hidden: PieceId[];
  /** Last choices on the Song start screen. Absent until the player picks one. */
  difficulty?: Difficulty;
  mix?: MixMode;
}
const DIFFS: readonly string[] = ["easy", "medium", "hard", "expert"];
const MIX_IDS: readonly string[] = ["full", "nodrums", "drumsonly", "clickonly"];
export const DEFAULT_PRACTICE: Readonly<PracticeSettings> = { rate: 1, wait: false, hidden: [] };
export const practiceKey = (songId: string): string => `drum-bass.practice.${songId}`;

export function parsePractice(raw: string | null): PracticeSettings {
  if (!raw) return { ...DEFAULT_PRACTICE, hidden: [] };
  try {
    const o = JSON.parse(raw) as Partial<Record<keyof PracticeSettings, unknown>>;
    return {
      rate: typeof o.rate === "number" ? clampRate(o.rate) : 1,
      wait: o.wait === true,
      hidden: Array.isArray(o.hidden) ? parseHidden(o.hidden.filter((x): x is string => typeof x === "string").join(",")) : [],
      ...(DIFFS.includes(o.difficulty as string) ? { difficulty: o.difficulty as Difficulty } : {}),
      ...(MIX_IDS.includes(o.mix as string) ? { mix: o.mix as MixMode } : {}),
    };
  } catch {
    return { ...DEFAULT_PRACTICE, hidden: [] };
  }
}
export function loadPractice(songId: string): PracticeSettings {
  try {
    return parsePractice(localStorage.getItem(practiceKey(songId)));
  } catch {
    return { ...DEFAULT_PRACTICE, hidden: [] };
  }
}
export function savePractice(songId: string, p: PracticeSettings): void {
  try {
    // The Practice drawer in Play saves rate, wait and hidden only: keep the Song start choices it does not know about.
    const old = parsePractice(localStorage.getItem(practiceKey(songId)));
    localStorage.setItem(practiceKey(songId), JSON.stringify({
      rate: clampRate(p.rate), wait: p.wait, hidden: p.hidden, difficulty: p.difficulty ?? old.difficulty, mix: p.mix ?? old.mix,
    }));
  } catch {
    /* private mode or blocked storage: settings just do not persist */
  }
}

// ---- loop handles ------------------------------------------------------------

export const MIN_LOOP_SEC = 1;

export const secToFrac = (sec: number, duration: number): number => (duration > 0 ? Math.min(1, Math.max(0, sec / duration)) : 0);

/** Pointer x -> seconds on the progress bar. */
export function xToSec(x: number, left: number, width: number, duration: number): number {
  if (!(width > 0) || !(duration > 0)) return 0;
  return Math.min(1, Math.max(0, (x - left) / width)) * duration;
}

/** Nearest beat of the tempo map (constant tempo between points). Without a usable map the time is unchanged. */
export function snapToBeat(sec: number, points: readonly TempoPoint[] | undefined): number {
  if (!points || points.length === 0 || !Number.isFinite(sec)) return sec;
  let seg = points[0]!;
  for (const p of points) {
    if (p.timeSec <= sec) seg = p;
    else break;
  }
  if (!(seg.bpm > 0)) return sec;
  const beat = 60 / seg.bpm;
  const k = Math.round((sec - seg.timeSec) / beat);
  const snapped = seg.timeSec + k * beat;
  return Math.max(0, snapped);
}

/**
 * Result of dragging one handle: the dragged edge is clamped to [0, duration] and kept at least
 * `minLen` away from the other edge. Returns ordered [a, b].
 */
export function dragHandle(which: "a" | "b", sec: number, a: number, b: number, duration: number, minLen = MIN_LOOP_SEC): [number, number] {
  const len = Math.min(minLen, duration);
  if (which === "a") return [Math.min(Math.max(0, sec), Math.max(0, b - len)), b];
  return [a, Math.max(Math.min(duration, sec), Math.min(duration, a + len))];
}

/** Keyboard / button nudge of a handle by `deltaSec`. */
export const nudgeHandle = (which: "a" | "b", a: number, b: number, deltaSec: number, duration: number): [number, number] =>
  dragHandle(which, (which === "a" ? a : b) + deltaSec, a, b, duration);

export const passLabel = (pass: number, accuracy: number): string => `Pass ${pass}: ${Math.round(accuracy)}%`;

/** True when the run used any practice aid: such runs never overwrite the normal best score. */
export function isPracticeRun(f: { minRate: number; maxRate: number; wait: boolean; loopPasses: number; loopUsed: boolean; hiddenUsed: boolean }): boolean {
  return f.minRate !== 1 || f.maxRate !== 1 || f.wait || f.loopUsed || f.loopPasses > 0 || f.hiddenUsed;
}

// ---- loop wrap detection and wait-mode transport control ---------------------------

/**
 * True when the transport wrapped back to the loop start since the previous frame. Prefers the transport's synchronous
 * wrap counter; without one, a jump backwards by more than `backStepSec` while a loop is active counts as a wrap.
 */
export function detectWrap(
  loopActive: boolean, prevTime: number, time: number, wrapsPrev: number, wrapsNow: number | undefined, backStepSec = 0.25,
): boolean {
  if (!loopActive) return false;
  if (wrapsNow !== undefined) return wrapsNow > wrapsPrev;
  return time < prevTime - backStepSec;
}

/**
 * What the wait-mode driver must do with the transport this frame. 'resume' also covers a transport that is paused
 * while wait mode says run (e.g. after a loop commit cleared the hold), so the song can never freeze.
 */
export function waitTransportAction(
  action: "run" | "hold", holding: boolean, transportState: string, resuming: boolean,
): "pause" | "resume" | "none" {
  if (action === "hold") return holding ? "none" : "pause";
  if (resuming) return "none";
  return holding || transportState !== "playing" ? "resume" : "none";
}

/** Minimum loop length in seconds so that the two 48 px handles never visually overlap on a bar `trackPx` wide. */
export function minLoopForHandles(durationSec: number, trackPx: number, gapPx = 30): number {
  if (!(trackPx > 0) || !(durationSec > 0)) return MIN_LOOP_SEC;
  return Math.max(MIN_LOOP_SEC, (gapPx / trackPx) * durationSec);
}

/** A handle gesture only counts as a move after this many pixels; a plain tap must not change the loop. */
export const DRAG_THRESHOLD_PX = 4;
export const movedEnough = (startX: number, x: number): boolean => Math.abs(x - startX) >= DRAG_THRESHOLD_PX;

/**
 * Is the playhead inside the loop for arming purposes? The transport arms a loop only when its AUDIO position is before
 * the loop end, and that position is ahead of the heard song time by output latency x rate.
 */
export function loopInside(heardSec: number, a: number, b: number, latencySec: number, rate: number): boolean {
  return heardSec >= a && heardSec < b - Math.max(0, latencySec) * rate;
}

/** Notes at or after the loop end (minus epsilon) are not part of the pass: wait mode must not see them. */
export const waitLimit = (loopEnd: number | null): number => (loopEnd === null ? Infinity : loopEnd - 1e-6);

/** Rate notice for either direction (device could not render what was asked); null when the effective rate matches. */
export function rateNoticeText(requested: number, effective: number, reason: string | null | undefined): string | null {
  if (Math.abs(effective - requested) <= 0.004) return null;
  const why = reason ? " (" + reason + ")" : "";
  return effective > requested
    ? "This device limits the slowest speed to " + rateLabel(effective) + why + "."
    : "This device could not render " + rateLabel(requested) + ", playing at " + rateLabel(effective) + why + ".";
}
