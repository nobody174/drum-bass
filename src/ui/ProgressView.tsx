import { Badge, Button } from "../components";
import {
  recentDays, runDateLabel, streak, totalStars, weekdayLetter, type ProgressData, type SongBestRow,
} from "../progress/progress";
import "../styles/progress.css";

const DIFF_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard", expert: "Expert" } as const;
const STAR_PATH = "M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z";

/** 0 to 3 small stars; empty ones are outlines, and the count is in the label (never colour alone). */
function Stars({ n }: { n: number }) {
  return (
    <span class="pg-stars" role="img" aria-label={`${n} of 3 stars`}>
      {[1, 2, 3].map((i) => (
        <svg key={i} class={i <= n ? "on" : ""} viewBox="0 0 24 24" aria-hidden="true"><path d={STAR_PATH} /></svg>
      ))}
    </span>
  );
}

/**
 * Progress (redesign screen 7, phase 9): streak row, total stars, personal bests per song and difficulty, last 5 runs.
 * Presentational: data comes in through props (see Progress.tsx).
 */
export function ProgressView(props: {
  data: ProgressData;
  songs: SongBestRow[];
  /** Ids of songs still in the library (stars of deleted songs are not counted). */
  songIds: ReadonlySet<string>;
  today: string;
  onPlayDemo: () => void;
  demoBusy?: boolean;
  demoMessage?: string | null;
}) {
  const { data, today } = props;
  // A best row needs its grade and stars from a recorded run; a score alone (saved before Progress existed) is hidden.
  const songs = props.songs.map((s) => ({ ...s, bests: s.bests.filter((b) => b.grade !== null) })).filter((s) => s.bests.length > 0);
  const empty = data.runs.length === 0 && songs.length === 0;
  if (empty) {
    return (
      <div class="pg">
        <h1 class="pg-title">Progress</h1>
        <section class="ds-card pg-empty" aria-label="No runs yet">
          <h2 class="pg-h">No runs yet</h2>
          <p class="pg-text">Play a song and your streak, stars and best scores show up here. Everything stays on this device.</p>
          <Button kind="primary" disabled={props.demoBusy} onClick={props.onPlayDemo}>{props.demoBusy ? "Loading..." : "Play the demo song"}</Button>
          {props.demoMessage && <p class="pg-text" role="alert">{props.demoMessage}</p>}
        </section>
      </div>
    );
  }
  const st = streak(data.days, today);
  const week = recentDays(data.days, today, 7);
  const recent = data.runs.slice(0, 5);
  return (
    <div class="pg">
      <h1 class="pg-title">Progress</h1>
      <div class="pg-top">
        <section class="ds-card pg-streak" aria-label="Streak">
          <div class="pg-stat"><b>{st}</b><span>{st === 1 ? "day in a row" : "days in a row"}</span></div>
          <ol class="pg-week" aria-label={`Last 7 days: ${week.filter((d) => d.played).length} played`}>
            {week.map((d) => (
              <li key={d.day} class={`${d.played ? "on" : ""}${d.day === today ? " today" : ""}`} aria-label={`${d.day}: ${d.played ? "played" : "not played"}`}>
                <span class="pg-dot" aria-hidden="true" />
                <span class="pg-wd" aria-hidden="true">{weekdayLetter(d.day)}</span>
              </li>
            ))}
          </ol>
        </section>
        <section class="ds-card pg-totals" aria-label="Totals">
          <div class="pg-stat"><b>{totalStars(data, props.songIds)}</b><span>stars</span></div>
          <div class="pg-stat"><b>{data.days.length}</b><span>{data.days.length === 1 ? "day played" : "days played"}</span></div>
        </section>
      </div>
      <div class="pg-cols">
        <section class="ds-card" aria-labelledby="pg-runs">
          <h2 id="pg-runs" class="pg-h">Last runs</h2>
          {recent.length === 0 && <p class="pg-text">No runs recorded yet.</p>}
          <ul class="pg-list">
            {recent.map((r) => (
              <li key={`${r.at}-${r.songId}`} class="pg-run">
                <span class="pg-run-main">
                  <span class="pg-name">{r.title || "Untitled song"}</span>
                  <span class="pg-sub">{runDateLabel(r.at, today)} - {DIFF_LABEL[r.difficulty]} - {Math.round(r.accuracy)}%</span>
                </span>
                <span class="pg-run-end">
                  {r.practice ? <Badge>Practice</Badge> : r.grade ? <span class="pg-grade" aria-label={`Grade ${r.grade}`}>{r.grade}</span> : null}
                  <Stars n={r.stars} />
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section class="ds-card" aria-labelledby="pg-bests">
          <h2 id="pg-bests" class="pg-h">Personal bests</h2>
          {songs.length === 0 && <p class="pg-text">Finish a normal run (no practice tools) to set a best.</p>}
          <ul class="pg-list">
            {songs.map((s) => (
              <li key={s.songId} class="pg-best">
                <a class="pg-name pg-link" href={`#/song/${encodeURIComponent(s.songId)}`}>{s.title || "Untitled song"}</a>
                {s.bests.map((b) => (
                  <span key={b.difficulty} class="pg-best-row">
                    <span class="pg-diff">{DIFF_LABEL[b.difficulty]}</span>
                    <span class="pg-score">{b.score > 0 ? b.score.toLocaleString("en-US") : "-"}</span>
                    <span class="pg-grade" aria-label={`Grade ${b.grade}`}>{b.grade}</span>
                    <Stars n={b.stars} />
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
