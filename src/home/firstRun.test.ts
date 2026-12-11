import { describe, expect, it } from "vitest";
import { parseHidden, hiddenToParam } from "../ui/play/practice";
import { playHref } from "../ui/play/params";
import {
  GROOVE_PIECES, GROOVE_RATE, JOURNEY, clampStep, connectLine, grooveParams, nextStep, offerJourney, parseFirstRun, prevStep,
} from "./firstRun";

describe("first-run journey", () => {
  it("has the five planned steps in order", () => {
    expect(JOURNEY.map((s) => s.id)).toEqual(["connect", "signal", "learn", "calibrate", "groove"]);
    for (const s of JOURNEY) {
      expect(s.title.length).toBeGreaterThan(3);
      expect(s.body.length).toBeLessThan(140);
    }
  });

  it("never traps: Back works from every step but the first, Next ends after the last", () => {
    expect(prevStep(0)).toBeNull();
    for (let i = 1; i < JOURNEY.length; i++) expect(prevStep(i)).toBe(i - 1);
    for (let i = 0; i < JOURNEY.length - 1; i++) expect(nextStep(i)).toBe(i + 1);
    expect(nextStep(JOURNEY.length - 1)).toBeNull();
  });

  it("reads stored state defensively", () => {
    expect(parseFirstRun(null)).toEqual({ done: false, step: 0 });
    expect(parseFirstRun("not json")).toEqual({ done: false, step: 0 });
    expect(parseFirstRun('{"done":true,"step":3}')).toEqual({ done: true, step: 3 });
    expect(parseFirstRun('{"done":"yes","step":99}')).toEqual({ done: false, step: JOURNEY.length - 1 });
    expect(clampStep(-2)).toBe(0);
    expect(clampStep(1.5)).toBe(0);
  });

  it("Home offers it only on a fresh start (not done, no songs)", () => {
    expect(offerJourney({ done: false, step: 0 }, { kind: "empty" })).toBe(true);
    expect(offerJourney({ done: true, step: 0 }, { kind: "empty" })).toBe(false);
    const song = { id: "a", title: "A", artist: "", addedAt: 1 };
    expect(offerJourney({ done: false, step: 2 }, { kind: "song", song, resumed: false })).toBe(false);
    expect(offerJourney({ done: false, step: 0 }, null)).toBe(false);
  });

  it("first groove: 75% speed, wait mode, only hi-hat and kick played", () => {
    const p = grooveParams();
    expect(p.rate).toBe(GROOVE_RATE);
    expect(p.rate).toBe(0.75);
    expect(p.wait).toBe(true);
    for (const keep of GROOVE_PIECES) expect(p.hidden).not.toContain(keep);
    expect(p.hidden).toContain("snare");
    expect(p.hidden).toContain("crash1");
    // Survives the trip through the play link.
    const q = new URLSearchParams(playHref("demo", p).split("?")[1]);
    expect(q.get("r")).toBe("0.75");
    expect(q.get("w")).toBe("1");
    expect(parseHidden(q.get("h"))).toEqual(parseHidden(hiddenToParam(p.hidden)));
  });

  it("connect line says what is going on in words", () => {
    expect(connectLine("ready", "Alesis Nitro Max")).toBe("Kit connected: Alesis Nitro Max");
    expect(connectLine("ready", null)).toMatch(/Waiting for the kit/);
    expect(connectLine("unsupported", null)).toMatch(/on-screen pads/);
    expect(connectLine("denied", null)).toMatch(/skip/);
    expect(connectLine("idle", null)).toMatch(/Connect kit/);
  });
});
