import type { JudgeSummary } from "../../game/judge";
import { GRADE_MIN_NOTES } from "./hudModel";
import { pieceName } from "./params";

/**
 * Results screen model (redesign screen 6): stars, headline, whether a grade letter is shown, and one tip.
 * Pure functions of the judge summary; nothing here changes how a run is judged or scored.
 *
 * Forgiving by design: every played run earns at least one star, and practice runs or very short runs never show a
 * big grade letter (a beginner should not see "F" for a practice pass).
 */

/** Accuracy (0..100) needed for 2 and 3 stars. One star for any run of at least GRADE_MIN_NOTES resolved notes. */
export const STAR_TWO = 70;
export const STAR_THREE = 90;
/** Mean timing error (ms) from which the tip talks about playing early or late. */
export const TENDENCY_TIP_MS = 25;
/** A piece below this accuracy (with enough notes) is "the hardest" in the tip. */
export const WEAK_PIECE_ACC = 65;
const WEAK_PIECE_MIN_NOTES = 4;

type Counts = Pick<JudgeSummary, "perfect" | "good" | "ok" | "miss" | "accuracy">;

export const resolvedNotes = (s: Pick<JudgeSummary, "perfect" | "good" | "ok" | "miss">): number => s.perfect + s.good + s.ok + s.miss;

/** 0 stars for a run shorter than GRADE_MIN_NOTES resolved notes; otherwise 1 to 3. */
export function starsFor(s: Counts): 0 | 1 | 2 | 3 {
  if (resolvedNotes(s) < GRADE_MIN_NOTES) return 0;
  if (s.accuracy >= STAR_THREE) return 3;
  if (s.accuracy >= STAR_TWO) return 2;
  return 1;
}

export function headlineFor(stars: 0 | 1 | 2 | 3, resolved: number): string {
  if (stars === 0) return resolved === 0 ? "No notes played" : "Short run";
  return ["", "Keep going!", "Nice playing!", "Great run!"][stars]!;
}

/**
 * The grade letter is shown only for a normal (ranked, no practice aids) run with at least GRADE_MIN_NOTES resolved
 * notes. Practice runs show a neutral "Practice run" chip instead.
 */
export function showGrade(s: Counts, opts: { ranked: boolean; practice: boolean }): boolean {
  return opts.ranked && !opts.practice && resolvedNotes(s) >= GRADE_MIN_NOTES;
}

/** One short, friendly tip for the next run. */
export function tipFor(s: JudgeSummary, opts: { practice: boolean }): string {
  const resolved = resolvedNotes(s);
  if (resolved === 0) return "Hit the pads when the notes reach the line. Try the demo song at 50% speed first.";
  if (s.mode === "wait") return "Wait mode helps you learn the pattern. Next, try it without wait mode at a slower speed.";
  if (resolved < GRADE_MIN_NOTES) return "Play a little longer to get stars and a grade.";
  let weak: JudgeSummary["perPiece"][number] | null = null;
  for (const p of s.perPiece) {
    if (p.total >= WEAK_PIECE_MIN_NOTES && p.accuracy < WEAK_PIECE_ACC && (!weak || p.accuracy < weak.accuracy)) weak = p;
  }
  if (weak) return `The ${pieceName(weak.piece).toLowerCase()} was the hardest part. Hide the other pieces in Practice and play it on its own.`;
  if (s.meanDeltaMs <= -TENDENCY_TIP_MS) return "You play a little early. Wait for the note to touch the line.";
  if (s.meanDeltaMs >= TENDENCY_TIP_MS) return "You play a little late. Hit together with the click.";
  if (s.accuracy >= STAR_THREE) return opts.practice ? "Ready for full speed without practice tools." : "Try a faster speed or a harder song next.";
  return "Loop the hardest part with A-B in Practice, then play the whole song again.";
}
