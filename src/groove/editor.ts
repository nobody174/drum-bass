import { PIECE_SORT } from "../chart/laneMap";
import type { PieceId } from "../kit/types";
import { BARS_RANGE, BPM_RANGE, TRACK_START_MAX, grooveProblems, maxBars, maxNotes, noteCount, roundBpm, stepsOf, stepsPerBar, totalSteps, type GrooveGrid } from "./grid";

/**
 * The editor's state machine: a groove plus undo/redo history. Pure and synchronous; the screen only
 * dispatches actions and renders the result. Every edit returns a new grid (arrays are never mutated), and an
 * action that changes nothing returns the very same state, so a no-op never fills the history.
 */

export const HISTORY_MAX = 100;
export const DEFAULT_BPM = 100;
export const DEFAULT_BARS = 2;

export interface EditorState {
  grid: GrooveGrid;
  past: GrooveGrid[];
  future: GrooveGrid[];
  /** Kind of the last history-making action; consecutive tempo (or bar count) changes, or the notes of one recording pass, share one history entry. */
  last: string | null;
}

export type EditorAction =
  | { type: "toggle"; piece: PieceId; step: number }
  | { type: "bpm"; bpm: number }
  | { type: "bars"; bars: number }
  | { type: "clearBar"; bar: number }
  | { type: "clearAll" }
  | { type: "copyBar"; bar: number }
  | { type: "repeatBar"; bar: number }
  | { type: "undo" }
  | { type: "redo" }
  /** A note played while recording; adds only, never removes. `session` makes one pass a single undo step. */
  | { type: "record"; piece: PieceId; step: number; session: number }
  | { type: "load"; grid: GrooveGrid }
  /** Where bar 1 sits in the backing track; also turns the groove into one that follows a track. */
  | { type: "start"; sec: number };

export const emptyGrid = (): GrooveGrid => ({ bpm: DEFAULT_BPM, beatsPerBar: 4, bars: DEFAULT_BARS, cells: {} });

export const newEditor = (grid: GrooveGrid = emptyGrid()): EditorState => ({ grid, past: [], future: [], last: null });

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

function withCells(g: GrooveGrid, cells: GrooveGrid["cells"]): GrooveGrid {
  return { ...g, cells };
}

/** Same grid with one piece's steps replaced (an empty list removes the piece). */
function setSteps(g: GrooveGrid, piece: PieceId, steps: number[]): GrooveGrid {
  const cells = { ...g.cells };
  if (steps.length) cells[piece] = steps;
  else delete cells[piece];
  return withCells(g, cells);
}

const piecesOf = (g: GrooveGrid): PieceId[] => (Object.keys(g.cells) as PieceId[]).filter((p) => stepsOf(g, p).length > 0);

/** First step and one-past-last step of a bar. */
export function barSteps(g: Pick<GrooveGrid, "beatsPerBar">, bar: number): { from: number; to: number } {
  const per = stepsPerBar(g.beatsPerBar);
  return { from: bar * per, to: (bar + 1) * per };
}

/** Steps of every piece cut to the first `total` steps (used when the groove gets shorter). */
function truncate(g: GrooveGrid, bars: number): GrooveGrid {
  const next: GrooveGrid = { ...g, bars, cells: {} };
  const max = totalSteps(next);
  for (const p of piecesOf(g)) {
    const kept = stepsOf(g, p).filter((s) => s < max);
    if (kept.length) next.cells[p] = kept;
  }
  return next;
}

/** Puts the notes of bar `from` into bar `to`, replacing whatever was there. */
function copyInto(g: GrooveGrid, from: number, to: number): GrooveGrid {
  const a = barSteps(g, from);
  const b = barSteps(g, to);
  const shift = b.from - a.from;
  const next: GrooveGrid = { ...g, cells: {} };
  for (const p of piecesOf(g)) {
    const steps = stepsOf(g, p);
    const merged = [...steps.filter((s) => s < b.from || s >= b.to), ...steps.filter((s) => s >= a.from && s < a.to).map((s) => s + shift)].sort((x, y) => x - y);
    if (merged.length) next.cells[p] = merged;
  }
  return next;
}

function clearRange(g: GrooveGrid, from: number, to: number): GrooveGrid {
  const next: GrooveGrid = { ...g, cells: {} };
  for (const p of piecesOf(g)) {
    const kept = stepsOf(g, p).filter((s) => s < from || s >= to);
    if (kept.length) next.cells[p] = kept;
  }
  return next;
}

const sameGrid = (a: GrooveGrid, b: GrooveGrid): boolean => {
  if (a.bpm !== b.bpm || a.bars !== b.bars || a.beatsPerBar !== b.beatsPerBar || a.track?.startSec !== b.track?.startSec) return false;
  const pa = piecesOf(a);
  const pb = piecesOf(b);
  if (pa.length !== pb.length) return false;
  return pa.every((p) => {
    const x = stepsOf(a, p);
    const y = stepsOf(b, p);
    return x.length === y.length && x.every((s, i) => s === y[i]);
  });
};

function commit(st: EditorState, grid: GrooveGrid, kind: string): EditorState {
  if (sameGrid(st.grid, grid)) return st;
  const coalesce = (kind === "bpm" || kind === "bars" || kind === "start" || kind.startsWith("record:")) && st.last === kind && st.past.length > 0;
  const past = coalesce ? st.past : [...st.past, st.grid].slice(-HISTORY_MAX);
  return { grid, past, future: [], last: kind };
}

export function editorReduce(st: EditorState, a: EditorAction): EditorState {
  const g = st.grid;
  switch (a.type) {
    case "toggle": {
      if (!PIECE_SORT.includes(a.piece) || !Number.isInteger(a.step) || a.step < 0 || a.step >= totalSteps(g)) return st;
      const steps = stepsOf(g, a.piece);
      if (steps.includes(a.step)) return commit(st, setSteps(g, a.piece, steps.filter((s) => s !== a.step)), "toggle");
      if (noteCount(g) >= maxNotes(g)) return st;
      return commit(st, setSteps(g, a.piece, [...steps, a.step].sort((x, y) => x - y)), "toggle");
    }
    case "record": {
      if (!PIECE_SORT.includes(a.piece) || !Number.isInteger(a.step) || a.step < 0 || a.step >= totalSteps(g)) return st;
      const steps = stepsOf(g, a.piece);
      if (steps.includes(a.step) || noteCount(g) >= maxNotes(g)) return st;
      return commit(st, setSteps(g, a.piece, [...steps, a.step].sort((x, y) => x - y)), `record:${a.session}`);
    }
    case "bpm": {
      if (!Number.isFinite(a.bpm)) return st;
      return commit(st, { ...g, bpm: clamp(roundBpm(a.bpm, !!g.track), BPM_RANGE.min, BPM_RANGE.max) }, "bpm");
    }
    case "bars": {
      if (!Number.isFinite(a.bars)) return st;
      const bars = clamp(Math.round(a.bars), BARS_RANGE.min, maxBars(g));
      return commit(st, bars < g.bars ? truncate(g, bars) : { ...g, bars }, "bars");
    }
    case "clearBar": {
      if (a.bar < 0 || a.bar >= g.bars) return st;
      const r = barSteps(g, a.bar);
      return commit(st, clearRange(g, r.from, r.to), "clearBar");
    }
    case "clearAll":
      return commit(st, { ...g, cells: {} }, "clearAll");
    case "copyBar": {
      if (a.bar < 0 || a.bar >= g.bars) return st;
      let base = g;
      if (a.bar + 1 >= g.bars) {
        if (g.bars >= maxBars(g)) return st;
        base = { ...g, bars: g.bars + 1 };
      }
      return commit(st, copyInto(base, a.bar, a.bar + 1), "copyBar");
    }
    case "repeatBar": {
      if (a.bar < 0 || a.bar >= g.bars) return st;
      let next = g;
      for (let b = a.bar + 1; b < g.bars; b++) next = copyInto(next, a.bar, b);
      return commit(st, next, "repeatBar");
    }
    case "undo": {
      const prev = st.past[st.past.length - 1];
      if (!prev) return st;
      return { grid: prev, past: st.past.slice(0, -1), future: [g, ...st.future].slice(0, HISTORY_MAX), last: null };
    }
    case "redo": {
      const next = st.future[0];
      if (!next) return st;
      return { grid: next, past: [...st.past, g].slice(-HISTORY_MAX), future: st.future.slice(1), last: null };
    }
    case "load":
      return newEditor(a.grid);
    case "start": {
      if (!Number.isFinite(a.sec)) return st;
      const track = { startSec: clamp(Math.round(a.sec * 1000) / 1000, 0, TRACK_START_MAX) };
      if (g.track) return commit(st, { ...g, track }, "start");
      // Becoming a track groove is not an undo step: undo must not take the song-length rules away from an attached track.
      const mark = (x: GrooveGrid): GrooveGrid => (x.track ? x : { ...x, track });
      return { grid: mark(g), past: st.past.map(mark), future: st.future.map(mark), last: null };
    }
  }
}

/** The draft the screen keeps between visits (a plain grid, no history). */
export function serializeDraft(g: GrooveGrid): string {
  const cells: Record<string, number[]> = {};
  for (const p of piecesOf(g)) cells[p] = stepsOf(g, p);
  return JSON.stringify({ v: 1, bpm: g.bpm, beatsPerBar: g.beatsPerBar, bars: g.bars, cells, track: g.track });
}

/** Reads a stored draft back; anything that is not a valid groove (an empty one is fine) gives null. */
export function parseDraft(raw: string | null): GrooveGrid | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as { v?: unknown; bpm?: unknown; beatsPerBar?: unknown; bars?: unknown; cells?: unknown; track?: { startSec?: unknown } };
    if (d.v !== 1 || typeof d.bpm !== "number" || typeof d.beatsPerBar !== "number" || typeof d.bars !== "number") return null;
    if (!d.cells || typeof d.cells !== "object" || Array.isArray(d.cells)) return null;
    const grid: GrooveGrid = { bpm: d.bpm, beatsPerBar: d.beatsPerBar, bars: d.bars, cells: {} };
    if (d.track !== undefined) {
      if (typeof d.track?.startSec !== "number") return null;
      grid.track = { startSec: d.track.startSec };
    }
    for (const [piece, steps] of Object.entries(d.cells as Record<string, unknown>)) {
      if (!PIECE_SORT.includes(piece as PieceId) || !Array.isArray(steps)) return null;
      if (steps.some((s) => typeof s !== "number")) return null;
      grid.cells[piece as PieceId] = steps as number[];
    }
    const empty = noteCount(grid) === 0;
    const problems = grooveProblems(grid).filter((p) => !(empty && p === "Add at least one note."));
    return problems.length ? null : grid;
  } catch {
    return null;
  }
}
