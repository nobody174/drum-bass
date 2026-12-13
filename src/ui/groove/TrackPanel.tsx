import { useEffect, useRef, useState } from "preact/hooks";
import { Button } from "../../components";
import { tapTempo, tempoFromBar, type Backing } from "../../groove/backing";
import { BPM_RANGE, maxBars, type GrooveGrid } from "../../groove/grid";

/** Largest backing track accepted (a few minutes of WAV; an MP3 is far smaller). */
export const MAX_TRACK_BYTES = 60 * 1024 * 1024;
/** A pause longer than this starts a new round of tapping. */
const TAP_GAP_SEC = 3;

export const clockLabel = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

/** Bars of the groove that fit between bar 1 and the end of the track. */
export function barsThatFit(g: GrooveGrid, duration: number): number {
  const bar = (60 / g.bpm) * g.beatsPerBar;
  // Whole bars only: Play ends with the audio, so a bar past its end could not be played.
  return Math.min(maxBars(g), Math.max(1, Math.floor((duration - (g.track?.startSec ?? 0)) / bar + 0.05)));
}

/** The backing track sheet: add the audio, mark where bar 1 is, find the tempo. */
export function TrackPanel(props: {
  grid: GrooveGrid;
  backing: Backing | null;
  name: string | null;
  /** Why the last file was not taken. */
  error: string | null;
  onFile: (f: File) => void;
  onRemove: () => void;
  onStart: (sec: number) => void;
  onBpm: (bpm: number) => void;
  onBars: (bars: number) => void;
  onClose: () => void;
}) {
  const { grid: g, backing } = props;
  const [, tick] = useState(0);
  const [mark, setMark] = useState(5);
  const taps = useRef<number[]>([]);
  const [tapCount, setTapCount] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const startSec = g.track?.startSec ?? 0;
  const duration = backing?.duration() ?? 0;

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") props.onClose(); };
    window.addEventListener("keydown", onKey);
    const t = window.setInterval(() => tick((n) => n + 1), 200); // the position readout
    return () => { window.removeEventListener("keydown", onKey); window.clearInterval(t); };
  }, []);

  const tap = () => {
    if (!backing) return;
    const now = backing.time();
    const list = taps.current;
    if (list.length && (now - list[list.length - 1]! > TAP_GAP_SEC || now < list[list.length - 1]!)) list.length = 0;
    list.push(now);
    setTapCount(list.length);
    const bpm = tapTempo(list);
    if (bpm !== null && bpm >= BPM_RANGE.min && bpm <= BPM_RANGE.max) props.onBpm(Math.round(bpm * 10) / 10);
  };
  const markBar = () => {
    if (!backing) return;
    const bpm = tempoFromBar(startSec, backing.time(), mark, g.beatsPerBar);
    if (bpm !== null && bpm >= BPM_RANGE.min && bpm <= BPM_RANGE.max) props.onBpm(bpm);
  };

  return (
    <div class="pl-drawer gv-track" role="dialog" aria-label="Backing track">
      <div class="pl-drawer-head">
        <h2>Backing track</h2>
        <button type="button" class="pl-close" ref={closeRef} aria-label="Close backing track" onClick={props.onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      <label class="ds-btn ds-btn-secondary gv-file">
        {backing ? "Change audio file" : "Add audio file"}
        <input type="file" accept="audio/*,.mp3,.ogg,.opus,.wav,.m4a,.aac,.flac" onChange={(e) => {
          const input = e.currentTarget as HTMLInputElement;
          const f = input.files?.[0];
          input.value = "";
          if (f) props.onFile(f);
        }} />
      </label>
      {props.error && <p class="gv-warn" role="alert">{props.error}</p>}
      {!backing && <p class="ds-hint">Use audio you own, ideally a drumless version. It stays on this device.</p>}

      {backing && (
        <>
          <p class="ds-hint">{props.name}</p>
          <div class="gv-trow">
            <Button onClick={() => (backing.playing() ? backing.pause() : backing.play())}>{backing.playing() ? "Pause" : "Listen"}</Button>
            <span class="gv-time">{clockLabel(backing.time())} / {clockLabel(duration)}</span>
          </div>
          <input type="range" class="ds-slider" aria-label="Position in the track" min={0} max={duration || 1} step={0.1} value={backing.time()}
            onInput={(e) => { backing.seek(Number((e.currentTarget as HTMLInputElement).value)); tick((n) => n + 1); }} />

          <h3 class="pl-lbl">1. Where bar 1 starts</h3>
          <p class="ds-hint">Listen, and press this on the first beat of the song's first bar.</p>
          <Button onClick={() => props.onStart(backing.time())}>Bar 1 starts here</Button>
          <div class="gv-trow">
            <Button onClick={() => props.onStart(startSec - 0.01)}>−10 ms</Button>
            <span class="gv-time">{startSec.toFixed(2)} s</span>
            <Button onClick={() => props.onStart(startSec + 0.01)}>+10 ms</Button>
          </div>

          <h3 class="pl-lbl">2. Tempo: {g.bpm} BPM</h3>
          <p class="ds-hint">Tap along on every beat, then fine tune.</p>
          <Button onClick={tap}>{tapCount > 0 && tapCount < 4 ? `Keep tapping (${tapCount})` : "Tap the beat"}</Button>
          <div class="gv-trow">
            <Button onClick={() => props.onBpm(g.bpm - 0.1)}>−0.1</Button>
            <span class="gv-time">{g.bpm}</span>
            <Button onClick={() => props.onBpm(g.bpm + 0.1)}>+0.1</Button>
          </div>
          <p class="ds-hint">Most exact: press the button below on the first beat of a later bar.</p>
          <div class="gv-trow">
            <Button onClick={() => setMark((m) => Math.max(2, m - 1))}>−</Button>
            <Button onClick={markBar}>Bar {mark} starts here</Button>
            <Button onClick={() => setMark((m) => Math.min(maxBars(g), m + 1))}>+</Button>
          </div>

          <h3 class="pl-lbl">3. Length</h3>
          <Button disabled={!duration} onClick={() => props.onBars(barsThatFit(g, duration))}>{duration ? `Fit the song: ${barsThatFit(g, duration)} bars` : "Fit the song"}</Button>
          <p class="ds-hint">Then write one bar, press "Repeat to end", and change the bars that differ. Play starts at the selected bar.</p>
          <button type="button" class="ds-btn ds-btn-danger" onClick={props.onRemove}>Remove track</button>
        </>
      )}
    </div>
  );
}
