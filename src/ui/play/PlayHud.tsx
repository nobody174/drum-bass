import { useEffect, useRef } from "preact/hooks";

export interface HudProps {
  /** Current combo (a cheap field read, polled every frame). */
  getCombo: () => number;
  /** Score and grade so far (builds a summary, so it is polled at 10 Hz only). */
  getScore: () => { score: number; grade: string | null };
  reducedMotion: boolean;
  showPause: boolean;
  showTools: boolean;
  display: "kit" | "lanes";
  practiceOpen: boolean;
  onPause: () => void;
  onSwitchDisplay: () => void;
  onPractice: () => void;
}

const SCORE_POLL_MS = 100;

/**
 * Gutter HUD: combo on the left, score, grade and controls on the right. Plain DOM over the full-bleed canvas;
 * the numbers are written straight to text nodes from one RAF loop so a hit never re-renders the Play screen.
 */
export function PlayHud(p: HudProps) {
  const comboRef = useRef<HTMLSpanElement>(null);
  const comboBox = useRef<HTMLDivElement>(null);
  const scoreRef = useRef<HTMLSpanElement>(null);
  const gradeRef = useRef<HTMLSpanElement>(null);
  const gradeRow = useRef<HTMLSpanElement>(null);
  const getCombo = useRef(p.getCombo);
  const getScore = useRef(p.getScore);
  getCombo.current = p.getCombo;
  getScore.current = p.getScore;
  const reduced = p.reducedMotion;

  useEffect(() => {
    let raf = 0;
    let lastCombo = -1;
    let lastScore = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const c = getCombo.current();
      if (c !== lastCombo) {
        if (comboRef.current) comboRef.current.textContent = c >= 2 ? String(c) : "";
        if (comboBox.current) comboBox.current.style.opacity = c >= 2 ? "1" : "0";
        if (c > lastCombo && c >= 2 && !reduced) comboBox.current?.animate?.([{ transform: "scale(1.18)" }, { transform: "scale(1)" }], { duration: 120, easing: "ease-out" });
        lastCombo = c;
      }
      if (now - lastScore >= SCORE_POLL_MS) {
        lastScore = now;
        const s = getScore.current();
        if (scoreRef.current) scoreRef.current.textContent = s.score.toLocaleString("en-US");
        if (gradeRef.current) gradeRef.current.textContent = s.grade ?? "";
        // The row keeps its space while hidden, so the score never jumps when the grade appears.
        if (gradeRow.current) gradeRow.current.style.visibility = s.grade ? "visible" : "hidden";
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  return (
    <>
      <div class="pl-gutter pl-gutter-l">
        <div class="pl-combo" ref={comboBox} aria-live="off" style={{ opacity: 0 }}>
          <span class="pl-combo-n" ref={comboRef} />
          <span class="pl-hud-label">Combo</span>
        </div>
        {p.showTools && (
          <button class="pl-tool pl-tool-practice" aria-expanded={p.practiceOpen} onClick={p.onPractice}>Practice</button>
        )}
      </div>
      <div class="pl-gutter pl-gutter-r">
        <div class="pl-score">
          <span class="pl-hud-label">Score</span>
          <span class="pl-score-n" ref={scoreRef}>0</span>
          <span class="pl-grade-row" ref={gradeRow} style={{ visibility: "hidden" }}>
            <span class="pl-hud-label">Grade</span>
            <span class="pl-grade" ref={gradeRef} />
          </span>
        </div>
        {p.showPause && (
          <button class="pl-pause" aria-label="Pause" onClick={p.onPause}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
          </button>
        )}
        {p.showTools && (
          <button class="pl-tool" aria-label={p.display === "kit" ? "Switch to lanes view" : "Switch to kit view"} onClick={p.onSwitchDisplay}>
            {p.display === "kit" ? "Lanes" : "Kit view"}
          </button>
        )}
      </div>
    </>
  );
}
