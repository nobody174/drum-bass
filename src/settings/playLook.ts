/**
 * How the playfield looks: Highway (light perspective, default) or Flat lanes, and "Reduced effects" (no glow, no
 * sparks). Stored under a NEW key with the "drumbass." prefix (docs/reviews/storage-rules.md); classic never reads it.
 * The OS "reduce motion" switch is separate and is followed automatically.
 */
export type LanesStyle = "highway" | "flat";

export interface PlayLook {
  lanes: LanesStyle;
  reducedEffects: boolean;
}

export const PLAY_LOOK_KEY = "drumbass.playLook";
export const DEFAULT_PLAY_LOOK: PlayLook = { lanes: "highway", reducedEffects: false };

export function parsePlayLook(raw: string | null): PlayLook {
  if (!raw) return { ...DEFAULT_PLAY_LOOK };
  try {
    const o = JSON.parse(raw) as Partial<PlayLook> | null;
    return {
      lanes: o?.lanes === "flat" ? "flat" : "highway",
      reducedEffects: o?.reducedEffects === true,
    };
  } catch {
    return { ...DEFAULT_PLAY_LOOK };
  }
}

type Listener = (l: PlayLook) => void;
const listeners = new Set<Listener>();

export function loadPlayLook(): PlayLook {
  try {
    return parsePlayLook(localStorage.getItem(PLAY_LOOK_KEY));
  } catch {
    return { ...DEFAULT_PLAY_LOOK };
  }
}

/** Saves a change and tells every listener (Settings and the Play drawer stay in step). */
export function savePlayLook(patch: Partial<PlayLook>): PlayLook {
  const next = parsePlayLook(JSON.stringify({ ...loadPlayLook(), ...patch }));
  try {
    localStorage.setItem(PLAY_LOOK_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable: applies to this session only */
  }
  listeners.forEach((fn) => fn(next));
  return next;
}

export function subscribePlayLook(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
