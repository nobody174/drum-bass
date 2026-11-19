/**
 * Memory budget for stretched buffers. Stretched copies are len/rate long (4x at 0.25), so the slowest feasible rate
 * depends on how much decoded audio is already held. Pure functions, no Web Audio.
 */
import { MIN_RATE } from "./tempoEngine";

const MB = 1_000_000; // decimal megabytes, matching the figures in docs/m5-audio-report.md

/** Default budget for decoded originals + stretched copies (+ the old stretched set while it is still playing). */
export const DEFAULT_BUDGET_BYTES = 600 * MB;
/** navigator.deviceMemory <= 4 (GB, rounded down to a power of two by Chrome). */
export const LOW_MEMORY_BUDGET_BYTES = 350 * MB;
/** navigator.deviceMemory <= 2. */
export const VERY_LOW_MEMORY_BUDGET_BYTES = 200 * MB;

export function deviceBudgetBytes(nav: object | undefined = typeof navigator !== "undefined" ? navigator : undefined): number {
  const dm = (nav as { deviceMemory?: number } | undefined)?.deviceMemory;
  if (typeof dm === "number" && dm > 0) {
    if (dm <= 2) return VERY_LOW_MEMORY_BUDGET_BYTES;
    if (dm <= 4) return LOW_MEMORY_BUDGET_BYTES;
  }
  return DEFAULT_BUDGET_BYTES;
}

export interface GroupShape {
  channels: number;
  length: number;
}

/** Bytes of float32 PCM for the given buffers, optionally stretched by `rate` (length / rate). */
export function pcmBytes(groups: readonly GroupShape[], rate = 1): number {
  let n = 0;
  for (const g of groups) n += g.channels * Math.ceil(g.length / rate) * 4;
  return n;
}

export interface RateFeasibility {
  /** Lowest rate that fits (rounded up to 0.01), or Infinity when even the originals leave no room. */
  minRate: number;
  /** True when slowing below 1 is impossible (or only >= 1 would fit). */
  refuseAll: boolean;
}

/**
 * Lowest feasible stretched rate: origBytes + heldStretchedBytes + origBytes / rate <= budget.
 * `heldStretchedBytes` is the old stretched set that must stay alive while the new one is rendered
 * (always when playing, since the old sources keep reading it until the gapless swap).
 */
export function lowestFeasibleRate(origBytes: number, heldStretchedBytes: number, budget: number): RateFeasibility {
  const avail = budget - origBytes - heldStretchedBytes;
  if (!(avail > 0) || !(origBytes > 0)) return { minRate: origBytes > 0 ? Infinity : MIN_RATE, refuseAll: origBytes > 0 };
  const min = Math.max(MIN_RATE, Math.ceil((origBytes / avail) * 100) / 100);
  return { minRate: min, refuseAll: min >= 1 };
}

export function rateLimitReason(min: number, budget: number, refuseAll: boolean): string | null {
  if (refuseAll) return `Not enough memory to change speed on this device (budget ${Math.round(budget / MB)} MB).`;
  if (min > MIN_RATE + 1e-9) return `Slowest possible on this device: ${Math.round(min * 100)}% (memory budget ${Math.round(budget / MB)} MB).`;
  return null;
}
