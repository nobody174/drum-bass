import { PIECE_SORT, sortNotes } from "../chart/laneMap";
import type { NoteEvent, SongMeta } from "../chart/types";
import type { PieceId } from "../kit/types";

/**
 * The "Make your own groove" model: a grid of 16th-note steps per piece. A step is an integer counted from
 * the start of the groove (bar 1, beat 1 = step 0). Times are derived from the tempo, never stored, so a
 * groove is fully described by its notes plus `meta.startBpm`, `meta.beatsPerBar` and `meta.lengthSec`.
 * Pure functions only: nothing here touches audio, storage or the UI.
 */

/** 16th notes. The editor may show 8ths by default, but every note sits on this lattice. */
export const STEPS_PER_BEAT = 4;
/** One fixed velocity: the grid has no dynamics. */
export const GROOVE_VELOCITY = 100;
export const BPM_RANGE = { min: 40, max: 200 } as const;
export const BARS_RANGE = { min: 1, max: 16 } as const;
export const BEATS_RANGE = { min: 1, max: 8 } as const;
/** A 16-bar 4/4 groove has 256 steps per piece; this only guards against absurd input. */
export const MAX_NOTES = 4096;

export interface GrooveGrid {
  bpm: number;
  beatsPerBar: number;
  bars: number;
  /** Piece id -> step indexes with a note (any order; duplicates are ignored). */
  cells: Partial<Record<PieceId, number[]>>;
}

export const stepsPerBar = (beatsPerBar: number): number => beatsPerBar * STEPS_PER_BEAT;
export const totalSteps = (g: Pick<GrooveGrid, "bars" | "beatsPerBar">): number => g.bars * stepsPerBar(g.beatsPerBar);
export const stepSec = (bpm: number): number => 60 / bpm / STEPS_PER_BEAT;
export const barSec = (g: Pick<GrooveGrid, "bpm" | "beatsPerBar">): number => (60 / g.bpm) * g.beatsPerBar;
export const grooveLengthSec = (g: Pick<GrooveGrid, "bpm" | "beatsPerBar" | "bars">): number => g.bars * barSec(g);

/** Distinct, sorted, in-range integer steps of one piece (invalid entries are dropped). */
export function stepsOf(g: GrooveGrid, piece: PieceId): number[] {
  const max = totalSteps(g);
  const out = new Set<number>();
  for (const s of g.cells[piece] ?? []) if (Number.isInteger(s) && s >= 0 && s < max) out.add(s);
  return [...out].sort((a, b) => a - b);
}

export function noteCount(g: GrooveGrid): number {
  return (Object.keys(g.cells) as PieceId[]).reduce((n, p) => n + stepsOf(g, p).length, 0);
}

/** Everything that would stop a groove from being saved, as plain sentences (empty when it is fine). */
export function grooveProblems(g: GrooveGrid): string[] {
  const out: string[] = [];
  if (!Number.isInteger(g.bpm) || g.bpm < BPM_RANGE.min || g.bpm > BPM_RANGE.max) out.push(`Tempo must be a whole number from ${BPM_RANGE.min} to ${BPM_RANGE.max} BPM.`);
  if (!Number.isInteger(g.bars) || g.bars < BARS_RANGE.min || g.bars > BARS_RANGE.max) out.push(`A groove has ${BARS_RANGE.min} to ${BARS_RANGE.max} bars.`);
  if (!Number.isInteger(g.beatsPerBar) || g.beatsPerBar < BEATS_RANGE.min || g.beatsPerBar > BEATS_RANGE.max) out.push(`Beats per bar must be ${BEATS_RANGE.min} to ${BEATS_RANGE.max}.`);
  if (out.length) return out;
  const max = totalSteps(g);
  for (const piece of Object.keys(g.cells) as PieceId[]) {
    if (!PIECE_SORT.includes(piece)) out.push(`Unknown piece "${String(piece).slice(0, 20)}".`);
    for (const s of g.cells[piece] ?? []) if (!Number.isInteger(s) || s < 0 || s >= max) out.push(`A ${piece} note is outside the groove (step ${String(s).slice(0, 12)}).`);
  }
  const n = noteCount(g);
  if (n === 0) out.push("Add at least one note.");
  if (n > MAX_NOTES) out.push(`Too many notes (${n}); the limit is ${MAX_NOTES}.`);
  return out;
}

/** The chart notes of a groove: sorted by time then piece order, one fixed velocity. */
export function gridToNotes(g: GrooveGrid): NoteEvent[] {
  const sec = stepSec(g.bpm);
  const notes: NoteEvent[] = [];
  for (const piece of PIECE_SORT) for (const s of stepsOf(g, piece)) notes.push({ timeSec: s * sec, piece, velocity: GROOVE_VELOCITY, source: "editor" });
  return sortNotes(notes);
}

/**
 * Reads a saved groove back into a grid (for editing). Notes snap to the nearest 16th; `dropped` counts
 * notes that fall outside the groove's length. Needs `startBpm`; `beatsPerBar` defaults to 4.
 */
export function notesToGrid(
  notes: readonly NoteEvent[],
  meta: Pick<SongMeta, "startBpm" | "tempoMap" | "beatsPerBar" | "lengthSec">,
): { grid: GrooveGrid; dropped: number } {
  const bpm = Math.round(meta.startBpm ?? meta.tempoMap?.[0]?.bpm ?? 120);
  const beatsPerBar = meta.beatsPerBar && meta.beatsPerBar >= 1 ? meta.beatsPerBar : 4;
  const sec = stepSec(bpm);
  const lastStep = notes.reduce((m, n) => Math.max(m, Math.round(n.timeSec / sec)), 0);
  const perBar = stepsPerBar(beatsPerBar);
  const byLength = meta.lengthSec ? Math.ceil(meta.lengthSec / barSec({ bpm, beatsPerBar }) - 1e-6) : 0;
  const bars = Math.min(BARS_RANGE.max, Math.max(BARS_RANGE.min, byLength, Math.floor(lastStep / perBar) + 1));
  const grid: GrooveGrid = { bpm, beatsPerBar, bars, cells: {} };
  const max = totalSteps(grid);
  let dropped = 0;
  for (const n of notes) {
    const s = Math.round(n.timeSec / sec);
    if (s < 0 || s >= max) {
      dropped++;
      continue;
    }
    const list = (grid.cells[n.piece] ??= []);
    if (!list.includes(s)) list.push(s);
  }
  for (const p of Object.keys(grid.cells) as PieceId[]) grid.cells[p]!.sort((a, b) => a - b);
  return { grid, dropped };
}
