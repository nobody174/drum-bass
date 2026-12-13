import type { Difficulty, NoteEvent } from "../chart/types";

/**
 * Song tier (redesign screen 4), worked out from the chart so it applies to any imported song.
 * The limits are estimates: they are meant to be tuned on the owner's benchmark songs once those charts exist
 * (docs/reviews/song-tiers.md).
 */
export type Tier = "beginner" | "intermediate" | "hard";
export const TIERS: readonly Tier[] = ["beginner", "intermediate", "hard"];
export const TIER_LABEL: Record<Tier, string> = { beginner: "Beginner", intermediate: "Intermediate", hard: "Hard" };

export const TIER_LIMITS = {
  /** Beginner: at most this many hit moments per second in the busy parts ... */
  beginnerRate: 4.5,
  /** ... and at most this many main pieces. */
  beginnerPieces: 4,
  /** Hard: more hit moments per second than this ... */
  hardRate: 6.5,
  /** ... or more kick hits per second than this (double bass, fast kick runs). */
  hardKickRate: 4.5,
  /** A piece is "main" when it has at least this share of the notes (a short fill does not count). */
  mainShare: 0.03,
} as const;

const WINDOW_SEC = 4;
/** Notes closer than this are one hit moment (a chord such as kick + hi-hat). */
const SAME_HIT_SEC = 0.02;

/** Hit moments per second in the busy parts: the 90th percentile over 4 s windows (ignoring silent ones). */
export function busyRate(times: readonly number[]): number {
  const hits: number[] = [];
  for (const t of [...times].sort((a, b) => a - b)) {
    if (!hits.length || t - hits[hits.length - 1]! > SAME_HIT_SEC) hits.push(t);
  }
  if (hits.length < 2) return 0;
  const first = hits[0]!;
  const span = hits[hits.length - 1]! - first;
  // A short chart is measured over at least half a window, so two quick hits alone are not a high rate.
  if (span <= WINDOW_SEC) return (hits.length - 1) / Math.max(span, WINDOW_SEC / 2);
  const rates: number[] = [];
  let lo = 0;
  let hi = 0;
  // Half-overlapping windows, plus one that ends on the last hit so the end of the chart counts too.
  const last = first + span;
  const starts: number[] = [];
  for (let s = first; s + WINDOW_SEC < last; s += WINDOW_SEC / 2) starts.push(s);
  starts.push(last - WINDOW_SEC + SAME_HIT_SEC);
  for (const start of starts) {
    while (lo < hits.length && hits[lo]! < start) lo++;
    while (hi < hits.length && hits[hi]! < start + WINDOW_SEC) hi++;
    if (hi > lo) rates.push((hi - lo) / WINDOW_SEC);
  }
  rates.sort((a, b) => a - b);
  return rates[Math.round((rates.length - 1) * 0.9)] ?? 0;
}

export function tierOfNotes(notes: readonly NoteEvent[]): Tier | null {
  if (notes.length === 0) return null;
  const count = new Map<string, number>();
  for (const n of notes) count.set(n.piece, (count.get(n.piece) ?? 0) + 1);
  const mainPieces = [...count.values()].filter((c) => c / notes.length >= TIER_LIMITS.mainShare).length;
  const rate = busyRate(notes.map((n) => n.timeSec));
  const kickRate = busyRate(notes.filter((n) => n.piece === "kick").map((n) => n.timeSec));
  if (rate > TIER_LIMITS.hardRate || kickRate > TIER_LIMITS.hardKickRate) return "hard";
  if (rate <= TIER_LIMITS.beginnerRate && mainPieces <= TIER_LIMITS.beginnerPieces) return "beginner";
  return "intermediate";
}

const HARDEST_FIRST: readonly Difficulty[] = ["expert", "hard", "medium", "easy"];

/** A song's tier in the Songs list comes from its fullest chart (the highest difficulty it has). Song start shows the chosen chart's. */
export function songTier(notesByDifficulty: Partial<Record<Difficulty, readonly NoteEvent[]>>): Tier | null {
  for (const d of HARDEST_FIRST) {
    const notes = notesByDifficulty[d];
    if (notes?.length) return tierOfNotes(notes);
  }
  return null;
}
