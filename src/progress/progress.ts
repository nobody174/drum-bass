import type { Difficulty } from "../chart/types";
import type { Grade } from "../game/judge";

/**
 * Private progress (redesign phase 9): runs, days played, best stars and grade per song and difficulty.
 * Local only, one localStorage key (storage rules: new keys use the `drumbass.` prefix). Included in backups as
 * progress.json. Best scores themselves stay where they always were (the song record), so classic keeps them.
 */
export const PROGRESS_KEY = "drumbass.progress";
export const PROGRESS_VERSION = 1;
/** Runs kept (newest first). Older runs drop off; days and bests are kept separately, so nothing else is lost. */
export const MAX_RUNS = 50;
/** Days kept (about three years of daily play). */
export const MAX_DAYS = 1100;

export interface RunRecord {
  /** ms since epoch. */
  at: number;
  songId: string;
  title: string;
  difficulty: Difficulty;
  score: number;
  /** 0..100. */
  accuracy: number;
  /** Shown only for a normal run (see resultsModel.showGrade); null otherwise. */
  grade: Grade | null;
  stars: 0 | 1 | 2 | 3;
  /** Practice aids or click-only: never a best. */
  practice: boolean;
}

export interface BestRecord {
  stars: 0 | 1 | 2 | 3;
  grade: Grade | null;
  accuracy: number;
}

export interface ProgressData {
  version: number;
  /** Newest first. */
  runs: RunRecord[];
  /** Local calendar days with at least one played run, "YYYY-MM-DD", sorted ascending, unique. */
  days: string[];
  /** Best stars, grade and accuracy of normal runs, key `${songId}|${difficulty}`. */
  best: Record<string, BestRecord>;
  /** Clean runs of lesson exercises, key `${songId}|${difficulty}`. Absent until the first one. */
  passes?: Record<string, number>;
  /** Best score of a lesson exercise (lessons have no song record to hold it), same keys. */
  scores?: Record<string, number>;
}

export const emptyProgress = (): ProgressData => ({ version: PROGRESS_VERSION, runs: [], days: [], best: {} });
export const bestKey = (songId: string, d: Difficulty): string => `${songId}|${d}`;

const pad2 = (n: number) => String(n).padStart(2, "0");
/** Local calendar day of a timestamp. */
export const dayOf = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};
/** Day string `n` days before the given one (local calendar, DST safe: noon arithmetic). */
export function dayBefore(day: string, n = 1): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return dayOf(new Date(y, m - 1, d - n, 12).getTime());
}

const GRADE_RANK: Record<Grade, number> = { S: 6, A: 5, B: 4, C: 3, D: 2, F: 1 };
const DIFFS: readonly Difficulty[] = ["easy", "medium", "hard", "expert"];
const GRADES = Object.keys(GRADE_RANK) as Grade[];

/** Better of two bests: more stars, then better grade, then higher accuracy. */
export function betterBest(a: BestRecord | undefined, b: BestRecord): BestRecord {
  if (!a) return b;
  const ga = a.grade ? GRADE_RANK[a.grade] : 0;
  const gb = b.grade ? GRADE_RANK[b.grade] : 0;
  if (b.stars !== a.stars) return b.stars > a.stars ? b : a;
  if (gb !== ga) return gb > ga ? b : a;
  return b.accuracy > a.accuracy ? b : a;
}

/** Adds one finished run. Pure. Runs without a single resolved note are not passed in (see Results). */
export function recordRun(p: ProgressData, r: RunRecord): ProgressData {
  const day = dayOf(r.at);
  const days = p.days.includes(day) ? p.days : [...p.days, day].sort().slice(-MAX_DAYS);
  const runs = [r, ...p.runs].slice(0, MAX_RUNS);
  let best = p.best;
  if (!r.practice && (r.stars > 0 || r.grade)) {
    const k = bestKey(r.songId, r.difficulty);
    const next = betterBest(best[k], { stars: r.stars, grade: r.grade, accuracy: r.accuracy });
    if (next !== best[k]) best = { ...best, [k]: next };
  }
  let passes = p.passes;
  let scores = p.scores;
  if (!r.practice && r.songId.startsWith("lesson:")) {
    const k = bestKey(r.songId, r.difficulty);
    if (r.score > (scores?.[k] ?? 0)) scores = { ...scores, [k]: r.score };
  }
  // Lessons only: a normal run with at least this accuracy counts towards "comfortable" (lessons/lessons.ts).
  if (!r.practice && r.songId.startsWith("lesson:") && r.accuracy >= 90) {
    const k = bestKey(r.songId, r.difficulty);
    passes = { ...passes, [k]: (passes?.[k] ?? 0) + 1 };
  }
  return { version: PROGRESS_VERSION, runs, days, best, ...(passes ? { passes } : {}), ...(scores ? { scores } : {}) };
}

/** Days in a row with play, ending today (or yesterday, so the streak survives until today's session). */
export function streak(days: readonly string[], today: string): number {
  const set = new Set(days);
  let d = set.has(today) ? today : dayBefore(today);
  let n = 0;
  while (set.has(d)) {
    n++;
    d = dayBefore(d);
  }
  return n;
}

/** The last `n` days ending today, oldest first, each with whether it was played. */
export function recentDays(days: readonly string[], today: string, n = 7): { day: string; played: boolean }[] {
  const set = new Set(days);
  const out: { day: string; played: boolean }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = dayBefore(today, i);
    out.push({ day: d, played: set.has(d) });
  }
  return out;
}

/** Sum of the best stars over every song and difficulty (only songs still in the library when `songIds` is given). */
export function totalStars(p: ProgressData, songIds?: ReadonlySet<string>): number {
  let n = 0;
  for (const [k, b] of Object.entries(p.best)) {
    if (songIds && !songIds.has(k.slice(0, k.lastIndexOf("|")))) continue;
    n += b.stars;
  }
  return n;
}

/** Best grade of a song over all difficulties (for the Songs list chip), or null. */
export function bestGrade(p: ProgressData, songId: string): Grade | null {
  let g: Grade | null = null;
  for (const d of DIFFS) {
    const b = p.best[bestKey(songId, d)];
    if (b?.grade && (!g || GRADE_RANK[b.grade] > GRADE_RANK[g])) g = b.grade;
  }
  return g;
}

/** Forgets the stars and grades of one song (a groove that was edited: its old bests no longer apply). Runs stay as history. */
export function dropSongBests(p: ProgressData, songId: string): ProgressData {
  const best: ProgressData["best"] = {};
  for (const [k, v] of Object.entries(p.best)) if (!k.startsWith(`${songId}|`)) best[k] = v;
  return { ...p, best };
}

/** Merges a second progress (backup "add" import): union of days, all runs by time, better best per key. */
export function mergeProgress(a: ProgressData, b: ProgressData): ProgressData {
  const days = [...new Set([...a.days, ...b.days])].sort().slice(-MAX_DAYS);
  const seen = new Set<string>();
  const runs = [...a.runs, ...b.runs]
    .sort((x, y) => y.at - x.at)
    .filter((r) => {
      const k = `${r.at}|${r.songId}|${r.difficulty}|${r.score}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAX_RUNS);
  const best: Record<string, BestRecord> = { ...a.best };
  for (const [k, v] of Object.entries(b.best)) best[k] = betterBest(best[k], v);
  // The higher count, not the sum: the same backup added twice must not count the same runs again.
  const passes: Record<string, number> = { ...a.passes };
  for (const [k, v] of Object.entries(b.passes ?? {})) passes[k] = Math.max(passes[k] ?? 0, v);
  const scores: Record<string, number> = { ...a.scores };
  for (const [k, v] of Object.entries(b.scores ?? {})) scores[k] = Math.max(scores[k] ?? 0, v);
  return { version: PROGRESS_VERSION, runs, days, best, ...(Object.keys(passes).length ? { passes } : {}), ...(Object.keys(scores).length ? { scores } : {}) };
}

/**
 * Moves runs and bests to new song ids (a restored backup's songs may get the id of an existing duplicate, or a new id
 * when theirs is taken). Ids not in the map stay. Two bests landing on the same key keep the better one.
 */
export function remapProgress(p: ProgressData, ids: ReadonlyMap<string, string>): ProgressData {
  if (ids.size === 0) return p;
  const to = (id: string) => ids.get(id) ?? id;
  const best: Record<string, BestRecord> = {};
  for (const [k, v] of Object.entries(p.best)) {
    const cut = k.lastIndexOf("|");
    const key = bestKey(to(k.slice(0, cut)), k.slice(cut + 1) as Difficulty);
    best[key] = betterBest(best[key], v);
  }
  return { ...p, runs: p.runs.map((r) => ({ ...r, songId: to(r.songId) })), best };
}

// ---- strict parsing (storage and backups are untrusted) -------------------

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.length <= max ? v : null);
const stars = (v: unknown): 0 | 1 | 2 | 3 | null => (v === 0 || v === 1 || v === 2 || v === 3 ? v : null);
const grade = (v: unknown): Grade | null | undefined => (v === null ? null : GRADES.includes(v as Grade) ? (v as Grade) : undefined);
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** A real calendar date in "YYYY-MM-DD" form (rejects 2026-13-45 and 2026-02-30). */
const isDay = (d: string): boolean => {
  const m = DAY_RE.exec(d);
  if (!m) return false;
  const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(y, mo - 1, da, 12);
  return t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === da;
};
const FORBIDDEN = new Set(["__proto__", "constructor", "prototype"]);

/** Rebuilds progress from unknown JSON, keeping only well-formed entries. Never throws. */
export function parseProgress(raw: unknown): ProgressData {
  const out = emptyProgress();
  if (!isObj(raw)) return out;
  if (Array.isArray(raw.runs)) {
    // Bounded work on hostile input; the newest MAX_RUNS of the valid runs are kept.
    for (const r of raw.runs.slice(0, MAX_RUNS * 20)) {
      if (!isObj(r)) continue;
      const at = num(r.at, 0, 1e14);
      const songId = str(r.songId, 200);
      const title = str(r.title, 300);
      const difficulty = DIFFS.includes(r.difficulty as Difficulty) ? (r.difficulty as Difficulty) : null;
      const score = num(r.score, 0, 1e12);
      const accuracy = num(r.accuracy, 0, 100);
      const g = grade(r.grade);
      const s = stars(r.stars);
      if (at === null || !songId || title === null || !difficulty || score === null || accuracy === null || g === undefined || s === null || typeof r.practice !== "boolean") continue;
      out.runs.push({ at, songId, title, difficulty, score, accuracy, grade: g, stars: s, practice: r.practice });
    }
    out.runs.sort((x, y) => y.at - x.at);
    out.runs.length = Math.min(out.runs.length, MAX_RUNS);
  }
  if (Array.isArray(raw.days)) out.days = [...new Set(raw.days.filter((d): d is string => typeof d === "string" && isDay(d)))].sort().slice(-MAX_DAYS);
  if (isObj(raw.best)) {
    for (const [k, v] of Object.entries(raw.best).slice(0, 20000)) {
      if (FORBIDDEN.has(k) || k.length > 220 || !k.includes("|") || !isObj(v)) continue;
      const s = stars(v.stars);
      const g = grade(v.grade);
      const a = num(v.accuracy, 0, 100);
      if (s === null || g === undefined || a === null) continue;
      out.best[k] = { stars: s, grade: g, accuracy: a };
    }
  }
  for (const field of ["passes", "scores"] as const) {
    const src = raw[field];
    if (!isObj(src)) continue;
    for (const [k, v] of Object.entries(src).slice(0, 2000)) {
      const n = num(v, 1, field === "passes" ? 1e6 : 1e12);
      if (FORBIDDEN.has(k) || k.length > 220 || !k.includes("|") || n === null) continue;
      (out[field] ??= {})[k] = Math.floor(n);
    }
  }
  return out;
}

export function loadProgress(): ProgressData {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? parseProgress(JSON.parse(raw)) : emptyProgress();
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(p: ProgressData): boolean {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

export function clearProgress(): void {
  try {
    localStorage.removeItem(PROGRESS_KEY);
  } catch {
    /* storage unavailable */
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Today", "Yesterday", or a short date ("Dec 8"; with the year when it is not this year). */
export function runDateLabel(atMs: number, today: string): string {
  const day = dayOf(atMs);
  if (day === today) return "Today";
  if (day === dayBefore(today)) return "Yesterday";
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return `${MONTHS[m - 1]} ${d}${String(y) === today.slice(0, 4) ? "" : ` ${y}`}`;
}

/** One letter per weekday for the streak row ("M" .. "S"). */
export function weekdayLetter(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return "SMTWTFS"[new Date(y, m - 1, d, 12).getDay()]!;
}

export interface SongBestRow {
  songId: string;
  title: string;
  bests: { difficulty: Difficulty; score: number; grade: Grade | null; stars: 0 | 1 | 2 | 3 }[];
}

/** Personal bests per song and difficulty: score from the song record, stars and grade from progress. */
export function bestRows(
  songs: readonly { id: string; title: string; bestByDifficulty?: Partial<Record<Difficulty, number>> }[],
  p: ProgressData,
): SongBestRow[] {
  const rows: SongBestRow[] = [];
  for (const s of songs) {
    const bests: SongBestRow["bests"] = [];
    for (const d of DIFFS) {
      const score = s.bestByDifficulty?.[d] ?? 0;
      const b = p.best[bestKey(s.id, d)];
      if (score > 0 || b) bests.push({ difficulty: d, score, grade: b?.grade ?? null, stars: b?.stars ?? 0 });
    }
    if (bests.length) rows.push({ songId: s.id, title: s.title, bests });
  }
  return rows.sort((a, b) => a.title.localeCompare(b.title));
}
