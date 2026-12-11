import type { KitPiece } from "../kit/types";
import { lowerBound } from "../game/timeline";

/**
 * Pure geometry for the kit view (SPEC 6.2). No canvas, no game logic: everything here is a
 * function of song time, note times and the saved kit preset, so it can be unit tested.
 */

export const DEFAULT_APPROACH_SEC = 2.2;
export const MIN_APPROACH_SEC = 0.8;
export const MAX_APPROACH_SEC = 3.0;
/** Rings kept per piece in dense passages. */
export const DEFAULT_RINGS_PER_PIECE = 3;
/** Seconds after the note time during which a ring stays on screen (missed ones fade grey). */
export const RING_GRACE_SEC = 0.3;
/** Same stage proportions as the kit editor (src/kit/model.ts STAGE_ASPECT). */
export const KIT_STAGE_ASPECT = 16 / 9;

export function clampApproach(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_APPROACH_SEC;
  return Math.min(MAX_APPROACH_SEC, Math.max(MIN_APPROACH_SEC, v));
}

/** Extra pixels a ring starts outside the piece edge (at the start of the approach window). */
export function ringTravel(edgePx: number): number {
  return Math.max(edgePx * 1.1, 26);
}

/** 1 when the note enters the approach window, 0 at note time and afterwards (clamped). */
export function ringFraction(songTime: number, noteTime: number, approach: number): number {
  const f = (noteTime - songTime) / approach;
  return f <= 0 ? 0 : f >= 1 ? 1 : f;
}

/**
 * Ring radius: linear shrink from `edge + travel` to exactly `edge` at note time; it stays at
 * `edge` afterwards. Computed from the song time only (no timers, no accumulated state).
 */
export function ringRadius(songTime: number, noteTime: number, approach: number, edge: number, travel: number): number {
  return edge + travel * ringFraction(songTime, noteTime, approach);
}

/** Ring stroke alpha: faint at the start of the window, strong near the piece. */
export function ringAlpha(fraction: number): number {
  return 0.22 + 0.78 * (1 - fraction);
}

/** Nearest ring is full strength; each further ring on the same piece fades out. */
export function rankAlpha(rank: number): number {
  return rank <= 0 ? 1 : 0.38 * Math.pow(0.6, rank - 1);
}

/** Stroke width (px): the next ring per piece is clearly thicker than the later, fainter ones. */
export function ringStroke(fraction: number, rank: number): number {
  return rank <= 0 ? 4 + 4 * (1 - fraction) : 1.6 + 1.2 * (1 - fraction);
}

/** Glow blur (px) of the next ring only; later rings have none. */
export function ringGlow(fraction: number, rank: number): number {
  return rank <= 0 ? 6 + 8 * (1 - fraction) : 0;
}

/** Seconds before a note during which the piece rim pulses ("get ready"). */
export const READY_SEC = 0.4;

/** Soft rim pulse 0..1: two gentle beats in the last READY_SEC before the note, fading in; 0 outside. */
export function readyPulse(songTime: number, noteTime: number): number {
  const dt = noteTime - songTime;
  if (dt > READY_SEC || dt < -0.05) return 0;
  const u = 1 - Math.max(0, dt) / READY_SEC; // 0 -> 1 towards the note
  return (0.5 - 0.5 * Math.cos(u * Math.PI * 4)) * (0.35 + 0.65 * u);
}

/** Approach control step: +/- 0.2 s, rounded to 0.1 s, clamped to 0.8..3.0. */
export function stepApproach(current: number, dir: 1 | -1): number {
  return clampApproach(Math.round((clampApproach(current) + dir * 0.2) * 10) / 10);
}

/** First index with times[i] > t. */
export function upperBound(times: Float64Array, t: number): number {
  let lo = 0;
  let hi = times.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (times[mid]! <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Index range [from, to) of notes whose ring is (or just was) on screen. */
export function windowStart(times: Float64Array, songTime: number, grace = RING_GRACE_SEC): number {
  return lowerBound(times, songTime - grace);
}
export function windowEnd(times: Float64Array, songTime: number, approach: number): number {
  return upperBound(times, songTime + approach);
}

/** Preallocated output of {@link selectRings}. */
export interface RingSelection {
  count: number;
  /** Note index per selected ring. */
  idx: Int32Array;
  /** 0 = nearest pending ring of its piece. Missed notes get rank 0 and are flagged by their state. */
  rank: Uint8Array;
  /** Scratch: pending rings seen per lane. */
  perLane: Uint8Array;
}

export function createRingSelection(nLanes: number, maxPerLane: number): RingSelection {
  const cap = nLanes * (maxPerLane + 4) + 16;
  return { count: 0, idx: new Int32Array(cap), rank: new Uint8Array(cap), perLane: new Uint8Array(nLanes) };
}

/**
 * Walks notes [from, to) in time order and keeps the nearest `maxPerLane` pending notes per lane
 * (hit notes are gone, missed notes are kept without using up the quota so they can fade out).
 * state: 0 pending, 1 hit, 2 missed, 3 hidden, 4 skipped. Allocation free.
 */
export function selectRings(
  laneOf: Uint8Array,
  state: Uint8Array,
  from: number,
  to: number,
  maxPerLane: number,
  out: RingSelection,
): number {
  out.perLane.fill(0);
  let n = 0;
  const cap = out.idx.length;
  for (let i = from; i < to && n < cap; i++) {
    const st = state[i]!;
    if (st === 1 || st >= 3) continue; // hit, hidden (3) or skipped by a loop reset (4): not drawn
    if (st === 2) {
      out.idx[n] = i;
      out.rank[n++] = 0;
      continue;
    }
    const lane = laneOf[i]!;
    const r = out.perLane[lane]!;
    if (r >= maxPerLane) continue;
    out.perLane[lane] = r + 1;
    out.idx[n] = i;
    out.rank[n++] = r;
  }
  out.count = n;
  return n;
}

/** Largest rectangle with the stage aspect that fits in w x h, centred (below a top inset for the progress bar). */
export function fitStage(w: number, h: number, topInset = 6, aspect = KIT_STAGE_ASPECT): { x: number; y: number; w: number; h: number } {
  const availH = Math.max(1, h - topInset);
  let sw = w;
  let sh = w / aspect;
  if (sh > availH) {
    sh = availH;
    sw = sh * aspect;
  }
  return { x: (w - sw) / 2, y: topInset + (availH - sh) / 2, w: sw, h: sh };
}

export interface PieceGeo {
  cx: number;
  cy: number;
  /** Half extents (px) of the edge ring that rings shrink onto. */
  rx: number;
  ry: number;
}

const CYMBAL_FLAT = 0.55;

/**
 * Pixel geometry of a piece on the stage rect. Positions are used exactly as stored: the preset's
 * `mirrored` flag is already baked into `piece.x` by the model (setMirrored), same as the editor.
 */
export function pieceGeo(p: KitPiece, stage: { x: number; y: number; w: number; h: number; k?: number }): PieceGeo {
  const r = (p.size * stage.h * (stage.k ?? 1)) / 2;
  if (p.kind === "pedal") return { cx: stage.x + p.x * stage.w, cy: stage.y + p.y * stage.h, rx: r * 0.7, ry: r * 0.9 };
  return {
    cx: stage.x + p.x * stage.w,
    cy: stage.y + p.y * stage.h,
    rx: r,
    ry: p.kind === "cymbal" ? r * CYMBAL_FLAT : r,
  };
}

/** Piece glow 0..1 as the nearest pending note approaches (ramps up over 0.2 s, holds until 0.1 s after). */
export function litAmount(songTime: number, noteTime: number): number {
  const dt = noteTime - songTime;
  if (dt > 0.2 || dt < -0.1) return 0;
  return dt >= 0 ? 1 - dt / 0.2 : 1;
}

/**
 * Room for each piece's judgement word so that no two words can overlap: start from the piece size, then for every
 * other piece shrink along the axis that separates the two centres most (each word may take at most half the gap
 * minus `pad` on that side). Words are drawn centred on `cx, cy`. Computed once per layout.
 */
export function wordRooms(
  centres: readonly { cx: number; cy: number; w: number; h: number }[],
  pad = 2,
): { w: number; h: number }[] {
  return centres.map((a, i) => {
    let w = a.w;
    let h = a.h;
    centres.forEach((b, j) => {
      if (i === j) return;
      const dx = Math.abs(a.cx - b.cx);
      const dy = Math.abs(a.cy - b.cy);
      if (dx >= dy) w = Math.min(w, Math.max(0, dx - 2 * pad));
      else h = Math.min(h, Math.max(0, dy - 2 * pad));
    });
    return { w, h };
  });
}

/** Half extents of a piece in units of the stage height (same shape factors as {@link pieceGeo}), sizes times k. */
function extents(p: KitPiece, k = 1): { ex: number; ey: number } {
  const r = (p.size * k) / 2;
  if (p.kind === "pedal") return { ex: r * 0.7, ey: r * 0.9 };
  return { ex: r, ey: p.kind === "cymbal" ? r * CYMBAL_FLAT : r };
}

export interface KitFitOptions {
  /** Px kept free on each side for the HUD gutters. */
  gutter: number;
  /** Px kept free at the top (progress bar). */
  top: number;
  /** Px kept around the kit's outer edges (ring stroke and halo). */
  margin: number;
  /** Px kept free on the left instead of `gutter` (0 beside the Practice drawer, which hides the left HUD). */
  gutterLeft?: number;
  /** Px kept under the lowest piece (its halo and hit flash; the pad row sits right below). Defaults to margin. */
  bottom?: number;
  /** Most the piece positions may be spread sideways beyond the 16:9 stage (1 = never). */
  maxStretch: number;
  /** Least px between two piece outlines (room for the lit rim and the flash). Pieces shrink a little if needed. */
  minGap?: number;
}

/** Smallest piece size factor fitKit ever uses (pieces never shrink below 70% of their saved size). */
export const KIT_MIN_SIZE_FACTOR = 0.7;

/** Distance from a piece centre to its outline in direction (ux, uy) (unit vector). */
function reach(g: PieceGeo, pedal: boolean, ux: number, uy: number): number {
  if (pedal) return Math.min(g.rx / Math.max(1e-9, Math.abs(ux)), g.ry / Math.max(1e-9, Math.abs(uy)));
  return 1 / Math.sqrt((ux / g.rx) ** 2 + (uy / g.ry) ** 2);
}

/** Largest factor (<= 1) by which the piece sizes may stay so every pair keeps `gap` px; 1 when they already do. */
function gapFactor(pieces: readonly KitPiece[], stage: { x: number; y: number; w: number; h: number; k: number }, gap: number): number {
  const geo = pieces.map((p) => pieceGeo(p, stage));
  let f = 1;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = geo[i]!;
      const b = geo[j]!;
      const dx = b.cx - a.cx;
      const dy = b.cy - a.cy;
      const d = Math.hypot(dx, dy);
      if (d < 1e-6) continue; // same spot: nothing a size factor can fix
      const ra = reach(a, pieces[i]!.kind === "pedal", dx / d, dy / d);
      const rb = reach(b, pieces[j]!.kind === "pedal", dx / d, dy / d);
      f = Math.min(f, (d - gap) / (ra + rb));
    }
  }
  return f;
}

/**
 * Frame for the kit view: a "stage" rect for {@link pieceGeo} (x + p.x * w, y + p.y * h, sizes from h) chosen so the
 * kit's outer edges (not the 16:9 stage box) fill the free area between the gutters. The kit is first sized to fill
 * the height; positions may then spread sideways up to `maxStretch` times the 16:9 width to use the free width (piece
 * sizes stay the same, so pieces only move apart). If the kit is too wide at 16:9, everything shrinks to fit.
 * The result may extend past the canvas: it is a coordinate frame, the pieces themselves stay inside.
 */
export function fitKit(
  pieces: readonly KitPiece[],
  w: number,
  h: number,
  o: KitFitOptions,
): { x: number; y: number; w: number; h: number; k: number } {
  // Smaller pieces leave room to spread further, so shrink and refit until every gap holds (a few rounds at most).
  let k = 1;
  let frame = fitKitAt(pieces, w, h, o, k);
  const gap = o.minGap ?? 0;
  for (let round = 0; round < 6 && gap > 0; round++) {
    const f = gapFactor(pieces, frame, gap);
    if (f >= 0.999) break;
    const next = Math.max(KIT_MIN_SIZE_FACTOR, k * f * 0.995);
    if (next >= k) break;
    k = next;
    frame = fitKitAt(pieces, w, h, o, k);
  }
  return frame;
}

function fitKitAt(
  pieces: readonly KitPiece[],
  w: number,
  h: number,
  o: KitFitOptions,
  k: number,
): { x: number; y: number; w: number; h: number; k: number } {
  const gl = Math.max(0, o.gutterLeft ?? o.gutter);
  const left = gl + o.margin;
  const availW = Math.max(1, w - gl - Math.max(0, o.gutter) - 2 * o.margin);
  const top = o.top + o.margin;
  const availH = Math.max(1, h - o.top - o.margin - Math.max(o.margin, o.bottom ?? o.margin));
  if (pieces.length === 0) return { ...fitStage(w, h, o.top), k: 1 };
  const ext = pieces.map((p) => extents(p, k));
  let y0 = Infinity;
  let y1 = -Infinity;
  pieces.forEach((p, i) => {
    y0 = Math.min(y0, p.y - ext[i]!.ey);
    y1 = Math.max(y1, p.y + ext[i]!.ey);
  });
  // Width of the kit's outline for stage width W and height H, and its left edge.
  const span = (W: number, H: number) => {
    let a = Infinity;
    let b = -Infinity;
    pieces.forEach((p, i) => {
      a = Math.min(a, p.x * W - ext[i]!.ex * H);
      b = Math.max(b, p.x * W + ext[i]!.ex * H);
    });
    return { a, w: b - a };
  };
  let H = availH / Math.max(1e-6, y1 - y0);
  const natural = span(H * KIT_STAGE_ASPECT, H).w;
  if (natural > availW) H *= availW / natural;
  // Largest stretch (>= 1, <= maxStretch) whose outline still fits; the outline width grows with W, so bisect.
  const W0 = H * KIT_STAGE_ASPECT;
  let lo = 1;
  let hi = Math.max(1, o.maxStretch);
  if (span(W0 * hi, H).w <= availW) lo = hi;
  else for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    if (span(W0 * mid, H).w <= availW) lo = mid;
    else hi = mid;
  }
  const W = W0 * lo;
  const s = span(W, H);
  return {
    x: left + (availW - s.w) / 2 - s.a,
    y: top + (availH - (y1 - y0) * H) / 2 - y0 * H,
    w: W,
    h: H,
    k,
  };
}
