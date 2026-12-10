import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PLAY_LOOK, PLAY_LOOK_KEY, loadPlayLook, parsePlayLook, savePlayLook, subscribePlayLook } from "./playLook";

describe("play look setting", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to the highway with effects on", () => {
    expect(DEFAULT_PLAY_LOOK).toEqual({ lanes: "highway", reducedEffects: false });
    expect(loadPlayLook()).toEqual(DEFAULT_PLAY_LOOK);
  });

  it("uses a new drumbass. key and never a classic one", () => {
    expect(PLAY_LOOK_KEY.startsWith("drumbass.")).toBe(true);
    savePlayLook({ lanes: "flat" });
    expect(Object.keys(localStorage).filter((k) => k.startsWith("drum-bass."))).toEqual([]);
    expect(JSON.parse(localStorage.getItem(PLAY_LOOK_KEY)!)).toEqual({ lanes: "flat", reducedEffects: false });
  });

  it("keeps the other field when one changes and notifies listeners", () => {
    const seen: unknown[] = [];
    const off = subscribePlayLook((l) => seen.push(l));
    savePlayLook({ lanes: "flat" });
    savePlayLook({ reducedEffects: true });
    off();
    savePlayLook({ lanes: "highway" });
    expect(seen).toEqual([{ lanes: "flat", reducedEffects: false }, { lanes: "flat", reducedEffects: true }]);
    expect(loadPlayLook()).toEqual({ lanes: "highway", reducedEffects: true });
  });

  it("ignores broken or unknown stored values", () => {
    expect(parsePlayLook("not json")).toEqual(DEFAULT_PLAY_LOOK);
    expect(parsePlayLook("null")).toEqual(DEFAULT_PLAY_LOOK);
    expect(parsePlayLook(JSON.stringify({ lanes: "3d", reducedEffects: "yes" }))).toEqual(DEFAULT_PLAY_LOOK);
  });
});
