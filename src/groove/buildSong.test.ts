import { describe, expect, it } from "vitest";
import { songTempo } from "../game/timeline";
import { createDefaultPreset } from "../kit/model";
import { remapToKit } from "../chart/remap";
import { EDITOR_ARTIST, EDITOR_DIFFICULTY, GrooveError, TITLE_MAX, buildEditorSong, isEditorSong } from "./buildSong";
import { gridToNotes, grooveLengthSec, notesToGrid, type GrooveGrid } from "./grid";

const beat = (bpm = 100): GrooveGrid => ({ bpm, beatsPerBar: 4, bars: 2, cells: { kick: [0, 8, 16, 24], snare: [4, 12, 20, 28], hihat: Array.from({ length: 16 }, (_, i) => i * 2) } });

describe("buildEditorSong", () => {
  it("builds an audio-free editor song with one difficulty and the tempo in meta", () => {
    const s = buildEditorSong({ title: "  My   first beat ", grid: beat(100) });
    expect(s.format).toBe("editor");
    expect(isEditorSong(s)).toBe(true);
    expect(s.audio).toEqual([]);
    expect(s.warnings).toEqual([]);
    expect(Object.keys(s.notesByDifficulty)).toEqual([EDITOR_DIFFICULTY]);
    expect(s.meta).toMatchObject({ title: "My first beat", artist: EDITOR_ARTIST, delayMs: 0, startBpm: 100, beatsPerBar: 4, tempoMap: [{ timeSec: 0, bpm: 100 }] });
    expect(s.meta.lengthSec).toBeCloseTo(grooveLengthSec(beat(100)), 12);
    expect(s.notesByDifficulty[EDITOR_DIFFICULTY]).toEqual(gridToNotes(beat(100)));
  });
  it("gives Play the tempo it needs for the count-in and the click track", () => {
    const s = buildEditorSong({ title: "Beat", grid: beat(90) });
    const t = songTempo(s.meta, s.notesByDifficulty[EDITOR_DIFFICULTY]!);
    expect(t).toEqual({ points: [{ timeSec: 0, bpm: 90 }], startBpm: 90, beatsPerBar: 4 });
  });
  it("can be read back into the same grid for editing", () => {
    const g = beat(133);
    const s = buildEditorSong({ title: "Beat", grid: g });
    const { grid, dropped } = notesToGrid(s.notesByDifficulty[EDITOR_DIFFICULTY]!, s.meta);
    expect(dropped).toBe(0);
    expect(grid.bpm).toBe(133);
    expect(grid.bars).toBe(2);
    expect(grid.cells.kick).toEqual(g.cells.kick);
    expect(grid.cells.hihat).toEqual(g.cells.hihat);
  });
  it("refuses an empty name, a long name and an invalid grid, with sentences for the player", () => {
    expect(() => buildEditorSong({ title: "   ", grid: beat() })).toThrow(GrooveError);
    try {
      buildEditorSong({ title: "x".repeat(TITLE_MAX + 1), grid: { ...beat(), bpm: 5 } });
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(GrooveError);
      expect((e as GrooveError).problems.join(" ")).toMatch(/too long/);
      expect((e as GrooveError).problems.join(" ")).toMatch(/Tempo/);
    }
    expect(() => buildEditorSong({ title: "Empty", grid: { bpm: 100, beatsPerBar: 4, bars: 1, cells: {} } })).toThrow(/at least one note/);
  });
});

describe("a groove on another kit", () => {
  it("notes are stored by piece, so a kit without tom 3 plays them on tom 2 (nothing is lost or corrupted)", () => {
    const g: GrooveGrid = { bpm: 100, beatsPerBar: 4, bars: 1, cells: { tom3: [0, 4], kick: [0] } };
    const s = buildEditorSong({ title: "Toms", grid: g });
    const notes = s.notesByDifficulty[EDITOR_DIFFICULTY]!;
    const base = createDefaultPreset();
    const kit = { ...base, pieces: base.pieces.filter((p) => p.id !== "tom3") };
    const r = remapToKit(notes, kit);
    expect(r.notes).toHaveLength(notes.length);
    expect(r.notes.filter((n) => n.piece === "tom2")).toHaveLength(2);
    expect(notes.filter((n) => n.piece === "tom3")).toHaveLength(2); // the saved chart is unchanged
  });
});
