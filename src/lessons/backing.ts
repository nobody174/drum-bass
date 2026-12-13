/**
 * The band behind a lesson (master plan 8.2): a bass line and a click, synthesized on the spot so that no audio file
 * is shipped. Pure arithmetic to a 16-bit mono WAV, which then plays like any song's audio, so slowing down, wait
 * mode and the mix switch work as usual.
 */

export const BACKING_RATE = 22050;
/** Seconds of quiet after the last bar, so a late last hit is still inside the audio. */
export const BACKING_TAIL_SEC = 2.5;

/** Root of each bar, repeating: E, E, G, A (Hz). */
const ROOTS = [82.41, 82.41, 98.0, 110.0];
const FIFTH = 1.4983;
/**
 * Overtones of the bass, loud on purpose: a phone speaker barely plays the fundamental, and the ear rebuilds the low
 * note from these.
 */
const PARTIALS = [1, 0.7, 0.45, 0.25];

export interface BackingSpec {
  bpm: number;
  beatsPerBar: number;
  bars: number;
}

/** The mixed samples, -1..1. Beat 1 of each bar gets the higher click; the last bar rings out on the root. */
export function backingSamples({ bpm, beatsPerBar, bars }: BackingSpec, rate = BACKING_RATE): Float32Array {
  const beat = 60 / bpm;
  const out = new Float32Array(Math.ceil((bars * beatsPerBar * beat + BACKING_TAIL_SEC) * rate));

  const tone = (at: number, len: number, level: number, decay: number, partials: readonly number[], freq: number) => {
    const from = Math.round(at * rate);
    const n = Math.min(out.length - from, Math.round(len * rate));
    const attack = 0.004 * rate;
    const release = 0.02 * rate;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      const env = level * Math.min(1, i / attack) * Math.min(1, (n - i) / release) * Math.exp(-t * decay);
      let v = 0;
      for (let p = 0; p < partials.length; p++) v += partials[p]! * Math.sin(2 * Math.PI * freq * (p + 1) * t);
      out[from + i]! += env * v;
    }
  };

  for (let bar = 0; bar < bars; bar++) {
    // The last bar lands back on E and is held.
    const last = bar === bars - 1;
    const root = last ? ROOTS[0]! : ROOTS[bar % ROOTS.length]!;
    for (let b = 0; b < beatsPerBar; b++) {
      const at = (bar * beatsPerBar + b) * beat;
      tone(at, 0.03, b === 0 ? 0.3 : 0.18, 90, [1], b === 0 ? 2000 : 1500);
      if (last && b > 0) continue;
      tone(at, last ? beat * beatsPerBar : beat * 0.9, b === 0 ? 0.24 : 0.18, last ? 1 : 3, PARTIALS, b === 2 ? root * FIFTH : root);
    }
  }
  return out;
}

/** Canonical 16-bit mono WAV. */
export function wavBytes(samples: Float32Array, rate = BACKING_RATE): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buf);
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i]!)) * 32767), true);
  return buf;
}

export const backingWav = (spec: BackingSpec): Blob => new Blob([wavBytes(backingSamples(spec))], { type: "audio/wav" });
