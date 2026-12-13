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
/** With a backing track a groove can run as long as a whole song ... */
export const TRACK_BARS_MAX = 200;
/** ... and bar 1 may sit this far into the track. */
export const TRACK_START_MAX = 180;
/** A 16-bar 4/4 groove has 256 steps per piece; this only guards against absurd input. */
export const MAX_NOTES = 4096;
/** The same guard for a track groove: above what a full grid of the longest one can hold. */
export const TRACK_MAX_NOTES = 100_000;

export interface GrooveGrid {
  bpm: number;
  beatsPerBar: number;
  bars: number;
  /** Piece id -> step indexes with a note (any order; duplicates are ignored). */
  cells: Partial<Record<PieceId, number[]>>;
  /**
   * Set once the groove follows a backing track: `startSec` is where bar 1 sits in the audio. Such a groove may be
   * long and use a tempo with two decimals. It stays set when the audio itself is removed.
   */
  track?: { startSec: number };
}

export const maxNotes = (g: Pick<GrooveGrid, "track">): number => (g.track ? TRACK_MAX_NOTES : MAX_NOTES);
export const maxBars = (g: Pick<GrooveGrid, "track">): number => (g.track ? TRACK_BARS_MAX : BARS_RANGE.max);
export const roundBpm = (bpm: number, track: boolean): number => (track ? Math.round(bpm * 100) / 100 : Math.round(bpm));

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
  if (roundBpm(g.bpm, !!g.track) !== g.bpm || g.bpm < BPM_RANGE.min || g.bpm > BPM_RANGE.max) out.push(`Tempo must be ${g.track ? "" : "a whole number "}from ${BPM_RANGE.min} to ${BPM_RANGE.max} BPM.`);
  if (!Number.isInteger(g.bars) || g.bars < BARS_RANGE.min || g.bars > maxBars(g)) out.push(`A groove has ${BARS_RANGE.min} to ${maxBars(g)} bars.`);
  if (g.track && !(g.track.startSec >= 0 && g.track.startSec <= TRACK_START_MAX)) out.push(`Bar 1 must start within the first ${TRACK_START_MAX} seconds of the track.`);
  if (!Number.isInteger(g.beatsPerBar) || g.beatsPerBar < BEATS_RANGE.min || g.beatsPerBar > BEATS_RANGE.max) out.push(`Beats per bar must be ${BEATS_RANGE.min} to ${BEATS_RANGE.max}.`);
  if (out.length) return out;
  const max = totalSteps(g);
  for (const piece of Object.keys(g.cells) as PieceId[]) {
    if (!PIECE_SORT.includes(piece)) out.push(`Unknown piece "${String(piece).slice(0, 20)}".`);
    for (const s of g.cells[piece] ?? []) if (!Number.isInteger(s) || s < 0 || s >= max) out.push(`A ${piece} note is outside the groove (step ${String(s).slice(0, 12)}).`);
  }
  const n = noteCount(g);
  if (n === 0) out.push("Add at least one note.");
  if (n > maxNotes(g)) out.push(`Too many notes (${n}); the limit is ${maxNotes(g)}.`);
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
 * notes that fall outside the groove's length. Needs `startBpm`; `beatsPerBar` defaults to 4. A groove that follows
 * a backing track is recognised by its audio, or (audio lost in a light backup) by what only such a groove can have.
 */
export function notesToGrid(
  notes: readonly NoteEvent[],
  meta: Pick<SongMeta, "startBpm" | "tempoMap" | "beatsPerBar" | "lengthSec"> & { delayMs?: number },
  hasAudio = false,
): { grid: GrooveGrid; dropped: number } {
  const raw = meta.startBpm ?? meta.tempoMap?.[0]?.bpm ?? 120;
  const rawBar = (60 / raw) * (meta.beatsPerBar && meta.beatsPerBar >= 1 ? meta.beatsPerBar : 4);
  const startSec = Math.min(TRACK_START_MAX, Math.max(0, (meta.delayMs ?? 0) / 1000));
  const track = hasAudio || startSec > 0 || !Number.isInteger(raw) || (meta.lengthSec ?? 0) / rawBar > BARS_RANGE.max + 0.5;
  const bpm = roundBpm(raw, track);
  const beatsPerBar = meta.beatsPerBar && meta.beatsPerBar >= 1 ? meta.beatsPerBar : 4;
  const sec = stepSec(bpm);
  const lastStep = notes.reduce((m, n) => Math.max(m, Math.round(n.timeSec / sec)), 0);
  const perBar = stepsPerBar(beatsPerBar);
  const byLength = meta.lengthSec ? Math.ceil(meta.lengthSec / barSec({ bpm, beatsPerBar }) - 1e-6) : 0;
  const bars = Math.min(track ? TRACK_BARS_MAX : BARS_RANGE.max, Math.max(BARS_RANGE.min, byLength, Math.floor(lastStep / perBar) + 1));
  const grid: GrooveGrid = { bpm, beatsPerBar, bars, cells: {}, ...(track ? { track: { startSec } } : {}) };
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
