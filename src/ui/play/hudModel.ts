/** Notes that must be resolved (hit or missed) before the HUD shows a grade so far. One early miss is not an "F". */
export const GRADE_MIN_NOTES = 8;

export interface GradeInput {
  perfect: number;
  good: number;
  ok: number;
  miss: number;
  grade: string;
}

/** Grade so far for the HUD, or null while fewer than GRADE_MIN_NOTES notes are resolved. */
export function gradeSoFar(s: GradeInput): string | null {
  return s.perfect + s.good + s.ok + s.miss >= GRADE_MIN_NOTES ? s.grade : null;
}
