/**
 * Start-button helpers for the "Tap to play" path. The transport (timing, audio clock) is NOT changed: these only
 * make sure the audio context gets a resume call and a sound inside the tap itself, and that a start which never
 * completes is noticed and shown, instead of a button that silently does nothing.
 */

/** A start that has not completed after this long is treated as stuck (a normal start takes well under 1 s). */
export const START_TIMEOUT_MS = 3000;
/** After this many stuck tries the Ready screen offers a reload. */
export const STUCK_RELOAD_AFTER = 2;

/** The part of an AudioContext the unlock needs (a fake in tests). */
export interface UnlockableContext {
  state: string;
  resume(): Promise<void>;
  createBuffer(channels: number, length: number, rate: number): AudioBuffer;
  createBufferSource(): AudioBufferSourceNode;
  destination: AudioNode;
}

/**
 * Must run synchronously inside the tap. Calls resume() and plays one silent sample, the long-standing way to let
 * mobile Chrome start audio from a gesture even when the real start awaits something first. Never throws.
 * Returns true when a resume was requested.
 */
export function unlockAudio(ctx: UnlockableContext | null): boolean {
  if (!ctx) return false;
  let asked = false;
  try {
    if (ctx.state !== "running") {
      asked = true;
      void ctx.resume().catch(() => {});
    }
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    /* a failed unlock is reported by the start watchdog */
  }
  return asked;
}

export type StartOutcome = "started" | "stuck" | "not-started";

export interface WatchOptions {
  timeoutMs: number;
  /** True when the transport is really playing (a superseded start resolves without playing). */
  isRunning: () => boolean;
  /** Called if a start reported as "stuck" completes later and the transport is playing. */
  onLateStart: () => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

/**
 * Races a start against a watchdog. Resolves "started" (playing), "not-started" (finished without playing, e.g. a
 * newer tap took over) or "stuck" (no answer in time). Rejects with the start's own error if it fails in time.
 */
export function watchStart(start: Promise<unknown>, o: WatchOptions): Promise<StartOutcome> {
  const setT = o.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearT = o.clearTimer ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));
  return new Promise<StartOutcome>((resolve, reject) => {
    let timedOut = false;
    const id = setT(() => {
      timedOut = true;
      resolve("stuck");
    }, o.timeoutMs);
    start.then(
      () => {
        if (timedOut) {
          if (o.isRunning()) o.onLateStart();
          return;
        }
        clearT(id);
        resolve(o.isRunning() ? "started" : "not-started");
      },
      (e) => {
        if (timedOut) return; // already reported as stuck; the next tap shows any new error
        clearT(id);
        reject(e);
      },
    );
  });
}

/** Ready-screen copy for the start state. */
export function startCopy(stuckTries: number, starting: boolean): { button: string; note: string | null; reload: boolean } {
  if (starting) return { button: "Starting...", note: null, reload: false };
  if (stuckTries <= 0) return { button: "Tap to play", note: null, reload: false };
  const reload = stuckTries >= STUCK_RELOAD_AFTER;
  return {
    button: "Tap to try again",
    note: reload
      ? "Sound still does not start. Close other Drum Bass tabs, then tap Reload."
      : "Sound did not start. Tap again to retry.",
    reload,
  };
}
