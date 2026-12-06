/**
 * Layout contract of the Play screen, shared by every renderer so one can be swapped for another (phase 5 adds the
 * perspective highway) without touching the HUD. The canvas is full-bleed; the HUD (combo left, score and controls
 * right) sits in two gutters over the canvas edges, so a renderer must keep its playfield clear of them.
 */
export interface LaneBox {
  /** Left edge of the first lane in canvas CSS px. */
  x0: number;
  /** Width of one lane. */
  laneW: number;
}

/** Centres `nLanes` lanes between the two gutters. Lanes never get wider than `maxLaneW`. */
export function laneBox(width: number, nLanes: number, gutter: number, maxLaneW = 150): LaneBox {
  const n = Math.max(1, nLanes);
  const inner = Math.max(1, width - 2 * Math.max(0, gutter));
  const laneW = Math.max(1, Math.min(maxLaneW, inner / n));
  return { laneW, x0: (width - laneW * n) / 2 };
}
