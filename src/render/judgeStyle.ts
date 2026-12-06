import type { FlashKind } from "./lanes";

/**
 * Judgement colours and words shared by the lanes and kit renderers.
 * Design rule (redesign 8.1): in Play there is no orange or red UI, because kick is orange and snare is red.
 * MISS is therefore neutral grey and carries a cross shape; it is never red text.
 * Values mirror the --perfect/--good/--ok/--miss tokens; phase 2 moves them to the token module.
 */
export const JUDGE_COLOR: Record<FlashKind, string> = {
  perfect: "#ffe066",
  good: "#7dd87d",
  ok: "#6ab0ff",
  miss: "#b9b6c4",
  stray: "#8d8b94",
};

/** "×" (U+00D7) exists in every font we use, so no fallback glyph is needed for the cross. */
export const JUDGE_TEXT: Record<FlashKind, string> = {
  perfect: "PERFECT",
  good: "GOOD",
  ok: "OK",
  miss: "\u00d7 MISS",
  stray: "",
};
