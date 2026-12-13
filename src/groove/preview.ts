import type { KitPreset, PieceId } from "../kit/types";
import { GROOVE_VELOCITY, STEPS_PER_BEAT, stepSec, stepsOf, stepsPerBar, totalSteps, type GrooveGrid } from "./grid";

/**
 * Loop preview of a groove while editing. It is not scored, so it runs on a short timer against the
 * monotonic clock instead of the audio clock (a few ms of jitter is fine); Play stays exact. It makes sound only
 * through the exported `hit` callback, so it needs no access to the audio code.
 */

/** The MIDI note that plays a piece's sound: its main zone (snare head, hi-hat closed), else the first one. */
export function noteForPiece(preset: KitPreset | null, piece: PieceId): number | null {
  const p = preset?.pieces.find((x) => x.id === piece);
  if (!p) return null;
  const notes = p.midiNotes;
  for (const zone of ["head", "closed", "bow"]) if (typeof notes[zone] === "number") return notes[zone]!;
  const first = Object.values(notes).find((n) => typeof n === "number");
  return first ?? null;
}

/**
 * Whole steps passed when the loop position moves from `prev` to `next` (half open: prev <= s < next), in
 * order, wrapping at `total`. `prev` is in [0, total); `next` may run past the end by less than one loop.
 */
export function crossedSteps(prev: number, next: number, total: number): number[] {
  if (!(total > 0) || !(next > prev)) return [];
  const out: number[] = [];
  for (let s = Math.ceil(prev); s < next; s++) out.push(((s % total) + total) % total);
  return out;
}

export interface PreviewDeps {
  /** Monotonic milliseconds. */
  now(): number;
  /**
   * Seconds from bar 1 in the backing track, or null without one. With a track this is the position (the groove plays
   * once through, no loop), so grid and music cannot drift apart.
   */
  trackSec?(): number | null;
  getGrid(): GrooveGrid;
  noteFor(piece: PieceId): number | null;
  hit(note: number, velocity: number): void;
  click(accent: boolean): void;
  clickOn(): boolean;
  setTimer(fn: () => void, ms: number): number;
  clearTimer(id: number): void;
}

export interface Preview {
  /** `leadSteps`: a count-in of that many steps (click only, no notes) before playing from `fromStep` (default 0). */
  start(leadSteps?: number, fromStep?: number): void;
  /** Steps of count-in still to go (0 once the notes play). */
  countInLeft(): number;
  stop(): void;
  isPlaying(): boolean;
  /** True while the count-in runs. */
  isCountIn(): boolean;
  /** Loop position in steps, advanced to the present moment; negative during the count-in. 0 when stopped. */
  position(): number;
  /** The loop position at a past or present monotonic time (ms), or null when stopped. Negative during the count-in. */
  positionAt(tMs: number): number | null;
}

export const TICK_MS = 10;
/** A long gap (tab in the background) is skipped, not replayed as a burst. */
const MAX_GAP_MS = 250;

/**
 * The loop step a played hit belongs to: the nearest step of the grid view (`stride` 1 = 16ths, 2 = 8ths), wrapping
 * at the end of the loop. A hit up to half a step before the loop starts (the end of the count-in) is step 0; earlier
 * than that, or not a number, is null (not recorded).
 */
export function quantizeStep(pos: number | null, total: number, stride: 1 | 2): number | null {
  if (pos === null || !Number.isFinite(pos) || !(total > 0)) return null;
  const s = Math.round(pos / stride) * stride;
  if (s < 0) return s === 0 ? 0 : null;
  return (s >= total ? s - total : s) || 0;
}

export function createPreview(d: PreviewDeps): Preview {
  let timer: number | null = null;
  let pos = 0;
  let last = 0;
  /** Step the count-in leads to; positions before it are count-in. */
  let origin = 0;
  let tracked = false;

  const trackStep = (): number => (d.trackSec?.() ?? 0) / stepSec(d.getGrid().bpm);

  const advance = (to: number): void => {
    const g = d.getGrid();
    const total = totalSteps(g);
    const per = stepsPerBar(g.beatsPerBar);
    const dt = Math.min(MAX_GAP_MS, Math.max(0, to - last));
    last = to;
    const next = tracked ? trackStep() : pos + dt / 1000 / stepSec(g.bpm);
    if (tracked && next < pos) {
      if (next < pos - 1) pos = next; // the track was moved back
      return;
    }
    // After a stall the missed part is skipped, not played as a burst.
    let from = tracked ? Math.max(pos, next - MAX_GAP_MS / 1000 / stepSec(g.bpm)) : pos >= total ? pos % total : pos;
    if (from < origin) {
      // Count-in: the click only, on the beats before the first step (the accent on the first of the bar).
      const end = Math.min(next, origin);
      for (let s = Math.ceil(from); s < end; s++) {
        if (d.clickOn() && s % STEPS_PER_BEAT === 0) d.click(((s % per) + per) % per === 0);
      }
      if (next <= origin) {
        pos = next;
        return;
      }
      from = origin;
    }
    for (const s of crossedSteps(from, tracked ? Math.min(next, total) : next, total)) {
      if (d.clickOn() && s % STEPS_PER_BEAT === 0) d.click(s % per === 0);
      for (const piece of Object.keys(g.cells) as PieceId[]) {
        if (!stepsOf(g, piece).includes(s)) continue;
        const note = d.noteFor(piece);
        if (note !== null) d.hit(note, GROOVE_VELOCITY);
      }
    }
    pos = tracked ? next : next % total;
  };

  const posAt = (tMs: number, cap: boolean): number => {
    const g = d.getGrid();
    const total = totalSteps(g);
    if (tracked) return trackStep() + (tMs - d.now()) / 1000 / stepSec(g.bpm);
    const raw = (tMs - last) / 1000 / stepSec(g.bpm);
    const x = pos + (cap ? Math.min(MAX_GAP_MS / 1000 / stepSec(g.bpm), Math.max(0, raw)) : raw);
    // The count-in is left unwrapped; once the loop runs, a time before the last tick belongs to the end of the loop.
    return pos < origin ? x : ((x % total) + total) % total;
  };

  return {
    start(leadSteps = 0, fromStep = 0) {
      if (timer !== null) return;
      origin = fromStep;
      tracked = (d.trackSec?.() ?? null) !== null;
      pos = origin - Math.max(0, Math.round(leadSteps));
      last = d.now();
      timer = d.setTimer(function tick() {
        try {
          advance(d.now());
        } finally {
          if (timer !== null) timer = d.setTimer(tick, TICK_MS);
        }
      }, 0);
    },
    stop() {
      if (timer !== null) d.clearTimer(timer);
      timer = null;
    },
    isPlaying: () => timer !== null,
    isCountIn: () => timer !== null && posAt(d.now(), true) < origin,
    countInLeft: () => (timer === null ? 0 : Math.max(0, origin - posAt(d.now(), true))),
    position: () => (timer === null ? 0 : posAt(d.now(), true)),
    positionAt: (tMs) => (timer === null ? null : posAt(tMs, false)),
  };
}
