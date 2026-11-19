import type { NoteEvent } from "../chart/types";
import type { PieceId } from "../kit/types";

export interface WaitOptions {
  /** Notes within this many ms of the head note form one chord that must be played together. Default 60. */
  chordWindowMs?: number;
  /** Hits up to this many ms before a note already count for it (early hits, before the hold). Default 120. */
  graceMs?: number;
  /** The transport is held once songTime >= note time - leadMs, so the pause lands at the note. Default 25. */
  leadMs?: number;
}

export interface WaitHit {
  piece: PieceId;
  songTime: number;
}

export interface WaitResult {
  action: "run" | "hold";
  /** Pieces still to be hit for the current group (hold), or empty (run). */
  requiredPieces: PieceId[];
  /** Song time at which the UI should park the transport while holding; null when running. */
  holdAtSec: number | null;
  /**
   * Notes completed by THIS call (additive to the contract). The UI must call judge.resolveWaited(piece, timeSec)
   * for each; they will not be reported again, and the next pendingNotes() will no longer contain them.
   */
  completed: NoteEvent[];
}

export interface WaitMode {
  update(songTime: number, pendingNotes: readonly NoteEvent[], hitsSince: readonly WaitHit[]): WaitResult;
  /** Forget partial progress (call on loop wrap, seek, restart). */
  reset(): void;
}

const key = (n: NoteEvent): string => `${n.piece}@${n.timeSec}`;

/**
 * Wait mode state machine. Pure: songTime and hits come from the caller, nothing is scheduled here.
 *
 * - Head = first pending note not yet completed. Group = head plus every pending note within chordWindowMs of it.
 * - A hit counts toward the group if its piece is in the group and either it came at/after head - graceMs,
 *   or the machine is currently holding. Hits of any other piece, or stale hits, are ignored (no penalty).
 * - When every piece of the group has been hit (any order, over any number of calls) the group completes;
 *   remaining hits in the same call carry on against the next group, so fast playing is not lost.
 * - action is "hold" while the group is incomplete and songTime >= head - leadMs, else "run".
 */
export function createWaitMode(opts: WaitOptions = {}): WaitMode {
  const chordSec = (opts.chordWindowMs ?? 60) / 1000;
  const graceSec = (opts.graceMs ?? 120) / 1000;
  const leadSec = (opts.leadMs ?? 25) / 1000;
  let got = new Set<PieceId>();
  let gotFor = "";
  let holding = false;
  const done = new Set<string>();

  const nextStart = (list: readonly NoteEvent[]): number => {
    let i = 0;
    while (i < list.length && done.has(key(list[i]!))) i++;
    return i;
  };

  const groupOf = (list: readonly NoteEvent[], from: number): NoteEvent[] => {
    const head = list[from]!;
    const g: NoteEvent[] = [];
    for (let i = from; i < list.length && list[i]!.timeSec <= head.timeSec + chordSec + 1e-9; i++) {
      if (!done.has(key(list[i]!))) g.push(list[i]!);
    }
    return g;
  };

  return {
    reset() {
      got = new Set();
      gotFor = "";
      holding = false;
      done.clear();
    },
    update(songTime, pendingNotes, hitsSince) {
      const completed: NoteEvent[] = [];
      let hi = 0;
      for (;;) {
        const start = nextStart(pendingNotes);
        if (start >= pendingNotes.length) {
          holding = false;
          return { action: "run", requiredPieces: [], holdAtSec: null, completed };
        }
        const group = groupOf(pendingNotes, start);
        const head = group[0]!;
        const k = key(head);
        if (k !== gotFor) {
          gotFor = k;
          got = new Set();
        }
        const need = new Set(group.map((n) => n.piece));
        let finished = false;
        while (hi < hitsSince.length) {
          const h = hitsSince[hi++]!;
          if (!need.has(h.piece)) continue;
          if (!holding && h.songTime < head.timeSec - graceSec) continue;
          got.add(h.piece);
          if ([...need].every((p) => got.has(p))) {
            finished = true;
            break;
          }
        }
        if (finished) {
          for (const n of group) {
            done.add(key(n));
            completed.push(n);
          }
          got = new Set();
          gotFor = "";
          holding = false;
          continue;
        }
        if (songTime >= head.timeSec - leadSec) {
          holding = true;
          const required = [...need].filter((p) => !got.has(p));
          return { action: "hold", requiredPieces: required, holdAtSec: head.timeSec, completed };
        }
        holding = false;
        return { action: "run", requiredPieces: [], holdAtSec: null, completed };
      }
    },
  };
}
