/**
 * Piece labels must fit inside their piece (never clipped by the body or its rim). Pure helpers shared by the kit
 * view and the kit editor stage.
 */

/** Smallest label size (px) when a label has to shrink to fit a small piece. */
export const LABEL_FIT_MIN = 10;

/**
 * Width (px) a label may use inside a piece. Pedal: its box (half-width `hw`) minus the rim and a little air on each
 * side. Round pieces: the ellipse's chord near the centre, minus the rim.
 */
export function labelRoom(pedal: boolean, hw: number): number {
  if (pedal) return Math.max(0, 2 * hw - 2 * Math.max(4, hw * 0.16));
  return Math.max(0, 2 * hw * 0.8);
}

/**
 * Font size for a label: `preferred`, or smaller so the text fits `room` (text width scales linearly with the size;
 * `widthAtPreferred` is the measured width at `preferred`). Never below `min`.
 */
export function fitLabelSize(preferred: number, widthAtPreferred: number, room: number, min = LABEL_FIT_MIN): number {
  if (widthAtPreferred <= room || widthAtPreferred <= 0) return preferred;
  return Math.max(min, Math.floor((preferred * room) / widthAtPreferred));
}

/**
 * The first candidate label that fits `room` at `min` px or more, with its size; null when none fits (then no label is
 * drawn: colour and shape still identify the piece). `widthAt` measures a text at `preferred` px.
 */
export function fitLabel(
  candidates: readonly string[],
  widthAt: (text: string) => number,
  preferred: number,
  room: number,
  min = LABEL_FIT_MIN,
): { text: string; px: number } | null {
  for (const text of candidates) {
    const w = widthAt(text);
    const px = fitLabelSize(preferred, w, room, min);
    if ((w * px) / preferred <= room) return { text, px };
  }
  return null;
}

/** Label candidates, longest first: the label, then its first letter (KICK, K). */
export const labelCandidates = (text: string): string[] => (text.length > 1 ? [text, text[0]!] : [text]);
