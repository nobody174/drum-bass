import { buildEditorSong } from "../groove/buildSong";
import type { ProgressData } from "../progress/progress";
import { bestKey } from "../progress/progress";
import type { StoredSong } from "../storage/songs";
import { backingWav } from "./backing";
import { patternGrid, type Pattern } from "./pattern";

/**
 * The beginner ladder (master plan 6): one new idea per lesson, original patterns, no audio files. Each exercise is
 * built into a song on demand, with its bass and click synthesized then too; nothing is stored except progress.
 */

export interface Exercise extends Pattern {
  /** Short, unique within the lesson. */
  id: string;
  name: string;
}

export interface Lesson {
  /** Stable: progress is stored under it. */
  id: string;
  name: string;
  goal: string;
  exercises: Exercise[];
}

export const LESSON_PREFIX = "lesson:";
export const LESSON_ARTIST = "Lesson";
/** A clean run: a normal run (no practice aids) with at least this accuracy. */
export const PASS_ACCURACY = 90;
/** Clean runs of an exercise needed to call it comfortable. */
export const PASS_RUNS = 2;

// Bar rows, 16ths: |1 e & a|2 e & a|3 e & a|4 e & a|
const QUARTERS = "x... x... x... x...";
const EIGHTHS = "x.x. x.x. x.x. x.x.";
const SIXTEENTHS = "xxxx xxxx xxxx xxxx";
const ONE_THREE = "x... .... x... ....";
const BACKBEAT = ".... x... .... x...";
const ROCK = { hihat: EIGHTHS, kick: ONE_THREE, snare: BACKBEAT };
const eight = "AAAA AAAA";
/** The closing bar after a fill: one hit on the 1. */
const LANDING = { kick: "x... .... .... ....", crash1: "x... .... .... ...." };

export const LESSONS: readonly Lesson[] = [
  {
    id: "01", name: "Steady pulse", goal: "Play one note on every click and keep it even.",
    exercises: [
      { id: "a", name: "Hi-hat on the beat", bpm: 70, form: eight, bars: { A: { hihat: QUARTERS } } },
      { id: "b", name: "Snare on the beat", bpm: 80, form: eight, bars: { A: { snare: QUARTERS } } },
    ],
  },
  {
    id: "02", name: "Hi-hat eighths", goal: "Two even hi-hat notes for every click: 1 and 2 and 3 and 4 and.",
    exercises: [
      { id: "a", name: "Slow eighths", bpm: 65, form: eight, bars: { A: { hihat: EIGHTHS } } },
      { id: "b", name: "Faster eighths", bpm: 85, form: eight, bars: { A: { hihat: EIGHTHS } } },
    ],
  },
  {
    id: "03", name: "Kick on 1 and 3", goal: "Add your right foot on beats 1 and 3.",
    exercises: [
      { id: "a", name: "Kick alone", bpm: 75, form: eight, bars: { A: { kick: ONE_THREE } } },
      { id: "b", name: "Kick with hi-hat", bpm: 70, form: eight, bars: { A: { hihat: EIGHTHS, kick: ONE_THREE } } },
    ],
  },
  {
    id: "04", name: "Backbeat", goal: "Snare on beats 2 and 4: the heart of rock.",
    exercises: [
      { id: "a", name: "Snare alone", bpm: 75, form: eight, bars: { A: { snare: BACKBEAT } } },
      { id: "b", name: "Snare with hi-hat", bpm: 70, form: eight, bars: { A: { hihat: EIGHTHS, snare: BACKBEAT } } },
    ],
  },
  {
    id: "05", name: "First groove", goal: "Kick, snare and hi-hat together. This is a real rock beat.",
    exercises: [
      { id: "a", name: "Groove with quarter hi-hat", bpm: 70, form: eight, bars: { A: { hihat: QUARTERS, kick: ONE_THREE, snare: BACKBEAT } } },
      { id: "b", name: "The rock beat", bpm: 75, form: eight, bars: { A: ROCK } },
    ],
  },
  {
    id: "06", name: "Rests and counting", goal: "Keep counting through the gap and come back in on time.",
    exercises: [
      { id: "a", name: "Gap on beat 4", bpm: 75, form: "ABAB ABAB", bars: { A: ROCK, B: { hihat: "x.x. x.x. x.x. ....", kick: ONE_THREE, snare: ".... x... .... ...." } } },
      { id: "b", name: "Every fourth bar stops", bpm: 75, form: "AAAB AAAB", bars: { A: ROCK, B: { kick: "x... .... .... ....", crash1: "x... .... .... ...." } } },
    ],
  },
  {
    id: "07", name: "Kick variations", goal: "Keep the hands the same while the kick changes.",
    exercises: [
      { id: "a", name: "Kick on the and of 3", bpm: 75, form: eight, bars: { A: { hihat: EIGHTHS, snare: BACKBEAT, kick: "x... .... x.x. ...." } } },
      { id: "b", name: "Driving kick", bpm: 75, form: eight, bars: { A: { hihat: EIGHTHS, snare: BACKBEAT, kick: "x... ..x. x.x. ...." } } },
    ],
  },
  {
    id: "08", name: "Two-bar pattern", goal: "Remember two different bars and switch between them.",
    exercises: [
      { id: "a", name: "Question and answer", bpm: 75, form: "ABAB ABAB", bars: { A: ROCK, B: { hihat: EIGHTHS, snare: BACKBEAT, kick: "x... ..x. ..x. ...." } } },
      { id: "b", name: "Push into the next bar", bpm: 80, form: "ABAB ABAB", bars: { A: { hihat: EIGHTHS, snare: BACKBEAT, kick: "x... .... x... ..x." }, B: { hihat: EIGHTHS, snare: BACKBEAT, kick: "..x. .... x.x. ...." } } },
    ],
  },
  {
    id: "09", name: "First fill", goal: "Three bars of groove, one bar of fill, then land on the 1 with a crash.",
    exercises: [
      { id: "a", name: "Snare fill", bpm: 70, form: "AAAF AAAF E", bars: { E: LANDING, A: ROCK, F: { kick: ONE_THREE, snare: "x.x. x.x. x.x. x.x." } } },
      { id: "b", name: "Down the toms", bpm: 70, form: "AAAF AAAF E", bars: { E: LANDING, A: ROCK, F: { kick: ONE_THREE, snare: "x.x. .... .... ....", tom1: ".... x.x. .... ....", tom2: ".... .... x.x. ....", tom3: ".... .... .... x.x." } } },
    ],
  },
  {
    id: "10", name: "Sixteenths", goal: "Four even hi-hat notes for every click, with both hands.",
    exercises: [
      { id: "a", name: "Hi-hat only", bpm: 60, form: eight, bars: { A: { hihat: SIXTEENTHS } } },
      { id: "b", name: "Sixteenth groove", bpm: 65, form: eight, bars: { A: { hihat: "xxxx .xxx xxxx .xxx", kick: ONE_THREE, snare: BACKBEAT } } },
    ],
  },
  {
    id: "11", name: "Around the toms", goal: "Move your hands across the kit without losing the pulse.",
    exercises: [
      { id: "a", name: "One drum per beat", bpm: 75, form: eight, bars: { A: { kick: ONE_THREE, snare: "x... .... .... ....", tom1: ".... x... .... ....", tom2: ".... .... x... ....", tom3: ".... .... .... x..." } } },
      { id: "b", name: "Tom groove", bpm: 75, form: eight, bars: { A: { tom3: EIGHTHS, kick: ONE_THREE, snare: BACKBEAT } } },
    ],
  },
  {
    id: "12", name: "Crash and ride", goal: "Crash on the 1 of a new part, then keep time on the ride.",
    exercises: [
      { id: "a", name: "Ride beat", bpm: 75, form: eight, bars: { A: { ride: EIGHTHS, kick: ONE_THREE, snare: BACKBEAT } } },
      { id: "b", name: "Crash into the chorus", bpm: 80, form: "CAAA CAAA", bars: { A: { ride: EIGHTHS, kick: ONE_THREE, snare: BACKBEAT }, C: { crash1: "x... .... .... ....", ride: "..x. x.x. x.x. x.x.", kick: ONE_THREE, snare: BACKBEAT } } },
    ],
  },
];

export const lessonSongId = (lesson: Lesson, ex: Exercise): string => `${LESSON_PREFIX}${lesson.id}${ex.id}`;
export const isLessonId = (songId: string): boolean => songId.startsWith(LESSON_PREFIX);

export function findExercise(songId: string): { lesson: Lesson; exercise: Exercise; number: number } | null {
  for (const [i, lesson] of LESSONS.entries()) {
    for (const exercise of lesson.exercises) if (lessonSongId(lesson, exercise) === songId) return { lesson, exercise, number: i + 1 };
  }
  return null;
}

/** Every exercise as a row for the Progress screen, with its best score (lessons are not in the song library). */
export const lessonRows = (p: ProgressData): { id: string; title: string; bestByDifficulty?: { medium: number } }[] =>
  LESSONS.flatMap((lesson, i) => lesson.exercises.map((ex) => {
    const id = lessonSongId(lesson, ex);
    const score = p.scores?.[bestKey(id, "medium")];
    return { id, title: `${i + 1}. ${lesson.name}: ${ex.name}`, ...(score ? { bestByDifficulty: { medium: score } } : {}) };
  }));

/** Built once per exercise: it takes a moment on a phone, and Play asks again on every retry. */
const backings = new Map<string, Blob>();

/** The exercise as a song Play understands. */
export function lessonSong(songId: string, progress: ProgressData): StoredSong | null {
  const found = findExercise(songId);
  if (!found) return null;
  const { lesson, exercise, number } = found;
  const grid = patternGrid(exercise);
  const song = buildEditorSong({
    title: `${number}. ${lesson.name}: ${exercise.name}`.slice(0, 60),
    grid,
    audio: { name: "backing.wav", blob: backings.get(songId) ?? backings.set(songId, backingWav(grid)).get(songId)! },
  });
  const best = progress.scores?.[bestKey(songId, "medium")] ?? 0;
  return {
    ...song,
    meta: { ...song.meta, artist: LESSON_ARTIST },
    id: songId,
    title: song.meta.title,
    artist: LESSON_ARTIST,
    offsetMs: 0,
    addedAt: 0,
    ...(best > 0 ? { bestByDifficulty: { medium: best } } : {}),
  };
}

export type LessonState = "new" | "practicing" | "comfortable";

/** Clean runs of one exercise (counted by `recordRun`). */
export const passesOf = (p: ProgressData, songId: string): number => p.passes?.[bestKey(songId, "medium")] ?? 0;

/** Comfortable: every exercise has its clean runs. Practicing: any exercise has been played. */
export function lessonState(lesson: Lesson, p: ProgressData): LessonState {
  const ids = lesson.exercises.map((e) => lessonSongId(lesson, e));
  if (ids.every((id) => passesOf(p, id) >= PASS_RUNS)) return "comfortable";
  return ids.some((id) => passesOf(p, id) > 0 || p.best[bestKey(id, "medium")] || p.runs.some((r) => r.songId === id)) ? "practicing" : "new";
}
