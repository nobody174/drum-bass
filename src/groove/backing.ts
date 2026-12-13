/**
 * The backing track while editing a groove. It plays through a media element (not scored; Play uses the transport and
 * the audio clock). While the track sounds, its position is also the position of the preview, so grid and music
 * cannot drift apart.
 */
export interface Backing {
  /** Seconds; 0 until the file has been read. */
  duration(): number;
  /** Position in the track, seconds. */
  time(): number;
  playing(): boolean;
  seek(sec: number): void;
  /** Plays from `fromSec`. A negative value means: wait that long, then start at the beginning. */
  play(fromSec?: number): void;
  pause(): void;
  /** Where the preview is in the track, seconds: negative while a play with a lead-in still waits. */
  position(): number;
  dispose(): void;
}

export interface BackingEvents {
  /** The file's length is known. */
  ready(duration: number): void;
  /** The file cannot be played. */
  error(): void;
  /** Play or pause state changed. */
  change(): void;
}

export type MediaLike = Pick<HTMLAudioElement, "currentTime" | "duration" | "paused" | "ended" | "src" | "play" | "pause" | "addEventListener">;

export function createBacking(
  blob: Blob,
  on: BackingEvents,
  makeElement: () => MediaLike = () => new Audio(),
  urls: Pick<typeof URL, "createObjectURL" | "revokeObjectURL"> = URL,
): Backing {
  const el = makeElement();
  const url = urls.createObjectURL(blob);
  let disposed = false;
  let startAt = 0;
  let waiting: ReturnType<typeof setTimeout> | null = null;
  const cancelWait = () => {
    if (waiting !== null) clearTimeout(waiting);
    waiting = null;
  };
  const duration = () => (Number.isFinite(el.duration) ? el.duration : 0);
  const start = () => {
    void Promise.resolve(el.play()).catch(() => on.change());
  };
  // Dropping the source fires an error event, which must not be reported for the file that replaces this one.
  const listen = (type: string, fn: () => void) => el.addEventListener(type, () => { if (!disposed) fn(); });
  listen("loadedmetadata", () => on.ready(duration()));
  listen("error", () => on.error());
  for (const type of ["play", "pause", "ended"]) listen(type, () => on.change());
  el.src = url;
  return {
    duration,
    time: () => el.currentTime,
    playing: () => waiting !== null || (!el.paused && !el.ended),
    seek(sec) {
      el.currentTime = Math.min(duration() || sec, Math.max(0, sec));
    },
    play(fromSec) {
      cancelWait();
      if (fromSec === undefined) return start();
      if (fromSec >= 0) {
        el.currentTime = fromSec;
        return start();
      }
      el.pause();
      el.currentTime = 0;
      startAt = performance.now() - fromSec * 1000;
      waiting = setTimeout(() => {
        waiting = null;
        start();
      }, -fromSec * 1000);
    },
    pause() {
      cancelWait();
      el.pause();
    },
    position: () => (waiting !== null ? (performance.now() - startAt) / 1000 : el.currentTime),
    dispose() {
      disposed = true;
      cancelWait();
      el.pause();
      el.src = "";
      urls.revokeObjectURL(url);
    },
  };
}

/** Tempo from the times of beats tapped along with the music; null until there are enough taps. */
export function tapTempo(times: readonly number[]): number | null {
  if (times.length < 4) return null;
  const span = times[times.length - 1]! - times[0]!;
  return span > 0 ? (60 * (times.length - 1)) / span : null;
}

/** Tempo from where bar 1 starts and where a later bar (`bar`, counted from 1) starts. */
export function tempoFromBar(startSec: number, barSecAt: number, bar: number, beatsPerBar: number): number | null {
  const beats = (bar - 1) * beatsPerBar;
  const span = barSecAt - startSec;
  return beats > 0 && span > 0 ? (60 * beats) / span : null;
}
