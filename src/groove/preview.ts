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
  start(): void;
  stop(): void;
  isPlaying(): boolean;
  /** Loop position in steps (0 .. total), advanced to the present moment. */
  position(): number;
}

export const TICK_MS = 10;
/** A long gap (tab in the background) is skipped, not replayed as a burst. */
const MAX_GAP_MS = 250;

export function createPreview(d: PreviewDeps): Preview {
  let timer: number | null = null;
  let pos = 0;
  let last = 0;

  const advance = (to: number, fire: boolean): void => {
    const g = d.getGrid();
    const total = totalSteps(g);
    const per = stepsPerBar(g.beatsPerBar);
    const dt = Math.min(MAX_GAP_MS, Math.max(0, to - last));
    last = to;
    const base = pos >= total ? pos % total : pos;
    const next = base + dt / 1000 / stepSec(g.bpm);
    if (fire) {
      for (const s of crossedSteps(base, next, total)) {
        if (d.clickOn() && s % STEPS_PER_BEAT === 0) d.click(s % per === 0);
        for (const piece of Object.keys(g.cells) as PieceId[]) {
          if (!stepsOf(g, piece).includes(s)) continue;
          const note = d.noteFor(piece);
          if (note !== null) d.hit(note, GROOVE_VELOCITY);
        }
      }
    }
    pos = next % total;
  };

  return {
    start() {
      if (timer !== null) return;
      pos = 0;
      last = d.now();
      timer = d.setTimer(function tick() {
        advance(d.now(), true);
        if (timer !== null) timer = d.setTimer(tick, TICK_MS);
      }, 0);
    },
    stop() {
      if (timer !== null) d.clearTimer(timer);
      timer = null;
    },
    isPlaying: () => timer !== null,
    position() {
      if (timer === null) return 0;
      const g = d.getGrid();
      const total = totalSteps(g);
      const dt = Math.min(MAX_GAP_MS, Math.max(0, d.now() - last));
      return (pos + dt / 1000 / stepSec(g.bpm)) % total;
    },
  };
}
