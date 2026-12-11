import type { JudgeSummary } from "../game/judge";
import { createDefaultPreset } from "../kit";
import type { PracticeInfo } from "./Play";
import Results from "./Results";

/**
 * Developer preview of the Results screen with made-up numbers (#/dev/results, ?v=practice | short | low | nohits).
 * Used for screenshots and the layout check; it never writes a best score.
 */
const BINS = [0, 1, 2, 4, 9, 14, 12, 6, 3, 1, 0, 0];

function sample(v: string): { summary: JudgeSummary; practice: PracticeInfo | null } {
  const base: JudgeSummary = {
    mode: "play", total: 124, waited: 0, perfect: 78, good: 30, ok: 9, miss: 7, stray: 3, maxCombo: 41,
    accuracy: 87.3, grade: "A", score: 10940, meanDeltaMs: 9,
    histogram: { min: -120, max: 120, bins: BINS },
    perPiece: [
      { piece: "hihat", hits: 58, total: 60, accuracy: 93, meanDeltaMs: 4, stats: { perfect: 0, good: 0, ok: 0, miss: 0, stray: 0, waited: 0, sumDelta: 0 } },
      { piece: "snare", hits: 28, total: 32, accuracy: 85, meanDeltaMs: 14, stats: { perfect: 0, good: 0, ok: 0, miss: 0, stray: 0, waited: 0, sumDelta: 0 } },
      { piece: "kick", hits: 31, total: 32, accuracy: 77, meanDeltaMs: -22, stats: { perfect: 0, good: 0, ok: 0, miss: 0, stray: 0, waited: 0, sumDelta: 0 } },
    ] as JudgeSummary["perPiece"],
  };
  if (v === "practice") {
    return {
      summary: { ...base, accuracy: 41.5, grade: "F", score: 3120, perfect: 20, good: 14, ok: 10, miss: 40, maxCombo: 9 },
      practice: { active: true, minRate: 0.75, maxRate: 0.75, wait: false, loopPasses: 3, hidden: [], loopSession: true, lastPass: null },
    };
  }
  if (v === "short") return { summary: { ...base, perfect: 2, good: 1, ok: 0, miss: 1, accuracy: 68, grade: "C", score: 300, maxCombo: 3 }, practice: null };
  if (v === "nohits") {
    const zero = { perfect: 0, good: 0, ok: 0, miss: 0, stray: 0, waited: 0, sumDelta: 0 };
    return {
      summary: {
        ...base, perfect: 0, good: 0, ok: 0, miss: 124, stray: 0, accuracy: 0, grade: "F", score: 0, maxCombo: 0, meanDeltaMs: 0,
        histogram: { min: -120, max: 120, bins: new Array(12).fill(0) },
        perPiece: base.perPiece.map((x) => ({ ...x, hits: 0, accuracy: 0, meanDeltaMs: 0, stats: zero })) as JudgeSummary["perPiece"],
      },
      practice: null,
    };
  }
  if (v === "low") return { summary: { ...base, accuracy: 55, grade: "D", score: 5200, perfect: 30, good: 30, ok: 20, miss: 44, maxCombo: 12 }, practice: null };
  return { summary: base, practice: null };
}

export default function ResultsPreview({ query }: { query: URLSearchParams }) {
  const { summary, practice } = sample(query.get("v") ?? "");
  const lanes = createDefaultPreset().pieces.filter((p) => summary.perPiece.some((x) => x.piece === p.id));
  return (
    <div class="play">
      <div class="pl-results">
        <Results
          summary={summary}
          songId="preview"
          prevBest={9800}
          difficulty="expert"
          ranked
          lanes={lanes}
          practice={practice}
          preview
          onRetry={() => {}}
          onBack={() => { location.hash = "#/dev/components"; }}
        />
      </div>
    </div>
  );
}
