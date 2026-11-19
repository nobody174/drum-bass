import type { TempoPoint } from "../chart/tempo";

export interface LoopRange {
  startSec: number;
  endSec: number;
}

/** Orders a/b, clamps to [0, duration], rejects loops shorter than minLenSec (returns null). */
export function normalizeLoop(a: number, b: number, duration: number, minLenSec = 1): LoopRange | null {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !(duration > 0)) return null;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const startSec = Math.min(duration, Math.max(0, lo));
  const endSec = Math.min(duration, Math.max(0, hi));
  if (endSec - startSec < minLenSec - 1e-9) return null;
  return { startSec, endSec };
}

/** Beat times (chart s) inside [fromSec, toSec], following the tempo map (one quarter note per beat). */
export function beatTimes(points: readonly TempoPoint[], fromSec: number, toSec: number): number[] {
  const pts = points.length ? points : [{ timeSec: 0, bpm: 120 }];
  const out: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    if (!(p.bpm > 0)) continue;
    const segEnd = i + 1 < pts.length ? pts[i + 1]!.timeSec : Infinity;
    const beat = 60 / p.bpm;
    const origin = p.timeSec;
    let k = Math.ceil((Math.max(fromSec, origin) - origin) / beat - 1e-9);
    for (let t = origin + k * beat; t <= toSec + 1e-9 && t < segEnd - 1e-9; t = origin + ++k * beat) {
      out.push(t);
    }
  }
  return out;
}

/**
 * Snaps both loop ends to the nearest beat (or bar when unit is "bar"; bars counted from the first tempo
 * point). Without a tempo map it is a plain minimum-length check. Result is re-validated, so a snapped loop
 * that ends up too short returns null.
 */
export function snapLoopToBeats(
  a: number,
  b: number,
  duration: number,
  tempoMap: readonly TempoPoint[] | undefined,
  opts: { minLenSec?: number; unit?: "beat" | "bar"; beatsPerBar?: number } = {},
): LoopRange | null {
  const minLen = opts.minLenSec ?? 1;
  const raw = normalizeLoop(a, b, duration, 0);
  if (!raw) return null;
  if (!tempoMap || tempoMap.length === 0) return raw.endSec - raw.startSec >= minLen ? raw : null;
  const step = opts.unit === "bar" ? Math.max(1, Math.round(opts.beatsPerBar ?? 4)) : 1;
  const grid = beatTimes(tempoMap, 0, duration + 5).filter((_, i) => i % step === 0);
  if (grid.length === 0) return raw.endSec - raw.startSec >= minLen ? raw : null;
  const nearest = (t: number): number => {
    let best = grid[0]!;
    for (const g of grid) {
      if (Math.abs(g - t) < Math.abs(best - t)) best = g;
      else if (g > t) break;
    }
    return best;
  };
  return normalizeLoop(nearest(raw.startSec), nearest(raw.endSec), duration, minLen);
}
