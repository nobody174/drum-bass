import { useState } from "preact/hooks";
import { Badge, LinkButton } from "../components";
import { LESSONS, PASS_ACCURACY, PASS_RUNS, lessonSongId, lessonState, passesOf, type LessonState } from "../lessons/lessons";
import { loadProgress } from "../progress/progress";
import "../styles/lessons.css";

const STATE_LABEL: Record<LessonState, string> = { new: "New", practicing: "Practicing", comfortable: "Comfortable" };

/** The lesson ladder. Nothing is locked: "Next" only points at the first lesson that is not comfortable yet. */
export default function Lessons() {
  const [progress] = useState(loadProgress);
  const states = LESSONS.map((l) => lessonState(l, progress));
  const next = states.findIndex((s) => s !== "comfortable");

  return (
    <div class="ls">
      <div class="ls-head">
        <h1 class="ls-h1">Lessons</h1>
        <LinkButton href="#/library" kind="ghost">Songs</LinkButton>
      </div>
      <p class="ls-text">A lesson is comfortable when each exercise has {PASS_RUNS} runs with {PASS_ACCURACY}% or more at full speed.</p>
      <ol class="ls-list">
        {LESSONS.map((lesson, i) => (
          <li key={lesson.id} class={`ds-card ls-card${i === next ? " next" : ""}`}>
            <div class="ls-title">
              <h2>{i + 1}. {lesson.name}</h2>
              {i === next && <Badge tone="info">Next</Badge>}
              {states[i] !== "new" && <Badge tone={states[i] === "comfortable" ? "good" : "neutral"}>{STATE_LABEL[states[i]!]}</Badge>}
            </div>
            <p class="ls-goal">{lesson.goal}</p>
            {lesson.exercises.map((ex) => {
              const id = lessonSongId(lesson, ex);
              const passes = Math.min(PASS_RUNS, passesOf(progress, id));
              return (
                <a key={ex.id} class="ls-ex" href={`#/song/${encodeURIComponent(id)}`}>
                  <span>{ex.name}</span>
                  <span class="ls-meta">{ex.bpm} BPM, {passes}/{PASS_RUNS} clean</span>
                </a>
              );
            })}
          </li>
        ))}
      </ol>
    </div>
  );
}
