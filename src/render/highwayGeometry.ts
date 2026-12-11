import { laneBox } from "./playfield";

/**
 * Light-perspective highway geometry (design 9, screen 3). Pure math, no canvas.
 *
 * Depth is LINEAR IN TIME: a note `dt` seconds ahead sits at `dt / lookahead` of the way from the hit line to the far
 * end, so equal gaps in time stay equal gaps on screen and rhythm spacing reads the same as on flat lanes.
 * The highway narrows linearly from the hit line (full lane width, between the HUD gutters) to `topRatio` of that
 * width at the far end. With `topRatio = 1` every result equals the flat lanes layout (`laneBox`).
 */
export interface Highway {
  /** Centre x of the highway. */
  cx: number;
  /** Total width of all lanes at the hit line. */
  bottomW: number;
  /** Width at the far end divided by `bottomW` (1 = flat). */
  topRatio: number;
  /** y of the far end (depth 1). */
  topY: number;
  /** y of the hit line (depth 0). */
  hitY: number;
  nLanes: number;
  lookahead: number;
}

export interface HighwayInput {
  width: number;
  height: number;
  nLanes: number;
  gutter: number;
  topRatio: number;
  lookahead: number;
  /** Space kept free at the top (progress bar). */
  topPad: number;
  /** Height of the label band under the hit line. */
  bandH: number;
}

export function makeHighway(i: HighwayInput): Highway {
  const n = Math.max(1, i.nLanes);
  const box = laneBox(i.width, n, i.gutter);
  const hitY = Math.max(i.topPad + 1, i.height - i.bandH);
  return {
    cx: box.x0 + (box.laneW * n) / 2,
    bottomW: box.laneW * n,
    topRatio: Math.min(1, Math.max(0.2, i.topRatio)),
    topY: Math.min(hitY - 1, i.topPad),
    hitY,
    nLanes: n,
    lookahead: Math.max(0.05, i.lookahead),
  };
}

/** Label band height under the hit line for a canvas height (at least 26 px, 12% of the height). */
export const bandHeight = (height: number): number => Math.max(26, Math.round(height * 0.12));

/** Depth 0 at the hit line, 1 at the far end, linear in time. Negative below the hit line (note already passed). */
export const depthOf = (dtSec: number, hw: Highway): number => dtSec / hw.lookahead;

/** y for a depth. */
export const yAtDepth = (hw: Highway, depth: number): number => hw.hitY - depth * (hw.hitY - hw.topY);

/** y of a note `dtSec` seconds ahead of the song time. */
export const yAtTime = (hw: Highway, dtSec: number): number => yAtDepth(hw, depthOf(dtSec, hw));

/** Width of the whole highway at y (linear in y; constant below the hit line, so the label band stays clear of the gutters). */
export function widthAt(hw: Highway, y: number): number {
  const span = hw.hitY - hw.topY;
  const depth = span > 0 ? Math.max(0, (hw.hitY - y) / span) : 0;
  return hw.bottomW * (1 - (1 - hw.topRatio) * depth);
}

/** Size factor for notes and words at y (1 at the hit line). */
export const scaleAt = (hw: Highway, y: number): number => widthAt(hw, y) / hw.bottomW;

/** x of a lane boundary or centre at y. `lanePos` counts lanes from the left: 0 = left edge, 0.5 = centre of lane 0. */
export const laneX = (hw: Highway, lanePos: number, y: number): number => hw.cx + (lanePos / hw.nLanes - 0.5) * widthAt(hw, y);

/**
 * Corner points of a lane boundary from the far end to `bottomY`: far end, hit line, bottom. The boundary bends at the
 * hit line, so drawing must go through all three (a straight far-end-to-bottom line misses the hit line).
 */
export function edgePoints(hw: Highway, lanePos: number, bottomY: number): [number, number][] {
  return [hw.topY, hw.hitY, bottomY].map((y) => [laneX(hw, lanePos, y), y] as [number, number]);
}

/** Width of one lane at y. */
export const laneWidthAt = (hw: Highway, y: number): number => widthAt(hw, y) / hw.nLanes;

/**
 * Scale for a sprite of natural width `spriteW` (drawn at `naturalPx` font size) so it fits `room` px,
 * never larger than 1 and never smaller than `minPx / naturalPx` (the readable minimum wins over fitting).
 */
export function fitScale(spriteW: number, room: number, naturalPx: number, minPx: number): number {
  if (!(spriteW > 0) || !(naturalPx > 0)) return 1;
  const min = Math.min(1, Math.max(0, minPx / naturalPx));
  return Math.max(min, Math.min(1, room / spriteW));
}

/**
 * Opacity of a judgement word `ageMs` after it appeared: fades in over `inMs`, holds, then fades out over `outMs`.
 * Total life is `holdMs + outMs`; returns 0 after that.
 */
/**
 * Opacity of the cover over a lane's or piece's label while its judgement word shows: opaque at once (the word then
 * fades in over it), opaque until the word has completely faded out, then it uncovers the label over `backMs`. So the
 * label and the word are never visible at the same time. Total life is `holdMs + outMs + backMs`.
 */
export function labelCover(ageMs: number, holdMs: number, outMs: number, backMs: number): number {
  if (ageMs < 0) return 0;
  const gone = holdMs + outMs;
  if (ageMs <= gone) return 1;
  if (backMs <= 0 || ageMs >= gone + backMs) return 0;
  return 1 - (ageMs - gone) / backMs;
}

export function judgeAlpha(ageMs: number, inMs: number, holdMs: number, outMs: number): number {
  if (ageMs < 0) return 0;
  if (inMs > 0 && ageMs < inMs) return ageMs / inMs;
  if (ageMs <= holdMs) return 1;
  if (ageMs >= holdMs + outMs) return 0;
  return 1 - (ageMs - holdMs) / outMs;
}
