import type { Phase } from "./phase";

/**
 * What the Play screen does when the real kit connects or drops. Pure so it can be tested.
 *  - "lost": the kit was connected and is gone while a run is playing or paused: pause and show the disconnect card.
 *  - "back": the kit is connected again: the card goes away.
 */
export type KitLinkAction = "none" | "lost" | "back";

export function kitLinkAction(wasConnected: boolean, connected: boolean, phase: Phase): KitLinkAction {
  if (connected) return wasConnected ? "none" : "back";
  if (!wasConnected) return "none";
  return phase === "playing" || phase === "paused" ? "lost" : "none";
}

/** The pad row is for virtual play: it is hidden while a real kit is connected, unless the player asked for it. */
export function padsVisible(kitConnected: boolean, forcePads: boolean): boolean {
  return !kitConnected || forcePads;
}
