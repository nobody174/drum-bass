import type { PieceId } from "../kit/types";
import { PIECE_ORDER } from "../kit/model";
import { DEFAULT_APPROACH_SEC } from "../render/kitGeometry";
import type { PlayParams } from "../ui/play/params";
import type { ContinueTarget } from "./homeModel";

/**
 * First-run journey (redesign screen 2, phase 7): five steps in a full-screen stepper. Pure logic and storage only.
 * Every step can be skipped, Back always works, and Close leaves the journey from any step: it never traps the user.
 */

export type StepId = "connect" | "signal" | "learn" | "calibrate" | "groove";

export interface JourneyStep {
  id: StepId;
  /** Short name for the progress dots. */
  name: string;
  title: string;
  body: string;
}

export const JOURNEY: readonly JourneyStep[] = [
  {
    id: "connect", name: "Connect", title: "Connect your kit",
    body: "Switch the drum module on, then plug the USB cable into the module and the phone.",
  },
  {
    id: "signal", name: "Check", title: "Check the signal",
    body: "Hit any pad. The pad you hit lights up here. No kit? Tap a pad below.",
  },
  {
    id: "learn", name: "Learn pads", title: "Learn your pads",
    body: "Hit each pad when asked, so the app knows which note each pad sends. About two minutes.",
  },
  {
    id: "calibrate", name: "Calibrate", title: "Calibrate the timing",
    body: "Play along with the clicks so the app can measure the delay between your hit and the sound.",
  },
  {
    id: "groove", name: "First groove", title: "Your first groove",
    body: "The demo song at 75% speed with wait mode on: just hi-hat and kick. The song waits for you.",
  },
];

/** New key (storage rules). `done` is set when the journey ends or is closed; `step` resumes an unfinished one. */
export const FIRST_RUN_KEY = "drumbass.firstRun";

export interface FirstRunState {
  done: boolean;
  step: number;
}

export const clampStep = (i: number): number => (Number.isInteger(i) ? Math.min(JOURNEY.length - 1, Math.max(0, i)) : 0);

export function parseFirstRun(raw: string | null): FirstRunState {
  if (!raw) return { done: false, step: 0 };
  try {
    const v = JSON.parse(raw) as Partial<FirstRunState> | null;
    return { done: v?.done === true, step: clampStep(Number(v?.step ?? 0)) };
  } catch {
    return { done: false, step: 0 };
  }
}

export function loadFirstRun(): FirstRunState {
  try {
    return parseFirstRun(localStorage.getItem(FIRST_RUN_KEY));
  } catch {
    return { done: false, step: 0 };
  }
}

export function saveFirstRun(s: FirstRunState): void {
  try {
    localStorage.setItem(FIRST_RUN_KEY, JSON.stringify({ done: s.done, step: clampStep(s.step) }));
  } catch {
    /* blocked storage: the journey simply shows again next time */
  }
}

/** Next step, or null after the last one (the journey is over). */
export const nextStep = (i: number): number | null => (i + 1 < JOURNEY.length ? i + 1 : null);
/** Previous step, or null on the first one. */
export const prevStep = (i: number): number | null => (i > 0 ? i - 1 : null);

/** Home offers the journey as its main action only on a fresh start: not done and no songs yet. */
export function offerJourney(state: FirstRunState, target: ContinueTarget | null): boolean {
  return !state.done && target?.kind === "empty";
}

/** The pieces the first groove keeps; every other piece is hidden (neither shown nor scored). */
export const GROOVE_PIECES: readonly PieceId[] = ["hihat", "kick"];
export const GROOVE_RATE = 0.75;

/** Play parameters for the first groove: easy, 75% speed, wait mode on, hi-hat and kick only, lanes. */
export function grooveParams(): PlayParams {
  return {
    difficulty: "easy",
    mix: "full",
    countIn: 4,
    display: "lanes",
    approach: DEFAULT_APPROACH_SEC,
    rate: GROOVE_RATE,
    wait: true,
    hidden: PIECE_ORDER.filter((p) => !GROOVE_PIECES.includes(p)),
  };
}

/** One-line status for the Connect step (the words carry the meaning, never colour alone). */
export function connectLine(status: string, device: string | null): string {
  if (status === "unsupported") return "This browser has no MIDI. You can still play with the on-screen pads.";
  if (status === "denied") return "MIDI permission was refused. Allow it in the browser settings, or skip for now.";
  if (status === "error") return "MIDI could not start. Check the cable, or skip for now.";
  if (device) return `Kit connected: ${device}`;
  if (status === "ready") return "Waiting for the kit... Check the cable and that the module is on.";
  if (status === "requesting") return "Asking for MIDI permission...";
  return "Tap Connect kit. The browser asks for MIDI permission once.";
}
