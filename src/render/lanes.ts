import type { KitPiece } from "../kit/types";
import { countInBeatNumber } from "../game/timeline";
import { JUDGE_COLOR, JUDGE_SHAPE, JUDGE_WORD, type ShownJudgement } from "./judgeStyle";
import { FONTS, MOTION, PLAYFIELD, TYPE_SCALE, colors, withAlpha } from "../tokens";
import { bandHeight, edgePoints, judgeAlpha, labelCover, laneWidthAt, laneX, makeHighway, scaleAt, yAtTime, type Highway } from "./highwayGeometry";
import { type Fit, fitJudgement, glowSprite, iconSprite, judgeSprite, noteSprite, rampSprite, type Sprite } from "./sprites";

/**
 * Canvas 2D lanes renderer: the light-perspective "Highway" (default) and "Flat" lanes are the same code with a
 * different far-end width (render/highwayGeometry). It contains NO game logic: it is fed song time, a read-only view
 * of note times/lanes/states, and judgement events.
 *
 * Cost model (design 8.8, 9): everything static (background, spotlight, lanes, edges, hit line, labels) is drawn once
 * per layout into an offscreen layer and copied with one drawImage per frame. Notes, glow and judgement words are
 * pre-rendered sprites drawn with drawImage, scale and opacity only. No blurred shadows, no gradient objects.
 *
 * Judgement words live in the label band under the hit line, one per lane: while a word shows, the lane's label is
 * covered by an exact copy of the band without labels, so a word never overlaps notes, labels or other lanes' words.
 */

export interface LaneNotes {
  /** Note times in seconds, sorted. */
  times: Float64Array;
  /** Lane index per note. */
  laneOf: Uint8Array;
  /** 0 pending, 1 hit, 2 missed (mutated by the judge, read here). */
  state: Uint8Array;
}

export type FlashKind = "perfect" | "good" | "ok" | "miss" | "stray";

export interface LanesOptions {
  lanes: readonly KitPiece[];
  notes: LaneNotes;
  /** Total song length in seconds for the progress bar (defaults to last note + 2s). */
  durationSec?: number;
  /** Seconds of look-ahead (note travel time from the far end to the hit line). */
  lookaheadSec?: number;
  /** Follows the OS "reduce motion": no word rise, no pulsing. */
  reducedMotion?: boolean;
  /** "Reduced effects" setting: no glow and no sparks. */
  reducedEffects?: boolean;
  /** Light perspective (Highway, default) or flat lanes. */
  perspective?: boolean;
  /** Count-in shown as beat numbers (beats..1); without it the count-in shows nothing. */
  countIn?: { beats: number; beatSec: number };
  /** Width in px kept free on each side for the HUD gutters (see render/playfield.ts). */
  gutter?: number;
}

/** Practice-mode hooks shared by both renderers. All of them are cheap and allocation-free. */
export interface PracticeView {
  /** Lanes (by lane index) whose piece is hidden: no notes, dimmed. The array is read live, never copied. */
  setHidden(flags: Uint8Array): void;
  /** A-B loop region in song seconds shown on the progress bar (null clears it). */
  setLoop(startSec: number | null, endSec?: number): void;
  /** Wait mode: lanes the player must hit now are highlighted (null clears). Read live, never copied. */
  setRequired(flags: Uint8Array | null): void;
}

export interface LanesRenderer extends PracticeView {
  /** Starts the single RAF loop. `getTime` returns the current song time in seconds. */
  start(getTime: () => number): void;
  stop(): void;
  judgement(lane: number, kind: FlashKind, deltaMs?: number): void;
  setCombo(combo: number): void;
  setPaused(paused: boolean): void;
  destroy(): void;
}

const MAX_SPARKS = 48;
/** How far above the hit line a hit flash fades in (px). */
const FLASH_REACH = 90;
/** A passed note is still drawn (clipped at the band) until its centre is this far into the band (px). */
const NOTE_TAIL = 30;
/** A pending note this close behind the song time still counts as "next" (the judge's late window). */
const NEXT_BEHIND_SEC = 0.15;
const SHORT: Record<string, string> = {
  kick: "KICK", snare: "SNARE", hihat: "HAT", tom1: "T1", tom2: "T2", tom3: "T3", tom4: "T4",
  crash1: "CR1", crash2: "CR2", crash3: "CR3", ride: "RIDE", splash: "SPL", china: "CHN",
};
/** Short lane label (lane band and the on-screen pad row use the same words). */
export const laneLabel = (id: string): string => SHORT[id] ?? id.toUpperCase();
const SHOWN: readonly ShownJudgement[] = ["perfect", "good", "ok", "miss"];
const KIND_INDEX: Record<ShownJudgement, number> = { perfect: 0, good: 1, ok: 2, miss: 3 };

export function createLanesRenderer(canvas: HTMLCanvasElement, opts: LanesOptions): LanesRenderer {
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const C = colors(); // theme colours, read once per renderer
  const SHADE = withAlpha(C.black, 0.55);
  const OUTLINE = withAlpha(C.black, 0.85);
  const lanes = opts.lanes;
  const nLanes = lanes.length;
  const { times, laneOf, state } = opts.notes;
  const lookahead = opts.lookaheadSec ?? 1.6;
  const reduced = opts.reducedMotion ?? false;
  const noEffects = opts.reducedEffects ?? false;
  const topRatio = opts.perspective === false ? 1 : PLAYFIELD.topRatio;
  const duration = opts.durationSec ?? (times.length ? times[times.length - 1]! + 2 : 1);
  const flashDecay = 1000 / (2 * MOTION.flash); // full flash fades in 2 x 120 ms

  // Preallocated, reused every frame.
  const flash = new Float32Array(nLanes); // 0..1 decay
  const laneColor = lanes.map((l) => l.color);
  const laneLabels = lanes.map((l) => laneLabel(l.id));
  const judgeKind = new Int8Array(nLanes).fill(-1); // index into SHOWN, -1 none
  const judgeAge = new Float32Array(nLanes); // ms
  const nextFlags = new Uint8Array(nLanes);
  const flashX = new Float32Array(nLanes);
  let flashTop = 0;
  const fitOut: Fit = { sprite: undefined as unknown as Sprite, scale: 0 }; // reused per frame, always filled by fitJudgement
  const sx = new Float32Array(MAX_SPARKS);
  const sy = new Float32Array(MAX_SPARKS);
  const svx = new Float32Array(MAX_SPARKS);
  const svy = new Float32Array(MAX_SPARKS);
  const slife = new Float32Array(MAX_SPARKS);
  const scol: string[] = new Array(MAX_SPARKS).fill(C.white);
  let sparkCursor = 0;

  // Built once per layout / font load.
  const layer = document.createElement("canvas");
  const lctx = layer.getContext("2d", { alpha: false });
  let noteSpr: (Sprite | null)[] = [];
  let dimSpr: (Sprite | null)[] = [];
  let glowSpr: (Sprite | null)[] = [];
  let judgeSpr: (Sprite | null)[] = [];
  let iconSpr: (Sprite | null)[] = [];
  let flashSpr: (Sprite | null)[] = [];
  // The label band as drawn before the labels: copied over a lane's label while its judgement word shows.
  const bare = document.createElement("canvas");
  const bctx = bare.getContext("2d", { alpha: false });
  let bandTop = 0;

  let w = 0;
  let h = 0;
  let dpr = 1;
  let hw: Highway = makeHighway({ width: 1, height: 1, nLanes, gutter: 0, topRatio, lookahead, topPad: 0, bandH: 0 });
  let hitY = 0;
  let paused = false;
  let raf = 0;
  let getTime: (() => number) | null = null;
  let last = 0;
  let destroyed = false;
  let hidden: Uint8Array = new Uint8Array(nLanes);
  let required: Uint8Array | null = null;
  let loopA = -1;
  let loopB = -1;

  /**
   * Path of lane span [a, b] (lane positions) between y0 (far) and y1 (near). The highway bends at the hit line (it
   * narrows above it and keeps its width below), so a span crossing the hit line gets a corner there.
   */
  function quad(g: CanvasRenderingContext2D, a: number, b: number, y0: number, y1: number): void {
    const bend = y0 < hitY && y1 > hitY;
    g.beginPath();
    g.moveTo(laneX(hw, a, y0), y0);
    g.lineTo(laneX(hw, b, y0), y0);
    if (bend) g.lineTo(laneX(hw, b, hitY), hitY);
    g.lineTo(laneX(hw, b, y1), y1);
    g.lineTo(laneX(hw, a, y1), y1);
    if (bend) g.lineTo(laneX(hw, a, hitY), hitY);
    g.closePath();
  }

  /** Adds a lane boundary line (lane position `p`) from the far end to the bottom, with its corner at the hit line. */
  function edge(g: CanvasRenderingContext2D, p: number): void {
    const [far, hit, bottom] = edgePoints(hw, p, h);
    g.moveTo(far![0], far![1]);
    g.lineTo(hit![0], hit![1]);
    g.lineTo(bottom![0], bottom![1]);
  }

  /** Note head radius for a lane at the hit line (sprites are built at this size and scaled down with depth). */
  function noteRadius(kind: KitPiece["kind"], laneW: number): number {
    return kind === "cymbal" ? Math.min(laneW * 0.36, 27) : Math.min(laneW * 0.32, 24);
  }

  function labelPx(): number {
    return Math.round(Math.max(PLAYFIELD.labelMin, Math.min(PLAYFIELD.labelMax, laneWidthAt(hw, hitY) * 0.2)));
  }

  /** Static layer: background, spotlight, lanes, edges, hit line and its glow, lane labels. */
  function buildLayer(): void {
    if (!lctx) return;
    layer.width = Math.floor(w * dpr);
    layer.height = Math.floor(h * dpr);
    const g = lctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = C.bg;
    g.fillRect(0, 0, w, h);
    // Spotlight from above the far end: stacked translucent ellipses (no gradient object).
    if (!noEffects) {
      g.fillStyle = C["panel-2"];
      g.globalAlpha = 0.1;
      for (let k = 0; k < 10; k++) {
        const f = 1 - k / 11;
        g.beginPath();
        g.ellipse(hw.cx, hw.topY, hw.bottomW * 0.75 * f, h * 1.05 * f, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    for (let i = 0; i < nLanes; i++) {
      quad(g, i, i + 1, hw.topY, h);
      g.fillStyle = i % 2 ? C["lane-a"] : C["lane-b"];
      g.fill();
    }
    // Lane dividers.
    g.strokeStyle = C.track;
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 1; i < nLanes; i++) edge(g, i);
    g.stroke();
    // Neon outer edges.
    g.strokeStyle = C.alive;
    g.globalAlpha = 0.55;
    g.lineWidth = 2;
    g.beginPath();
    edge(g, 0);
    edge(g, nLanes);
    g.stroke();
    // Hit line glow: a few translucent bands above and below the line.
    const xl = laneX(hw, 0, hitY);
    const xr = laneX(hw, nLanes, hitY);
    g.fillStyle = C["hit-line"];
    if (!noEffects) {
      for (let k = 1; k <= 5; k++) {
        g.globalAlpha = 0.05;
        g.fillRect(xl, hitY - k * 4, xr - xl, k * 8);
      }
    }
    g.globalAlpha = 1;
    g.fillRect(xl, hitY - PLAYFIELD.hitLine / 2, xr - xl, PLAYFIELD.hitLine);
    // Keep a copy of the band without labels (judgement words cover a label with it).
    // Snapped to whole device pixels, so the band copy lines up exactly at fractional dpr (2.625 on the Note20).
    bandTop = Math.ceil((hitY + PLAYFIELD.hitLine / 2) * dpr) / dpr;
    if (bctx) {
      bare.width = Math.floor(w * dpr);
      bare.height = Math.max(1, Math.ceil((h - bandTop) * dpr));
      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.drawImage(layer, 0, bandTop * dpr, bare.width, bare.height, 0, 0, bare.width, bare.height);
    }
    // Lane labels in the band under the hit line.
    g.font = `700 ${labelPx()}px ${FONTS.sub}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const ly = hitY + (h - hitY) / 2 + 1;
    for (let i = 0; i < nLanes; i++) {
      g.fillStyle = laneColor[i]!;
      g.fillText(laneLabels[i]!, laneX(hw, i + 0.5, ly), ly);
    }
  }

  function buildSprites(): void {
    const laneW = hw.bottomW / nLanes;
    const shapeOf = (l: KitPiece) => (l.kind === "cymbal" ? "cymbal" : "drum");
    noteSpr = lanes.map((l, i) => (l.kind === "pedal" ? null : noteSprite(shapeOf(l), noteRadius(l.kind, laneW), laneColor[i]!, OUTLINE, C.white, dpr)));
    dimSpr = lanes.map((l) => (l.kind === "pedal" ? null : noteSprite(shapeOf(l), noteRadius(l.kind, laneW), C["note-dim"], OUTLINE, C["note-dim"], dpr)));
    glowSpr = noEffects ? [] : lanes.map((_, i) => glowSprite(Math.max(30, laneW * 0.6), laneColor[i]!, dpr));
    flashSpr = lanes.map((_, i) => buildFlash(i));
    buildJudgeSprites();
  }

  function buildJudgeSprites(): void {
    judgeSpr = SHOWN.map((k) => judgeSprite(JUDGE_SHAPE[k], JUDGE_WORD[k], JUDGE_COLOR[k], OUTLINE, TYPE_SCALE.judge, FONTS.head, dpr));
    iconSpr = SHOWN.map((k) => iconSprite(JUDGE_SHAPE[k], JUDGE_COLOR[k], OUTLINE, TYPE_SCALE.judge, dpr));
  }

  /**
   * Hit flash of one lane in its own colour: lane-shaped, fading in from FLASH_REACH px above the hit line up to the
   * line itself, so it has no hard top edge. Built at 1x (a soft fade needs no detail).
   */
  function buildFlash(i: number): Sprite | null {
    const y0 = Math.max(hw.topY, hitY - FLASH_REACH);
    const x0 = Math.floor(Math.min(laneX(hw, i, y0), laneX(hw, i, h)));
    const x1 = Math.ceil(Math.max(laneX(hw, i + 1, y0), laneX(hw, i + 1, h)));
    const top = Math.floor(y0);
    const span = Math.max(1, hitY - top);
    const sp = rampSprite(Math.max(1, x1 - x0), Math.max(1, h - top), laneColor[i]!, 1, (g) => {
      g.save(); // the path keeps its coordinates after restore (paths are not part of the state)
      g.translate(-x0, -top);
      quad(g, i, i + 1, y0, h);
      g.restore();
    }, (y) => {
      const gy = y + top;
      if (gy <= hitY) {
        const t = (gy - top) / span;
        return t * t;
      }
      return 0; // nothing below the hit line: the band keeps its labels and words clean
    });
    if (sp) flashX[i] = x0;
    flashTop = top;
    return sp;
  }

  function layout(): void {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hw = makeHighway({ width: w, height: h, nLanes, gutter: opts.gutter ?? 0, topRatio, lookahead, topPad: PLAYFIELD.progress + 4, bandH: bandHeight(h) });
    hitY = hw.hitY;
    buildLayer();
    buildSprites();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
  }

  function spark(x: number, y: number, color: string): void {
    if (reduced || noEffects) return;
    for (let i = 0; i < 4; i++) {
      const k = sparkCursor++ % MAX_SPARKS;
      sx[k] = x;
      sy[k] = y;
      const a = -Math.PI * (0.1 + 0.8 * Math.random());
      const sp = 60 + Math.random() * 140;
      svx[k] = Math.cos(a) * sp;
      svy[k] = Math.sin(a) * sp;
      slife[k] = 1;
      scol[k] = color;
    }
  }

  function frame(now: number): void {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const t = getTime ? getTime() : 0;

    ctx.globalAlpha = 1;
    ctx.drawImage(layer, 0, 0, w, h);

    // A lane showing a judgement word: its label is covered by an exact copy of the band without labels, fully until
    // the word has gone, then it fades back (labelCover), so the label and the word never show together.
    const lifeMs = PLAYFIELD.judgeHold + PLAYFIELD.judgeOut + PLAYFIELD.labelBack;
    const bandH = h - bandTop;
    const wordY = bandTop + bandH / 2;
    for (let i = 0; i < nLanes; i++) {
      if (judgeKind[i]! < 0 || judgeAge[i]! >= lifeMs) continue;
      const sx0 = Math.max(0, Math.floor(laneX(hw, i, wordY) + 1));
      const sw = Math.max(1, Math.ceil(laneX(hw, i + 1, wordY) - 1) - sx0);
      ctx.globalAlpha = labelCover(judgeAge[i]!, PLAYFIELD.judgeHold, PLAYFIELD.judgeOut, PLAYFIELD.labelBack);
      ctx.drawImage(bare, sx0 * dpr, 0, sw * dpr, bare.height, sx0, bandTop, sw, bandH);
    }
    ctx.globalAlpha = 1;

    // Per-lane overlays: hidden, wait-mode required, hit flash (+ at most PLAYFIELD.glowPerFrame glow sprites).
    let glows = 0;
    for (let i = 0; i < nLanes; i++) {
      if (hidden[i]) {
        quad(ctx, i, i + 1, hw.topY, h);
        ctx.fillStyle = SHADE;
        ctx.fill();
      } else if (required && required[i]) {
        ctx.globalAlpha = reduced ? 0.3 : 0.22 + 0.16 * (0.5 + 0.5 * Math.sin(now / 160));
        quad(ctx, i, i + 1, hw.topY, h);
        ctx.fillStyle = laneColor[i]!;
        ctx.fill();
        ctx.globalAlpha = 1;
        quad(ctx, i + 0.03, i + 0.97, hitY - 16, hitY + 16);
        ctx.strokeStyle = C.white;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      const f = flash[i]!;
      if (f > 0.01) {
        const fs = flashSpr[i];
        if (fs) {
          ctx.globalAlpha = f * 0.45;
          ctx.drawImage(fs.canvas, flashX[i]!, flashTop, fs.w, fs.h);
        }
        const gs = glowSpr[i];
        if (gs && glows < PLAYFIELD.glowPerFrame) {
          glows++;
          ctx.globalAlpha = f;
          ctx.drawImage(gs.canvas, laneX(hw, i + 0.5, hitY) - gs.w / 2, hitY - gs.h / 2, gs.w, gs.h);
        }
        ctx.globalAlpha = 1;
        flash[i] = Math.max(0, f - dt * flashDecay);
      }
    }

    // Visible notes only: binary search the first note whose tail is still on screen.
    const tailSec = ((h - hitY + 30) / Math.max(1, hitY - hw.topY)) * lookahead;
    let lo = 0;
    let hi = times.length;
    const from = t - tailSec;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (times[mid]! < from) lo = mid + 1;
      else hi = mid;
    }
    const until = t + lookahead + 0.1;
    nextFlags.fill(0);
    // Notes stay above the band: one clip rectangle per frame (cheap), so a note on the hit line never covers a word.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, bandTop);
    ctx.clip();
    let nextT = -1;
    for (let i = lo; i < times.length; i++) {
      const nt = times[i]!;
      if (nt > until) break;
      const st = state[i]!;
      if (st === 1 || st >= 3) continue; // hit, hidden (3) or skipped by a loop reset (4): not drawn
      const li = laneOf[i]!;
      if (hidden[li]) continue;
      const y = yAtTime(hw, nt - t);
      if (st === 0 && nt >= t - NEXT_BEHIND_SEC) {
        if (nextT < 0) nextT = nt;
        if (nt - nextT < 0.005) nextFlags[li] = 1;
      }
      if (y > bandTop + NOTE_TAIL) continue; // passed notes leave at the hit line: the band belongs to labels and words
      const s = scaleAt(hw, y);
      const cx = laneX(hw, li + 0.5, y);
      ctx.globalAlpha = st === 2 ? 0.28 : 1;
      if (lanes[li]!.kind === "pedal") {
        const bw = laneWidthAt(hw, y) * 0.86;
        const bh = Math.max(6, 14 * s);
        ctx.fillStyle = st === 2 ? C["note-dim"] : laneColor[li]!;
        ctx.fillRect(cx - bw / 2, y - bh / 2, bw, bh);
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - bw / 2, y - bh / 2, bw, bh);
      } else {
        const sp = st === 2 ? dimSpr[li] : noteSpr[li];
        if (sp) ctx.drawImage(sp.canvas, cx - (sp.w * s) / 2, y - (sp.h * s) / 2, sp.w * s, sp.h * s);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // Next lane to hit: a neon edge on both sides, from the hit line up to the note (wait mode has its own highlight).
    if (!required && nextT >= 0) {
      const yN = Math.min(hitY, yAtTime(hw, nextT - t));
      ctx.strokeStyle = C.alive;
      ctx.lineWidth = PLAYFIELD.nextEdge;
      ctx.beginPath();
      for (let i = 0; i < nLanes; i++) {
        if (!nextFlags[i]) continue;
        ctx.moveTo(laneX(hw, i, yN), yN);
        ctx.lineTo(laneX(hw, i, hitY), hitY);
        ctx.moveTo(laneX(hw, i + 1, yN), yN);
        ctx.lineTo(laneX(hw, i + 1, hitY), hitY);
      }
      ctx.stroke();
    }

    // Sparks
    for (let k = 0; k < MAX_SPARKS; k++) {
      const life = slife[k]!;
      if (life <= 0) continue;
      sx[k] = sx[k]! + svx[k]! * dt;
      sy[k] = sy[k]! + svy[k]! * dt;
      svy[k] = svy[k]! + 320 * dt;
      slife[k] = life - dt * 2.2;
      ctx.globalAlpha = Math.max(0, life);
      ctx.fillStyle = scol[k]!;
      ctx.fillRect(sx[k]! - 1.5, sy[k]! - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;

    // Judgement words, one per lane, in the label band under the hit line (sprites: opacity and position only).
    // Notes are not drawn in the band, so a word never overlaps a note, a label or another lane's word.
    for (let i = 0; i < nLanes; i++) {
      const k = judgeKind[i]!;
      if (k < 0) continue;
      const age = judgeAge[i]!;
      judgeAge[i] = age + dt * 1000;
      if (age >= lifeMs) {
        judgeKind[i] = -1;
        continue;
      }
      const word = judgeSpr[k];
      const icon = iconSpr[k];
      if (!word || !icon) continue;
      const a = judgeAlpha(age, PLAYFIELD.judgeIn, PLAYFIELD.judgeHold, PLAYFIELD.judgeOut);
      if (a <= 0) continue; // word gone; the label is fading back in
      const xa = laneX(hw, i, wordY);
      const xb = laneX(hw, i + 1, wordY);
      ctx.globalAlpha = a;
      const fit = fitJudgement(word, icon, (xb - xa) * 0.92, bandH * 0.92, TYPE_SCALE.judge, PLAYFIELD.judgeMin, fitOut);
      const dw = fit.sprite.w * fit.scale;
      const dh = fit.sprite.h * fit.scale;
      ctx.drawImage(fit.sprite.canvas, (xa + xb) / 2 - dw / 2, wordY - dh / 2, dw, dh);
    }
    ctx.globalAlpha = 1;
    // The combo number lives in the HUD gutter (ui/play/PlayHud), not on the canvas.

    // Count-in
    if (t < 0) {
      ctx.fillStyle = C.text;
      ctx.font = `700 ${Math.round(Math.min(120, h * 0.34))}px ${FONTS.head}`;
      ctx.globalAlpha = 0.9;
      if (opts.countIn) ctx.fillText(String(countInBeatNumber(t, opts.countIn.beats, opts.countIn.beatSec)), w / 2, h * 0.42);
      ctx.globalAlpha = 1;
    }
    if (paused) {
      ctx.fillStyle = SHADE;
      ctx.fillRect(0, 0, w, h);
    }

    // Progress bar (top edge)
    const prog = Math.max(0, Math.min(1, t / duration));
    ctx.fillStyle = C["panel-2"];
    ctx.fillRect(0, 0, w, PLAYFIELD.progress);
    ctx.fillStyle = C.reward;
    ctx.fillRect(0, 0, w * prog, PLAYFIELD.progress);
    if (loopA >= 0 && loopB > loopA) {
      const xa = Math.round((loopA / duration) * w);
      const xb = Math.round((loopB / duration) * w);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = C["loop-mark"];
      ctx.fillRect(xa, 0, Math.max(2, xb - xa), 3);
      ctx.fillRect(xa, 0, 3, 10);
      ctx.fillRect(xb - 3, 0, 3, 10);
      ctx.globalAlpha = 1;
    }
  }

  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => layout()) : null;
  ro?.observe(canvas);
  layout();
  // Sprites and labels are drawn with the web fonts: rebuild once they are loaded (first open of Play).
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (fonts?.load) {
    void Promise.all([fonts.load(`${TYPE_SCALE.judge}px ${FONTS.head}`), fonts.load(`700 ${PLAYFIELD.labelMax}px ${FONTS.sub}`)])
      .then(() => {
        if (!destroyed) {
          buildLayer();
          buildJudgeSprites();
        }
      })
      .catch(() => {});
  }

  return {
    start(fn) {
      getTime = fn;
      cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(raf);
    },
    judgement(lane, kind) {
      if (lane < 0 || lane >= nLanes) return;
      // A miss gets no flash (nothing was hit): only its grey word with a cross.
      if (kind !== "miss") flash[lane] = 1;
      if (kind === "perfect" || kind === "good") spark(laneX(hw, lane + 0.5, hitY), hitY, laneColor[lane]!);
      if (kind !== "stray") {
        judgeKind[lane] = KIND_INDEX[kind];
        judgeAge[lane] = 0;
      }
    },
    setCombo(c) {
      if (c > 0 && c % 25 === 0) spark(w / 2, h * 0.2, C["spark-hot"]);
    },
    setPaused(p) {
      paused = p;
    },
    setHidden(flags) {
      hidden = flags;
    },
    setLoop(a, b) {
      loopA = a === null || b === undefined ? -1 : a;
      loopB = a === null || b === undefined ? -1 : b;
    },
    setRequired(flags) {
      required = flags;
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      getTime = null;
      layer.width = layer.height = 0;
      bare.width = bare.height = 0;
    },
  };
}
