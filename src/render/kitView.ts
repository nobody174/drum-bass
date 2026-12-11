import type { KitPiece } from "../kit/types";
import { countInBeatNumber } from "../game/timeline";
import { JUDGE_COLOR, JUDGE_SHAPE, JUDGE_WORD, type ShownJudgement } from "./judgeStyle";
import { fitLabel, labelCandidates, labelRoom } from "./labelFit";
import { FONTS, PLAYFIELD, TYPE_SCALE, colors, withAlpha } from "../tokens";
import { judgeAlpha, labelCover } from "./highwayGeometry";
import { type Fit, fitJudgement, haloSprite, iconSprite, judgeSprite, type Sprite } from "./sprites";
import type { FlashKind, LaneNotes, PracticeView } from "./lanes";
import {
  DEFAULT_APPROACH_SEC, DEFAULT_RINGS_PER_PIECE, RING_GRACE_SEC, clampApproach, createRingSelection, fitKit, litAmount,
  pieceGeo, rankAlpha, wordRooms, readyPulse, ringAlpha, ringGlow, ringStroke, ringFraction, ringRadius, ringTravel, selectRings, windowEnd, windowStart, type PieceGeo,
} from "./kitGeometry";

/**
 * Canvas 2D "kit view" renderer (SPEC 6.2): the user's own kit preset with shrinking approach
 * rings. It contains NO game logic: it is fed song time, a read-only view of note times / lanes /
 * states and judgement events, exactly like the lanes renderer (src/render/lanes.ts).
 *
 * Cost model (design 8.8): floor and pieces are drawn once per layout into an offscreen layer; per frame only rings,
 * fills and pre-rendered sprites (ring halo, judgement word) are drawn. No blurred shadows, no gradient objects.
 * Judgement words sit centred on their piece with a dark outline (no plate; the label is covered with the label-free
 * layer while a word shows), one per piece, fitted to the
 * piece width (shape only when the word would be under 16 px), so words never overlap each other.
 */

export interface KitViewOptions {
  /** Every piece of the saved preset (all are drawn; pieces without notes are dimmed). */
  pieces: readonly KitPiece[];
  /** Pieces that appear in the song; the lane index of a note refers to this array. */
  lanes: readonly KitPiece[];
  notes: LaneNotes;
  durationSec?: number;
  /** Seconds a ring is visible before its note (0.8..3.0, default 2.2). */
  approachSec?: number;
  /** Nearest pending rings drawn per piece in dense passages. */
  maxRingsPerPiece?: number;
  reducedMotion?: boolean;
  countIn?: { beats: number; beatSec: number };
  /** Px kept free on each side for the HUD gutters (the kit is fitted between them). */
  gutter?: number;
}

/** Same surface as LanesRenderer so Play can swap them live. */
export interface PlayRenderer extends PracticeView {
  start(getTime: () => number): void;
  stop(): void;
  judgement(lane: number, kind: FlashKind, deltaMs?: number): void;
  setCombo(combo: number): void;
  setPaused(paused: boolean): void;
  /** Kit view only: change the ring approach time live. */
  setApproach?(sec: number): void;
  destroy(): void;
}

const SHORT: Record<string, string> = {
  kick: "KICK", snare: "SNR", hihat: "HAT", tom1: "T1", tom2: "T2", tom3: "T3", tom4: "T4",
  crash1: "C1", crash2: "C2", crash3: "C3", ride: "RIDE", splash: "SPL", china: "CHN",
};
const KINDS: FlashKind[] = ["perfect", "good", "ok", "miss", "stray"];
const KIND_COLOR = KINDS.map((k) => JUDGE_COLOR[k]);
const SHOWN: readonly ShownJudgement[] = ["perfect", "good", "ok", "miss"];
const FLASH_SEC = 0.32;
/** Largest ring glow (px) from kitGeometry.ringGlow: the halo sprite is built at this spread. */
const HALO_SPREAD = PLAYFIELD.kitHalo;

function shade(hex: string, amt: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function resolveColor(c: string): string {
  const m = /^var\((--[\w-]+)\)$/.exec(c.trim());
  if (!m) return c;
  try {
    return getComputedStyle(document.documentElement).getPropertyValue(m[1]!).trim() || colors().muted;
  } catch {
    return colors().muted;
  }
}

function ellipsePath(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  c.beginPath();
  c.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
}

function roundRectPath(c: CanvasRenderingContext2D, cx: number, cy: number, hw: number, hh: number): void {
  const x = cx - hw;
  const y = cy - hh;
  const w = hw * 2;
  const h = hh * 2;
  const r = Math.min(w, h) * 0.2;
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function shapePath(c: CanvasRenderingContext2D, pedal: boolean, cx: number, cy: number, rx: number, ry: number): void {
  if (pedal) roundRectPath(c, cx, cy, rx, ry);
  else ellipsePath(c, cx, cy, rx, ry);
}

/** y of a piece's label (and of its judgement word): the hi-hat's lower cymbal carries it. */
function labelY(p: KitPiece, g: PieceGeo): number {
  return g.cy + (p.id === "hihat" ? g.ry * 0.35 : 0);
}

/**
 * Soft top-left highlight on a piece body: translucent ellipses stacked from large to small (no gradient object).
 * Drawn once per layout into the static layer, clipped to the body; `trace` draws the body path, which is the current
 * path again afterwards (so the caller can stroke the outline).
 */
function sheen(c: CanvasRenderingContext2D, color: string, cx: number, cy: number, rx: number, ry: number, trace: () => void): void {
  c.save();
  trace();
  c.clip();
  c.fillStyle = shade(color, 0.3);
  const steps = 6;
  const a = c.globalAlpha;
  for (let k = 0; k < steps; k++) {
    const f = 1 - k / steps;
    c.globalAlpha = a * 0.16;
    c.beginPath();
    c.ellipse(cx - rx * 0.22, cy - ry * 0.25, Math.max(1, rx * 0.95 * f), Math.max(1, ry * 0.95 * f), 0, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
  trace();
}

/** Static piece art (same look as the kit editor stage); drawn once per layout into an offscreen layer. */
function paintPiece(c: CanvasRenderingContext2D, p: KitPiece, g: PieceGeo, color: string, dim: boolean): void {
  c.save();
  c.globalAlpha = dim ? 0.38 : 1;
  const { cx, cy, rx, ry } = g;
  const body = shade(color, -0.35);
  c.fillStyle = body;
  if (p.kind === "pedal") {
    roundRectPath(c, cx, cy, rx, ry);
    c.fill();
    sheen(c, color, cx, cy, rx, ry, () => roundRectPath(c, cx, cy, rx, ry));
    c.strokeStyle = shade(color, 0.5);
    c.lineWidth = 2;
    c.stroke();
    c.beginPath();
    c.moveTo(cx - rx * 0.36, cy + ry * 0.13);
    c.lineTo(cx, cy - ry * 0.13);
    c.lineTo(cx + rx * 0.36, cy + ry * 0.13);
    c.stroke();
  } else if (p.id === "hihat") {
    for (const dy of [ry * 0.35, -ry * 0.2]) {
      c.fillStyle = body;
      ellipsePath(c, cx, cy + dy, rx, ry);
      c.fill();
      sheen(c, color, cx, cy + dy, rx, ry, () => ellipsePath(c, cx, cy + dy, rx, ry));
      c.strokeStyle = shade(color, 0.55);
      c.lineWidth = 2;
      c.stroke();
    }
  } else if (p.kind === "cymbal") {
    ellipsePath(c, cx, cy, rx, ry);
    c.fill();
    sheen(c, color, cx, cy, rx, ry, () => ellipsePath(c, cx, cy, rx, ry));
    c.strokeStyle = shade(color, 0.55);
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = shade(color, -0.3);
    ellipsePath(c, cx, cy, rx * 0.16, ry * 0.2);
    c.fill();
  } else {
    ellipsePath(c, cx, cy, rx, ry);
    c.fill();
    sheen(c, color, cx, cy, rx, ry, () => ellipsePath(c, cx, cy, rx, ry));
    c.strokeStyle = colors()["ring-edge"];
    c.lineWidth = Math.max(3, rx * 0.09);
    c.stroke();
    c.strokeStyle = shade(color, 0.35);
    c.lineWidth = 1.5;
    ellipsePath(c, cx, cy, rx * 0.72, ry * 0.72);
    c.stroke();
  }
  c.restore();
}

/** A piece's label (16 px minimum in Play). Returns the box it covers, so a judgement word can hide it. */
function paintLabel(c: CanvasRenderingContext2D, p: KitPiece, g: PieceGeo, dim: boolean): { x: number; y: number; w: number; h: number } {
  const want = Math.round(Math.max(PLAYFIELD.labelMin, Math.min(PLAYFIELD.labelMax, g.rx * 0.4)));
  const ly = labelY(p, g);
  c.save();
  c.globalAlpha = dim ? 0.38 : 1;
  c.font = `700 ${want}px ${FONTS.sub}`;
  // Inside the piece, never clipped: a small piece gets a smaller label, then its first letter, then none.
  const fit = fitLabel(labelCandidates(SHORT[p.id] ?? p.id.toUpperCase()), (t) => c.measureText(t).width + 3, want, labelRoom(p.kind === "pedal", g.rx));
  if (!fit) {
    c.restore();
    return { x: Math.floor(g.cx), y: Math.floor(ly), w: 0, h: 0 };
  }
  const { text, px } = fit;
  if (px !== want) c.font = `700 ${px}px ${FONTS.sub}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineWidth = 3;
  c.strokeStyle = withAlpha(colors().black, 0.75);
  c.fillStyle = colors().white;
  c.strokeText(text, g.cx, ly);
  c.fillText(text, g.cx, ly);
  const tw = c.measureText(text).width;
  c.restore();
  const bw = Math.ceil(tw + 8);
  const bh = Math.ceil(px * 1.5);
  return { x: Math.floor(g.cx - bw / 2), y: Math.floor(ly - bh / 2), w: bw, h: bh };
}

export function createKitViewRenderer(canvas: HTMLCanvasElement, opts: KitViewOptions): PlayRenderer {
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const C = colors(); // theme colours, read once per renderer
  const SHADE = withAlpha(C.black, 0.55);
  const { lanes, pieces } = opts;
  const nLanes = lanes.length;
  const { times, laneOf, state } = opts.notes;
  let approach = clampApproach(opts.approachSec ?? DEFAULT_APPROACH_SEC);
  const maxPer = Math.max(1, opts.maxRingsPerPiece ?? DEFAULT_RINGS_PER_PIECE);
  const reduced = opts.reducedMotion ?? false;
  const duration = opts.durationSec ?? (times.length ? times[times.length - 1]! + 2 : 1);

  const laneColor = lanes.map((l) => resolveColor(l.color));
  const lanePedal = lanes.map((l) => l.kind === "pedal");
  const laneGeo: PieceGeo[] = lanes.map(() => ({ cx: 0, cy: 0, rx: 1, ry: 1 }));
  const laneTravel = new Float32Array(nLanes);
  const lit = new Float32Array(nLanes);
  const flash = new Float32Array(nLanes);
  const flashKind = new Uint8Array(nLanes);
  const judgeKind = new Int8Array(nLanes).fill(-1); // index into SHOWN, -1 none
  const judgeAge = new Float32Array(nLanes); // ms
  const OUTLINE = withAlpha(C.black, 0.85);
  let haloSpr: (Sprite | null)[] = [];
  let wordSpr: (Sprite | null)[] = [];
  let iconSpr: (Sprite | null)[] = [];
  // Room per piece for its word, shrunk against neighbouring pieces so two words can never overlap.
  let rooms: { w: number; h: number }[] = lanes.map(() => ({ w: 0, h: 0 }));
  const fitOut: Fit = { sprite: undefined as unknown as Sprite, scale: 0 }; // reused per frame, always filled by fitJudgement
  const sel = createRingSelection(nLanes, maxPer);
  const layer = document.createElement("canvas");
  const lctx = layer.getContext("2d")!;
  // The same static layer without labels: copied over a piece's label while its judgement word shows.
  const bare = document.createElement("canvas");
  const bctx = bare.getContext("2d")!;
  const labelBox = lanes.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));

  let w = 0;
  let h = 0;
  let dpr = 1;
  let paused = false;
  let raf = 0;
  let getTime: (() => number) | null = null;
  let last = 0;
  let destroyed = false;
  let stage = { x: 0, y: 0, w: 1, h: 1 };
  let hidden: Uint8Array = new Uint8Array(nLanes);
  let required: Uint8Array | null = null;
  let loopA = -1;
  let loopB = -1;

  function layout(): void {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    layer.width = canvas.width;
    bare.width = canvas.width;
    bare.height = canvas.height;
    layer.height = canvas.height;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // Beside the open Practice drawer the left HUD gutter is hidden: keep only room for the ring halo on that side.
    const besideDrawer = canvas.offsetLeft > 0;
    stage = fitKit(pieces, w, h, { gutter: opts.gutter ?? 0, gutterLeft: besideDrawer ? PLAYFIELD.kitHalo : undefined, top: PLAYFIELD.progress + 4, margin: PLAYFIELD.kitMargin, bottom: PLAYFIELD.kitBottom, maxStretch: PLAYFIELD.kitStretch, minGap: PLAYFIELD.kitGap });
    for (let i = 0; i < nLanes; i++) {
      laneGeo[i] = pieceGeo(lanes[i]!, stage);
      laneTravel[i] = ringTravel(laneGeo[i]!.rx);
    }
    rooms = wordRooms(lanes.map((l, i) => {
      const g = laneGeo[i]!;
      return { cx: g.cx, cy: labelY(l, g), w: g.rx * 2 * 0.95, h: Math.max(g.ry * 2, TYPE_SCALE.judge) };
    }));
    paintStatic();
    buildSprites();
  }

  /** Ring halos (one per piece, its colour and shape at rest size) and judgement words; once per layout. */
  function buildSprites(): void {
    haloSpr = lanes.map((_, i) => {
      const g = laneGeo[i]!;
      const pedal = lanePedal[i]!;
      return haloSprite(g.rx, g.ry, HALO_SPREAD, laneColor[i]!, dpr, (c) => shapePath(c, pedal, 0, 0, g.rx, g.ry));
    });
    wordSpr = SHOWN.map((k) => judgeSprite(JUDGE_SHAPE[k], JUDGE_WORD[k], JUDGE_COLOR[k], OUTLINE, TYPE_SCALE.judge, FONTS.head, dpr));
    iconSpr = SHOWN.map((k) => iconSprite(JUDGE_SHAPE[k], JUDGE_COLOR[k], OUTLINE, TYPE_SCALE.judge, dpr));
  }

  /** Floor + all pieces (dimmed when the song never uses them). Built once per layout, blitted per frame. */
  function paintStatic(): void {
    const c = bctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = C.bg;
    c.fillRect(0, 0, w, h);
    // Floor light: translucent ellipses stacked towards the centre (no gradient object).
    c.fillStyle = C["panel-2"];
    c.globalAlpha = 0.12;
    const fx = w / 2;
    const fy = stage.y + stage.h * 0.55;
    const fr = Math.max(w, stage.w) * 0.6;
    for (let k = 0; k < 8; k++) {
      const f = 1 - k / 9;
      c.beginPath();
      c.ellipse(fx, fy, fr * f, fr * 0.6 * f, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    const used = new Set(lanes.filter((_, i) => !hidden[i]).map((l) => l.id));
    // Unused pieces first so used ones draw on top.
    for (const pass of [false, true]) {
      for (const p of pieces) {
        if (used.has(p.id) !== pass) continue;
        paintPiece(c, p, pieceGeo(p, stage), resolveColor(p.color), !pass);
      }
    }
    // Labels go on top of every piece, in the layer only.
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalAlpha = 1;
    lctx.drawImage(bare, 0, 0);
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const p of pieces) {
      const box = paintLabel(lctx, p, pieceGeo(p, stage), !used.has(p.id));
      const li = lanes.findIndex((l) => l.id === p.id);
      if (li >= 0) labelBox[li] = box;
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

    // A piece showing a judgement word: its label is covered by the label-free layer, fully until the word has gone,
    // then it fades back (labelCover), so the label and the word never show together.
    const coverMs = PLAYFIELD.judgeHold + PLAYFIELD.judgeOut + PLAYFIELD.labelBack;
    for (let li = 0; li < nLanes; li++) {
      if (judgeKind[li]! < 0 || judgeAge[li]! >= coverMs) continue;
      const b = labelBox[li]!;
      if (b.w <= 0) continue;
      ctx.globalAlpha = labelCover(judgeAge[li]!, PLAYFIELD.judgeHold, PLAYFIELD.judgeOut, PLAYFIELD.labelBack);
      ctx.drawImage(bare, b.x * dpr, b.y * dpr, b.w * dpr, b.h * dpr, b.x, b.y, b.w, b.h);
    }
    ctx.globalAlpha = 1;

    // Active window: binary search, then nearest-N per piece.
    const from = windowStart(times, t);
    const to = windowEnd(times, t, approach);
    selectRings(laneOf, state, from, to, maxPer, sel);
    lit.fill(0);

    ctx.lineCap = "round";
    for (let s = 0; s < sel.count; s++) {
      const i = sel.idx[s]!;
      const li = laneOf[i]!;
      if (hidden[li]) continue;
      const g = laneGeo[li]!;
      const nt = times[i]!;
      if (state[i] === 2) {
        const a = 1 - (t - nt) / RING_GRACE_SEC;
        if (a <= 0) continue;
        ctx.globalAlpha = a * 0.5;
        ctx.strokeStyle = C.muted;
        ctx.lineWidth = 2;
        shapePath(ctx, lanePedal[li]!, g.cx, g.cy, g.rx, g.ry);
        ctx.stroke();
        continue;
      }
      const rank = sel.rank[s]!;
      const frac = ringFraction(t, nt, approach);
      const k = ringRadius(t, nt, approach, g.rx, laneTravel[li]!) / g.rx;
      if (rank === 0) {
        const l = litAmount(t, nt);
        if (l > lit[li]!) lit[li] = l;
      }
      const ringA = ringAlpha(frac) * rankAlpha(rank);
      const glow = reduced ? 0 : ringGlow(frac, rank);
      const halo = haloSpr[li];
      if (glow > 0 && halo) {
        // Pre-rendered halo scaled with the ring; its strength follows the old blur amount.
        ctx.globalAlpha = ringA * Math.min(1, glow / HALO_SPREAD);
        ctx.drawImage(halo.canvas, g.cx - (halo.w * k) / 2, g.cy - (halo.h * k) / 2, halo.w * k, halo.h * k);
      }
      ctx.globalAlpha = ringA;
      ctx.strokeStyle = laneColor[li]!;
      ctx.lineWidth = ringStroke(frac, rank);
      shapePath(ctx, lanePedal[li]!, g.cx, g.cy, g.rx * k, g.ry * k);
      ctx.stroke();
      if (rank === 0) {
        const rp = readyPulse(t, nt);
        if (rp > 0.01) {
          // "Get ready": the piece rim pulses softly just before its note.
          ctx.globalAlpha = rp * 0.7;
          ctx.lineWidth = 3 + 3 * rp;
          shapePath(ctx, lanePedal[li]!, g.cx, g.cy, g.rx, g.ry);
          ctx.stroke();
        }
      }
      if (frac < 0.06 && rank === 0) {
        // Crossing the edge: crisp white line so the hit moment is obvious.
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = C.white;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Lit pieces and hit flashes (shape fills, no gradients).
    for (let li = 0; li < nLanes; li++) {
      const g = laneGeo[li]!;
      const l = lit[li]!;
      const f = flash[li]!;
      if (l > 0.01) {
        ctx.globalAlpha = l * 0.4;
        ctx.fillStyle = laneColor[li]!;
        shapePath(ctx, lanePedal[li]!, g.cx, g.cy, g.rx, g.ry);
        ctx.fill();
        ctx.globalAlpha = 0.35 + 0.65 * l;
        ctx.strokeStyle = laneColor[li]!;
        ctx.lineWidth = 3 + 4 * l;
        ctx.stroke();
      }
      if (f > 0.01) {
        const col = KIND_COLOR[flashKind[li]!]!;
        ctx.globalAlpha = f * 0.55;
        ctx.fillStyle = col;
        shapePath(ctx, lanePedal[li]!, g.cx, g.cy, g.rx, g.ry);
        ctx.fill();
        if (!reduced) {
          const grow = 1 + (1 - f) * 0.15; // stays inside PLAYFIELD.kitGap of the neighbours
          ctx.globalAlpha = f * 0.8;
          ctx.strokeStyle = col;
          ctx.lineWidth = 3;
          shapePath(ctx, lanePedal[li]!, g.cx, g.cy, g.rx * grow, g.ry * grow);
          ctx.stroke();
        }
        flash[li] = Math.max(0, f - dt / FLASH_SEC);
      }
    }
    ctx.globalAlpha = 1;

    // Wait mode: pulsing ring on every piece the player has to hit now.
    if (required) {
      const ph = reduced ? 0 : (now % 700) / 700;
      for (let li = 0; li < nLanes; li++) {
        if (!required[li] || hidden[li]) continue;
        const g = laneGeo[li]!;
        ctx.strokeStyle = C.white;
        ctx.fillStyle = laneColor[li]!;
        ctx.globalAlpha = 0.28;
        shapePath(ctx, lanePedal[li]!, g.cx, g.cy, g.rx, g.ry);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 4;
        ctx.stroke();
        const grow = 1.08 + ph * 0.5;
        ctx.globalAlpha = reduced ? 0.6 : 1 - ph;
        ctx.lineWidth = 3;
        ctx.strokeStyle = laneColor[li]!;
        shapePath(ctx, lanePedal[li]!, g.cx, g.cy, g.rx * grow, g.ry * grow);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Judgement words: one per piece, centred on it in place of its label (sprites: opacity only).
    const lifeMs = coverMs;
    for (let li = 0; li < nLanes; li++) {
      const k = judgeKind[li]!;
      if (k < 0) continue;
      const age = judgeAge[li]!;
      judgeAge[li] = age + dt * 1000;
      if (age >= lifeMs || hidden[li]) {
        judgeKind[li] = -1;
        continue;
      }
      const wa = judgeAlpha(age, PLAYFIELD.judgeIn, PLAYFIELD.judgeHold, PLAYFIELD.judgeOut);
      const word = wordSpr[k];
      const icon = iconSpr[k];
      if (!word || !icon || wa <= 0) continue;
      const g = laneGeo[li]!;
      const room = rooms[li]!;
      const fit = fitJudgement(word, icon, room.w, room.h, TYPE_SCALE.judge, PLAYFIELD.judgeMin, fitOut);
      if (fit.scale <= 0) continue;
      const dw = fit.sprite.w * fit.scale;
      const dh = fit.sprite.h * fit.scale;
      ctx.globalAlpha = wa;
      ctx.drawImage(fit.sprite.canvas, g.cx - dw / 2, labelY(lanes[li]!, g) - dh / 2, dw, dh);
    }
    ctx.globalAlpha = 1;

    // The combo number lives in the HUD gutter (ui/play/PlayHud), not on the canvas.

    if (t < 0 && opts.countIn) {
      ctx.fillStyle = C.text;
      ctx.font = `700 ${Math.round(Math.min(120, h * 0.34))}px ${FONTS.head}`;
      ctx.globalAlpha = 0.9;
      ctx.fillText(String(countInBeatNumber(t, opts.countIn.beats, opts.countIn.beatSec)), w / 2, stage.y + stage.h * 0.45);
      ctx.globalAlpha = 1;
    }
    if (paused) {
      ctx.fillStyle = SHADE;
      ctx.fillRect(0, 0, w, h);
    }

    const prog = Math.max(0, Math.min(1, t / duration));
    ctx.fillStyle = C["panel-2"];
    ctx.fillRect(0, 0, w, 4);
    ctx.fillStyle = C.reward;
    ctx.fillRect(0, 0, w * prog, 4);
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
  // Web fonts load lazily: repaint the labels once they are available.
  void document.fonts?.ready.then(() => {
    if (!destroyed) layout();
  });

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
      if (kind !== "miss") {
        flash[lane] = 1;
        flashKind[lane] = KINDS.indexOf(kind);
      }
      if (kind !== "stray") {
        judgeKind[lane] = SHOWN.indexOf(kind);
        judgeAge[lane] = 0;
      }
    },
    setCombo() {
      /* the combo number is drawn by the HUD (DOM), not here */
    },
    setPaused(p) {
      paused = p;
    },
    setHidden(flags) {
      hidden = flags;
      paintStatic(); // dims the hidden pieces; rare (user toggle), not per frame
    },
    setLoop(a, b) {
      loopA = a === null || b === undefined ? -1 : a;
      loopB = a === null || b === undefined ? -1 : b;
    },
    setRequired(flags) {
      required = flags;
    },
    setApproach(sec) {
      approach = clampApproach(sec);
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
