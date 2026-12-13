import { useEffect, useRef, useState } from "preact/hooks";
import { loadProgress, recordRun, saveProgress } from "../progress/progress";
import type { KitPiece } from "../kit/types";
import type { JudgeSummary } from "../game/judge";
import type { Difficulty } from "../chart/types";
import { songStore } from "../storage/songs";
import { Badge, Button } from "../components";
import { PASS_ACCURACY, isLessonId } from "../lessons/lessons";
import { pieceName } from "./play/params";
import { rateLabel } from "./play/practice";
import { headlineFor, noHitsFor, noHitsText, recordsRun, resolvedNotes, showGrade, starsFor, tipFor } from "./play/resultsModel";
import type { PracticeInfo } from "./Play";
import "../styles/play.css";

interface Props {
  summary: JudgeSummary;
  songId: string;
  /** Song title for the run history (Progress). */
  title?: string;
  /** Previous best for THIS difficulty. */
  prevBest: number;
  difficulty: Difficulty;
  /** False for click-only practice: nothing is recorded. */
  ranked: boolean;
  lanes: readonly KitPiece[];
  /** What practice aids the run used (null on old call sites). */
  practice?: PracticeInfo | null;
  onRetry: () => void;
  onBack: () => void;
  /** Preview only (dev gallery): never write a best score. */
  preview?: boolean;
}

const tendency = (ms: number) => (Math.abs(ms) < 8 ? "on time" : ms < 0 ? `${Math.round(-ms)} ms early` : `${Math.round(ms)} ms late`);

/** Practice context line, e.g. "Speed 75% - Wait mode - 3 loop passes - hidden: snare, kick". */
export function practiceLine(p: PracticeInfo): string {
  const parts: string[] = [];
  if (p.minRate !== 1 || p.maxRate !== 1) parts.push(p.minRate === p.maxRate ? `Speed ${rateLabel(p.minRate)}` : `Speed ${rateLabel(p.minRate)}-${rateLabel(p.maxRate)}`);
  if (p.wait) parts.push("Wait mode");
  if (p.loopPasses > 0) parts.push(`${p.loopPasses} loop pass${p.loopPasses === 1 ? "" : "es"}`);
  if (p.hidden.length > 0) parts.push(`hidden: ${p.hidden.join(", ")}`);
  return parts.join(" - ");
}

const STAR_PATH = "M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z";

/** 1 to 3 stars over a static burst (no loop). Empty slots are outlines, so the count never relies on colour. */
function StarRow({ stars }: { stars: number }) {
  return (
    <div class="rs-stars" role="img" aria-label={`${stars} of 3 stars`}>
      {stars > 0 && (
        <svg class="rs-burst" viewBox="-50 -50 100 100" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M-2.5 -18 L0 -48 L2.5 -18 Z" transform={`rotate(${i * 30})`} />
          ))}
        </svg>
      )}
      {[1, 2, 3].map((n) => (
        <svg key={n} class={n <= stars ? "rs-star on" : "rs-star"} viewBox="0 0 24 24" aria-hidden="true" style={{ "--i": n - 1 } as Record<string, number>}>
          <path d={STAR_PATH} />
        </svg>
      ))}
    </div>
  );
}

export default function Results({ summary: s, songId, title, prevBest, difficulty, ranked: rankedIn, lanes, practice, onRetry, onBack, preview }: Props) {
  // Practice aids (speed, wait mode, loop, hidden pieces) never touch the normal best score: the storage has no
  // field for separate practice bests yet (see docs/m5-ui-report.md).
  const isPractice = !!practice?.active;
  const ranked = rankedIn && !isPractice;
  const resolved = resolvedNotes(s);
  const noNotes = resolved === 0;
  // Notes went by without a single hit: almost always a kit that is not connected. No stars, grade, tip or best.
  const noHits = noHitsFor(s);
  const help = noHits ? noHitsText(noHits) : null;
  const stars = starsFor(s);
  const grade = showGrade(s, { ranked: rankedIn, practice: isPractice });
  const lp = practice?.lastPass ?? null;
  const [saved, setSaved] = useState<"new" | "none" | "error">("none");

  // Run history, days played and best stars/grade (Progress). Once per Results screen; never for a preview or a run
  // that ended before any note was due.
  const recorded = useRef(false);
  useEffect(() => {
    // A run where nothing was hit (kit unplugged, phone left on) is not playing: no day, no run.
    if (recorded.current || !recordsRun(s, preview)) return;
    recorded.current = true;
    saveProgress(recordRun(loadProgress(), {
      at: Date.now(), songId, title: title ?? "", difficulty, score: s.score, accuracy: s.accuracy,
      grade: grade ? s.grade : null, stars, practice: !ranked,
    }));
  }, []);

  useEffect(() => {
    if (preview || !ranked || s.score <= prevBest) return;
    let alive = true;
    // A lesson has no song record; its best score is kept in progress (recordRun).
    if (isLessonId(songId)) { setSaved("new"); return; }
    songStore.setBestScore(songId, s.score, difficulty).then(
      () => { if (alive) setSaved("new"); },
      () => { if (alive) setSaved("error"); },
    );
    return () => { alive = false; };
  }, [s.score, prevBest, songId, difficulty, ranked, preview]);

  const maxBin = Math.max(1, ...s.histogram.bins);
  const timed = s.histogram.bins.some((b) => b > 0);
  const color = (id: string) => lanes.find((l) => l.id === id)?.color ?? "var(--alive)";
  const half = s.histogram.bins.length / 2;

  return (
    <div class="rs">
      <section class="ds-card rs-hero" aria-label="Result">
        {help ? (
          <>
            <svg class="rs-nohit-icon" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="8" rx="8" ry="3" /><path d="M4 8v8c0 1.7 3.6 3 8 3s8-1.3 8-3V8" /></svg>
            <h2 class="rs-head">{help.head}</h2>
            <p class="rs-nohit" role="status">{help.body}</p>
          </>
        ) : (
          <>
            <StarRow stars={stars} />
            <h2 class="rs-head">{headlineFor(stars, resolved)}</h2>
          </>
        )}
        {!help && <div class="rs-main">
          {grade && <div class="rs-letter" aria-label={`Grade ${s.grade}`}>{s.grade}</div>}
          <div class="rs-nums">
            <span class="rs-acc">{noNotes ? "-" : `${s.accuracy.toFixed(1)}%`}</span>
            <span class="rs-sub">Score {s.score.toLocaleString("en-US")} - Combo {s.maxCombo}</span>
          </div>
        </div>}
        {!help && <div class="rs-chips">
          {isPractice && <Badge>Practice run: not saved as best</Badge>}
          {!rankedIn && <Badge>Click-only practice: not saved</Badge>}
          {ranked && !noNotes && isLessonId(songId) && <Badge tone={s.accuracy >= PASS_ACCURACY ? "good" : "info"}>{s.accuracy >= PASS_ACCURACY ? "Clean run" : `Clean from ${PASS_ACCURACY}%`}</Badge>}
          {saved === "new" && <Badge tone="reward">New best!</Badge>}
          {saved === "error" && <span role="alert"><Badge>Could not save best score</Badge></span>}
          {saved === "none" && ranked && prevBest > 0 && <Badge>Best on {difficulty}: {prevBest.toLocaleString("en-US")}</Badge>}
        </div>}
        {!help && <p class="rs-tip"><span class="rs-tip-label">Tip</span> {tipFor(s, { practice: isPractice })}</p>}
        {help ? (
          <div class="rs-actions rs-actions-grid">
            <Button kind="play" onClick={() => { location.hash = "#/kit"; }}>Kit</Button>
            <Button onClick={() => { location.hash = "#/monitor"; }}>Monitor</Button>
            <Button onClick={onRetry}>Try again</Button>
            <Button onClick={onBack}>Back</Button>
          </div>
        ) : (
          <div class="rs-actions">
            <Button kind="play" onClick={onRetry}>Try again</Button>
            <Button onClick={onBack}>Back</Button>
          </div>
        )}
      </section>

      <section class="ds-card rs-detail" aria-label="Details">
        {isPractice && (
          <p class="rs-note" role="note">
            {practiceLine(practice!)}
            {practice?.loopSession && (noNotes ? " - No notes were played." : " - Totals over all passes played.")}
            {lp && lp.resolved > 0 && ` Last pass: ${Math.round(lp.accuracy)}% (${lp.perfect} perfect, ${lp.good} good, ${lp.ok} ok, ${lp.miss} miss).`}
          </p>
        )}
        <div class="rs-counts">
          <div><b class="rs-c-perfect">{s.perfect}</b><span>Perfect</span></div>
          <div><b class="rs-c-good">{s.good}</b><span>Good</span></div>
          <div><b class="rs-c-ok">{s.ok}</b><span>OK</span></div>
          <div><b class="rs-c-miss">{s.miss}</b><span>Miss</span></div>
        </div>
        {s.mode === "wait" ? (
          <p class="rs-note">Wait mode: the song waited for each note, so timing is not measured.</p>
        ) : !timed ? (
          <h3 class="rs-h">Timing <span class="rs-h-sub">no notes hit, so no timing yet{s.stray > 0 ? ` - ${s.stray} stray hit${s.stray === 1 ? "" : "s"}` : ""}</span></h3>
        ) : (
          <>
            <h3 class="rs-h">Timing <span class="rs-h-sub">{s.stray} stray hit{s.stray === 1 ? "" : "s"} (not counted) - {tendency(s.meanDeltaMs)}</span></h3>
            <div class="rs-hist" role="img" aria-label={`Timing histogram, overall ${tendency(s.meanDeltaMs)}`}>
              {s.histogram.bins.map((b, i) => (
                <i key={i} class={i === half - 1 || i === half ? "mid" : ""} style={{ transform: `scaleY(${b / maxBin})` }} title={`${b}`} />
              ))}
            </div>
            <div class="rs-axis"><span>Early {s.histogram.min} ms</span><span>0</span><span>Late +{s.histogram.max} ms</span></div>
          </>
        )}
        <h3 class="rs-h">Per piece</h3>
        {s.perPiece.map((p) => (
          <div class="rs-piece" key={p.piece}>
            <span class="rs-piece-name">{pieceName(p.piece)}</span>
            <span class="rs-bar"><i style={{ transform: `scaleX(${p.accuracy / 100})`, background: color(p.piece) }} /></span>
            <span class="rs-piece-acc">{Math.round(p.accuracy)}%</span>
            <span class="rs-piece-t">{p.hits > 0 ? tendency(p.meanDeltaMs) : "no hits"}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
