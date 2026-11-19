import type { ImportedAudio } from "../chart/types";

export type MixMode = "full" | "nodrums" | "drumsonly" | "clickonly";
export type TransportState = "empty" | "ready" | "playing" | "paused" | "ended";

/**
 * Playback clock for the Play screen. `songTime` is derived from
 * AudioContext.currentTime (the single source of truth), never from timers or RAF.
 */
export interface Transport {
  readonly state: TransportState;
  /** Song position in seconds (negative during count-in). Includes song.ini delay. */
  readonly songTime: number;
  /** Length of the loaded audio in chart seconds (0 when nothing is loaded). */
  readonly durationSec: number;
  /** Applied playback speed, 1 = normal (range 0.25..1.2). songTime stays in chart seconds. */
  readonly rate: number;
  /**
   * Changes speed WITHOUT changing pitch, while playing or paused; the song position stays continuous.
   * Rapid calls are coalesced (about 250 ms, last one wins) and ALL their promises resolve with the same final
   * EFFECTIVE rate (also readable as `rate`). The effective rate can differ from the request: it is clamped to
   * 0.25..1.2 and to what fits the device memory budget (see `rateLimit`). It never rejects and never leaves
   * `rate` out of sync with the audio: on a failed render it resolves with the rate that is really playing.
   * While playing, the old speed keeps running until a gapless swap. load() resets the rate to 1 and clears the loop.
   */
  setRate(rate: number): Promise<number>;
  /** Slowest rate this device can render right now (memory budget), with a user-facing reason, or null if unlimited. */
  readonly rateLimit: { minRate: number; budgetBytes: number; reason: string | null };
  /**
   * Number of loop wraps since setLoop as seen by `songTime`: increments at exactly the instant songTime wraps back
   * (output latency included), readable synchronously every frame. Compare with your last seen value to detect a wrap
   * without polling. 0 when there is no loop.
   */
  readonly loopWraps: number;
  /**
   * A-B loop in chart seconds; `null` clears. While playing, the transport wraps from endSec back to startSec
   * on the audio clock (sample-accurate, gapless). `endSec` defaults to the song end.
   */
  setLoop(startSec: number | null, endSec?: number): void;
  /** Fires on every wrap (`wraps` counts wraps since setLoop). Polled at 25 ms, so it can lag the wrap slightly. */
  onLoop(cb: (info: { startSec: number; endSec: number; wraps: number }) => void): () => void;
  load(stems: ImportedAudio[], opts?: { delayMs?: number }): Promise<void>;
  setMix(mode: MixMode): void;
  /** Count-in beats (click) before song time 0; 0 disables. */
  play(opts?: { countInBeats?: number; bpm?: number }): Promise<void>;
  pause(): void;
  seek(sec: number): void;
  onEnded(cb: () => void): () => void;
  dispose(): void;
}
