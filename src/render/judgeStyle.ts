import type { FlashKind } from "./lanes";
import { JUDGE_TOKENS } from "../tokens/tokens";

/**
 * Judgement colours and words shared by the lanes and kit renderers.
 * Design rule (redesign 8.1): in Play there is no orange or red UI, because kick is orange and snare is red.
 * MISS is therefore neutral grey and carries a cross shape; it is never red text.
 * The values come from the token module (JUDGE_TOKENS), the same source as the --perfect/--good/--ok/--miss CSS variables.
 */
export const JUDGE_COLOR: Record<FlashKind, string> = { ...JUDGE_TOKENS };

export type JudgeShape = "star" | "tick" | "dot" | "cross";
export type ShownJudgement = Exclude<FlashKind, "stray">;

/** Never colour alone (design 8.7): every judgement word carries a shape. PERFECT star, GOOD tick, OK dot, MISS cross. */
export const JUDGE_SHAPE: Record<ShownJudgement, JudgeShape> = { perfect: "star", good: "tick", ok: "dot", miss: "cross" };

/** Bare words for renderers that draw the shape themselves (the highway). */
export const JUDGE_WORD: Record<ShownJudgement, string> = { perfect: "PERFECT", good: "GOOD", ok: "OK", miss: "MISS" };

/**
 * Text with the cross in it, for renderers that draw words only (kit view, until it gets sprites).
 * "×" (U+00D7) exists in every font we use, so no fallback glyph is needed for the cross.
 */
export const JUDGE_TEXT: Record<FlashKind, string> = {
  perfect: "PERFECT",
  good: "GOOD",
  ok: "OK",
  miss: "\u00d7 MISS",
  stray: "",
};
