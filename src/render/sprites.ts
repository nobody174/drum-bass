import type { JudgeShape } from "./judgeStyle";

/**
 * Pre-rendered sprites for the playfield. Everything here runs ONCE per layout or font load, never per frame:
 * per frame a renderer only calls drawImage with a transform and an opacity (design 8.8).
 * No blurred shadows and no gradient objects: the soft glow is a stack of translucent discs drawn once.
 */
export interface Sprite {
  canvas: HTMLCanvasElement;
  /** Size in CSS px (the backing canvas is dpr times larger). */
  w: number;
  h: number;
}

function surface(wCss: number, hCss: number, dpr: number): { s: Sprite; g: CanvasRenderingContext2D } | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(wCss * dpr));
  canvas.height = Math.max(1, Math.ceil(hCss * dpr));
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { s: { canvas, w: wCss, h: hCss }, g };
}

/** Path of a judgement shape centred on (cx, cy), `size` = full width. */
export function shapePath(g: CanvasRenderingContext2D, shape: JudgeShape, cx: number, cy: number, size: number): void {
  const r = size / 2;
  g.beginPath();
  if (shape === "star") {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.45 : r;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
  } else if (shape === "dot") {
    g.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
  } else if (shape === "tick") {
    g.moveTo(cx - r * 0.8, cy);
    g.lineTo(cx - r * 0.2, cy + r * 0.6);
    g.lineTo(cx + r * 0.85, cy - r * 0.65);
  } else {
    g.moveTo(cx - r * 0.65, cy - r * 0.65);
    g.lineTo(cx + r * 0.65, cy + r * 0.65);
    g.moveTo(cx + r * 0.65, cy - r * 0.65);
    g.lineTo(cx - r * 0.65, cy + r * 0.65);
  }
}

/** Filled shapes (star, dot) are filled; stroked shapes (tick, cross) are drawn as thick lines. */
const FILLED: Record<JudgeShape, boolean> = { star: true, dot: true, tick: false, cross: false };

/**
 * A note head: lane colour with a dark outline (readable on any lane) and a light rim. `kind` "cymbal" is a diamond,
 * anything else a circle; kick bars are plain rectangles and are not sprites.
 */
export function noteSprite(kind: "cymbal" | "drum", radius: number, fill: string, outline: string, rim: string, dpr: number): Sprite | null {
  // A canvas that is not laid out yet gives tiny lanes: keep every radius positive (arc() throws on a negative one).
  const r = Math.max(4, radius);
  const pad = 3;
  const size = 2 * (r + pad);
  const sf = surface(size, size, dpr);
  if (!sf) return null;
  const { s, g } = sf;
  const c = size / 2;
  g.beginPath();
  if (kind === "cymbal") {
    g.moveTo(c, c - r);
    g.lineTo(c + r, c);
    g.lineTo(c, c + r);
    g.lineTo(c - r, c);
    g.closePath();
  } else g.arc(c, c, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  g.lineJoin = "round";
  g.lineWidth = 2.5;
  g.strokeStyle = outline;
  g.stroke();
  // Light rim just inside the outline.
  g.beginPath();
  if (kind === "cymbal") {
    const q = r - 3;
    g.moveTo(c, c - q);
    g.lineTo(c + q, c);
    g.lineTo(c, c + q);
    g.lineTo(c - q, c);
    g.closePath();
  } else g.arc(c, c, r - 3, 0, Math.PI * 2);
  g.globalAlpha = 0.5;
  g.lineWidth = 1.5;
  g.strokeStyle = rim;
  g.stroke();
  return s;
}

/** Soft round glow in one colour: translucent discs stacked from the outside in (no gradient object, no blur). */
export function glowSprite(glowRadius: number, color: string, dpr: number, steps = 12): Sprite | null {
  const radius = Math.max(4, glowRadius);
  const size = radius * 2;
  const sf = surface(size, size, dpr);
  if (!sf) return null;
  const { s, g } = sf;
  g.fillStyle = color;
  g.globalAlpha = 0.9 / steps;
  for (let k = 0; k < steps; k++) {
    g.beginPath();
    g.arc(radius, radius, radius * (1 - k / steps), 0, Math.PI * 2);
    g.fill();
  }
  return s;
}

/** Layout of a judgement sprite: icon, gap and word widths for a font size and a measured word width. */
export function judgeLayout(fontPx: number, wordW: number): { icon: number; gap: number; pad: number; w: number; h: number } {
  const icon = Math.round(fontPx * 0.62);
  const gap = Math.round(fontPx * 0.16);
  const pad = 4;
  return { icon, gap, pad, w: pad * 2 + icon + gap + wordW, h: Math.round(fontPx * 1.15) + pad * 2 };
}

/** A judgement word with its shape, dark outline baked in. Drawn per frame with drawImage, scale and opacity only. */
export function judgeSprite(shape: JudgeShape, word: string, color: string, outline: string, fontPx: number, font: string, dpr: number): Sprite | null {
  const probe = surface(1, 1, 1);
  if (!probe) return null;
  probe.g.font = `${fontPx}px ${font}`;
  const wordW = Math.ceil(probe.g.measureText(word).width);
  const L = judgeLayout(fontPx, wordW);
  const sf = surface(L.w, L.h, dpr);
  if (!sf) return null;
  const { s, g } = sf;
  const cy = L.h / 2;
  const ix = L.pad + L.icon / 2;
  g.lineJoin = "round";
  g.lineCap = "round";
  // Outline first (thick, dark), then the colour on top.
  shapePath(g, shape, ix, cy, L.icon);
  g.strokeStyle = outline;
  g.lineWidth = FILLED[shape] ? 5 : 9;
  g.stroke();
  shapePath(g, shape, ix, cy, L.icon);
  if (FILLED[shape]) {
    g.fillStyle = color;
    g.fill();
  } else {
    g.strokeStyle = color;
    g.lineWidth = 4;
    g.stroke();
  }
  g.font = `${fontPx}px ${font}`;
  g.textAlign = "left";
  g.textBaseline = "middle";
  const tx = L.pad + L.icon + L.gap;
  g.lineWidth = 5;
  g.strokeStyle = outline;
  g.strokeText(word, tx, cy + 1);
  g.fillStyle = color;
  g.fillText(word, tx, cy + 1);
  return s;
}
