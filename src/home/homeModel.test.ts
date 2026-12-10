import { beforeEach, describe, expect, it } from "vitest";
import { LAST_SONG_KEY, kitChip, loadLastSongId, pickContinue, rememberSong } from "./homeModel";

const song = (id: string, addedAt: number) => ({ id, title: `T${id}`, artist: "A", addedAt });
const input = (id: string, state = "connected") => ({ id, name: id, manufacturer: "", state });

describe("pickContinue", () => {
  it("is empty without songs", () => {
    expect(pickContinue([], null)).toEqual({ kind: "empty" });
    expect(pickContinue([], "x")).toEqual({ kind: "empty" });
  });
  it("resumes the last opened song when it still exists", () => {
    const r = pickContinue([song("a", 1), song("b", 2)], "a");
    expect(r).toMatchObject({ kind: "song", resumed: true, song: { id: "a" } });
  });
  it("falls back to the newest song when the last one is gone or unknown", () => {
    expect(pickContinue([song("a", 1), song("b", 2)], "zzz")).toMatchObject({ resumed: false, song: { id: "b" } });
    expect(pickContinue([song("a", 1), song("b", 2)], null)).toMatchObject({ resumed: false, song: { id: "b" } });
  });
});

describe("kitChip", () => {
  it("says connected only for a live input", () => {
    expect(kitChip("ready", [input("k")], "k")).toEqual({ state: "connected", label: "Kit: connected" });
    expect(kitChip("ready", [input("k")], null).state).toBe("connected");
  });
  it("says not connected for every other state", () => {
    for (const s of ["idle", "requesting", "denied", "error"] as const) expect(kitChip(s, [], null).state).toBe("disconnected");
    expect(kitChip("ready", [], null).label).toBe("Kit: not connected");
    expect(kitChip("ready", [input("k", "disconnected")], "k").state).toBe("disconnected");
  });
  it("names the unsupported case", () => {
    expect(kitChip("unsupported", [], null).label).toBe("MIDI not supported");
  });
});

describe("last song memory", () => {
  beforeEach(() => localStorage.clear());
  it("uses a new drumbass. key and round-trips", () => {
    expect(LAST_SONG_KEY.startsWith("drumbass.")).toBe(true);
    expect(loadLastSongId()).toBeNull();
    rememberSong("abc");
    expect(loadLastSongId()).toBe("abc");
  });
});
