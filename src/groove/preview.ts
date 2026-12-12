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
  getGrid(): GrooveGrid;
  noteFor(piece: PieceId): number | null;
  hit(note: number, velocity: number): void;
  click(accent: boolean): void;
  clickOn(): boolean;
  setTimer(fn: () => void, ms: number): number;
  clearTimer(id: number): void;
}

export interface Preview {
  /** `leadSteps`: a count-in of that many steps (click only, no notes) before the loop starts at step 0. */
  start(leadSteps?: number): void;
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

  const advance = (to: number): void => {
    const g = d.getGrid();
    const total = totalSteps(g);
    const per = stepsPerBar(g.beatsPerBar);
    const dt = Math.min(MAX_GAP_MS, Math.max(0, to - last));
    last = to;
    const next = pos + dt / 1000 / stepSec(g.bpm);
    let from = pos >= total ? pos % total : pos;
    if (from < 0) {
      // Count-in: the click only, on the beats before step 0 (the accent on the first of the bar).
      const end = Math.min(next, 0);
      for (let s = Math.ceil(from); s < end; s++) {
        if (d.clickOn() && s % STEPS_PER_BEAT === 0) d.click(((s % per) + per) % per === 0);
      }
      if (next <= 0) {
        pos = next;
        return;
      }
      from = 0;
    }
    for (const s of crossedSteps(from, next, total)) {
      if (d.clickOn() && s % STEPS_PER_BEAT === 0) d.click(s % per === 0);
      for (const piece of Object.keys(g.cells) as PieceId[]) {
        if (!stepsOf(g, piece).includes(s)) continue;
        const note = d.noteFor(piece);
        if (note !== null) d.hit(note, GROOVE_VELOCITY);
      }
    }
    pos = next % total;
  };

  const posAt = (tMs: number, cap: boolean): number => {
    const g = d.getGrid();
    const total = totalSteps(g);
    const raw = (tMs - last) / 1000 / stepSec(g.bpm);
    const x = pos + (cap ? Math.min(MAX_GAP_MS / 1000 / stepSec(g.bpm), Math.max(0, raw)) : raw);
    // Only the count-in has negative positions; once the loop runs, a time before the last tick belongs to the end of the loop.
    return pos < 0 ? x : ((x % total) + total) % total;
  };

  return {
    start(leadSteps = 0) {
      if (timer !== null) return;
      pos = -Math.max(0, Math.round(leadSteps));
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
    isCountIn: () => timer !== null && posAt(d.now(), true) < 0,
    position: () => (timer === null ? 0 : posAt(d.now(), true)),
    positionAt: (tMs) => (timer === null ? null : posAt(tMs, false)),
  };
}
