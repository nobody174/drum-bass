import type { Difficulty, ImportedSong } from "../chart/types";
import { grooveLengthSec, grooveProblems, gridToNotes, type GrooveGrid } from "./grid";

/** Artist shown for every groove made in the editor. */
export const EDITOR_ARTIST = "My groove";
/** The single difficulty a groove is stored under (neutral: the Songs card shows "Mine" instead of a badge). */
export const EDITOR_DIFFICULTY: Difficulty = "medium";
export const TITLE_MAX = 60;

export interface GrooveDraft {
  title: string;
  grid: GrooveGrid;
  /** The backing track, if the player added one. */
  audio?: { name: string; blob: Blob } | null;
}

/** A groove that cannot be saved; `problems` are plain sentences for the player. */
export class GrooveError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join(" "));
    this.name = "GrooveError";
  }
}

/** True for songs made in the editor (the Songs list labels them "Mine"; Play ranks them even without audio). */
export const isEditorSong = (s: { format: string }): boolean => s.format === "editor";

/**
 * Turns a draft into the same `ImportedSong` the importers produce: no audio (it plays to the click at the
 * groove's tempo), one difficulty, `format: "editor"`. Pieces are stored by id, so a kit change is handled
 * by the usual `remapToKit` at play time.
 */
export function buildEditorSong(draft: GrooveDraft): ImportedSong {
  const title = draft.title.trim().replace(/\s+/g, " ");
  const problems = grooveProblems(draft.grid);
  if (!title) problems.unshift("Give the groove a name.");
  if (title.length > TITLE_MAX) problems.unshift(`The name is too long (${TITLE_MAX} characters at most).`);
  if (problems.length) throw new GrooveError(problems);
  const g = draft.grid;
  return {
    meta: {
      title,
      artist: EDITOR_ARTIST,
      // "Chart time 0 sits this far into the audio": bar 1 of the groove lands on bar 1 of the backing track.
      delayMs: Math.round((g.track?.startSec ?? 0) * 1000),
      lengthSec: grooveLengthSec(g),
      tempoMap: [{ timeSec: 0, bpm: g.bpm }],
      startBpm: g.bpm,
      beatsPerBar: g.beatsPerBar,
    },
    format: "editor",
    notesByDifficulty: { [EDITOR_DIFFICULTY]: gridToNotes(g) },
    audio: draft.audio ? [{ name: draft.audio.name.replace(/[\\/]/g, "_").slice(-200), role: "full", blob: draft.audio.blob }] : [],
    warnings: [],
  };
}
