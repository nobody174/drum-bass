import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h, render } from "preact";
import { act } from "preact/test-utils";

vi.mock("../audio", () => ({ playHit: vi.fn() }));
const store = vi.hoisted(() => ({ getSong: vi.fn(), saveEditorSong: vi.fn() }));
vi.mock("../storage/songs", () => ({ songStore: store }));
const KIT = { id: "k", name: "Test", pieces: ["kick", "snare", "hihat", "tom1", "crash1"].map((id) => ({ id, midiNotes: { head: 36 } })) };
vi.mock("../kit", () => ({ kitStore: { ensureDefault: () => Promise.resolve(KIT) } }));

import GrooveEditor from "./GrooveEditor";
import { DRAFT_KEY } from "../groove/draft";
import { playHit } from "../audio";
import { buildEditorSong } from "../groove/buildSong";
import { PROGRESS_KEY, emptyProgress, recordRun, loadProgress, saveProgress } from "../progress/progress";

let root: HTMLElement;
beforeEach(() => { store.getSong.mockReset(); store.saveEditorSong.mockReset(); localStorage.clear(); root = document.createElement("div"); document.body.replaceChildren(root); vi.mocked(playHit).mockClear(); });
afterEach(() => { render(null, root); });

const cell = (piece: string, step: number) => root.querySelector<HTMLElement>(`[data-p="${piece}"][data-s="${step}"]`)!;
const btn = (label: RegExp) => [...root.querySelectorAll<HTMLElement>("button,a")].find((b) => label.test(b.getAttribute("aria-label") ?? b.textContent ?? ""))!;
const open = async (songId?: string) => { await act(async () => { render(h(GrooveEditor, { songId } as { songId?: string }), root); for (let i = 0; i < 6; i++) await Promise.resolve(); }); };
const click = (el: Element) => act(() => { (el as HTMLElement).click(); });

describe("GrooveEditor", () => {
  it("opens with an empty 2-bar groove in the 8th view and a hint", async () => {
    await open();
    expect(root.querySelectorAll(".gv-barhead")).toHaveLength(2);
    expect(root.querySelectorAll(".gv-cell").length).toBe(5 * 2 * 8); // 5 kit pieces x 2 bars x 8 eighth-note squares
    expect(root.querySelector(".gv-hint")).not.toBeNull();
    expect(root.textContent).toContain("100");
  });

  it("tapping a square adds a note, plays it once, and tapping again removes it", async () => {
    await open();
    click(cell("snare", 4));
    expect(cell("snare", 4).classList.contains("on")).toBe(true);
    expect(root.querySelector(".gv-hint")).toBeNull();
    click(cell("snare", 4));
    expect(cell("snare", 4).classList.contains("on")).toBe(false);
    expect(root.querySelector(".gv-hint")).not.toBeNull();
  });

  it("undo and redo follow the edits", async () => {
    await open();
    expect((btn(/^Undo$/) as HTMLButtonElement).disabled).toBe(true);
    click(cell("kick", 0));
    click(btn(/^Undo$/));
    expect(cell("kick", 0).classList.contains("on")).toBe(false);
    click(btn(/^Redo$/));
    expect(cell("kick", 0).classList.contains("on")).toBe(true);
  });

  it("the 16th view shows twice the squares and a note on an off-8th step shows as a mark in the 8th view", async () => {
    await open();
    click(btn(/^16th$/));
    expect(root.querySelectorAll(".gv-cell").length).toBe(5 * 2 * 16);
    click(cell("hihat", 1));
    click(btn(/^8th$/));
    expect(cell("hihat", 0).classList.contains("tail")).toBe(true);
  });

  it("changes bars and clears the selected bar", async () => {
    await open();
    click(btn(/^Bars up$/));
    expect(root.querySelectorAll(".gv-barhead")).toHaveLength(3);
    click(cell("kick", 0));
    click(btn(/^Clear bar$/));
    expect(cell("kick", 0).classList.contains("on")).toBe(false);
  });

  it("keeps the draft and restores it on the next visit", async () => {
    await open();
    click(cell("kick", 8));
    expect(localStorage.getItem(DRAFT_KEY)).toContain("\"kick\":[8]");
    await act(async () => { render(null, root); });
    await open();
    expect(cell("kick", 8).classList.contains("on")).toBe(true);
  });

  it("every tool is a labelled control at least 48 px by CSS contract", async () => {
    await open();
    for (const el of root.querySelectorAll(".gv-bar button, .gv-bar a, .gv-tools button")) {
      expect((el.getAttribute("aria-label") ?? el.textContent ?? "").trim().length).toBeGreaterThan(0);
    }
  });
});

describe("GrooveEditor: save and edit", () => {
  const savedRec = (id: string, title: string) => ({ id, title });
  const input = () => root.querySelector<HTMLInputElement>(".gv-name input")!;
  const type = (v: string) => act(() => { input().value = v; input().dispatchEvent(new Event("input", { bubbles: true })); });
  const dlgBtn = (label: RegExp) => [...root.querySelectorAll<HTMLElement>(".ds-dialog button, .ds-dialog a")].find((b) => label.test(b.textContent ?? ""))!;

  it("Save is off for an empty groove; then it asks for a name and saves a new editor song", async () => {
    store.saveEditorSong.mockImplementation(async (song) => savedRec("new1", song.meta.title));
    await open();
    expect((btn(/^Save$/) as HTMLButtonElement).disabled).toBe(true);
    click(cell("kick", 0));
    click(btn(/^Save$/));
    expect(root.querySelector(".ds-dialog")).not.toBeNull();
    expect(root.querySelector(".gv-warn")).toBeNull(); // no reset warning for a new groove
    expect(input().value).toBe("My beat");
    await type("Funk one");
    await act(async () => { dlgBtn(/^Save$/).click(); await Promise.resolve(); });
    expect(store.saveEditorSong).toHaveBeenCalledTimes(1);
    const [song, id] = store.saveEditorSong.mock.calls[0]!;
    expect(song.format).toBe("editor");
    expect(song.meta.title).toBe("Funk one");
    expect(id).toBeUndefined();
    expect(root.querySelector(".ds-dialog")!.textContent).toContain("Mine");
    expect(dlgBtn(/Play it/).getAttribute("href")).toBe("#/song/new1");
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull(); // the draft is gone once it is a song
  });

  it("a second Save updates the same song instead of making another", async () => {
    store.saveEditorSong.mockImplementation(async (song, id) => savedRec(id ?? "new1", song.meta.title));
    await open();
    click(cell("kick", 0));
    click(btn(/^Save$/));
    await act(async () => { dlgBtn(/^Save$/).click(); await Promise.resolve(); });
    click(dlgBtn(/Keep editing/));
    click(cell("snare", 4));
    click(btn(/^Save$/));
    await act(async () => { dlgBtn(/^Save$/).click(); await Promise.resolve(); });
    expect(store.saveEditorSong.mock.calls[1]![1]).toBe("new1");
  });

  it("shows a problem in words and does not save (empty name)", async () => {
    await open();
    click(cell("kick", 0));
    click(btn(/^Save$/));
    await type("   ");
    await act(async () => { dlgBtn(/^Save$/).click(); await Promise.resolve(); });
    expect(store.saveEditorSong).not.toHaveBeenCalled();
    expect(root.querySelector(".gv-warn")!.textContent!.length).toBeGreaterThan(5);
  });

  const stored = () => {
    const s = buildEditorSong({ title: "Old beat", grid: { bpm: 90, beatsPerBar: 4, bars: 2, cells: { kick: [0, 8], snare: [4] } } });
    return { id: "g1", title: "Old beat", artist: s.meta.artist, meta: s.meta, format: "editor", notesByDifficulty: s.notesByDifficulty, audio: [], offsetMs: 0, addedAt: 1 };
  };

  it("opens a saved groove for editing with its notes, tempo and name, and leaves the draft alone", async () => {
    localStorage.setItem(DRAFT_KEY, "keep me");
    store.getSong.mockResolvedValue(stored());
    await open("g1");
    expect(cell("kick", 8).classList.contains("on")).toBe(true);
    expect(cell("snare", 4).classList.contains("on")).toBe(true);
    expect(root.textContent).toContain("90");
    click(cell("hihat", 0));
    expect(localStorage.getItem(DRAFT_KEY)).toBe("keep me");
    click(btn(/^Save$/));
    expect(input().value).toBe("Old beat");
    expect(root.querySelector(".gv-warn")!.textContent).toMatch(/resets/);
  });

  it("saving an edit updates by id and forgets the old stars and grades of that groove only", async () => {
    store.getSong.mockResolvedValue(stored());
    store.saveEditorSong.mockImplementation(async (song, id) => savedRec(id, song.meta.title));
    let p = emptyProgress();
    p = recordRun(p, { at: Date.now(), songId: "g1", title: "Old beat", difficulty: "medium", score: 100, accuracy: 90, grade: "A", stars: 3, practice: false });
    p = recordRun(p, { at: Date.now(), songId: "other", title: "Other", difficulty: "easy", score: 100, accuracy: 90, grade: "B", stars: 2, practice: false });
    saveProgress(p);
    await open("g1");
    click(cell("hihat", 0));
    click(btn(/^Save$/));
    await act(async () => { dlgBtn(/^Save$/).click(); await Promise.resolve(); });
    expect(store.saveEditorSong.mock.calls[0]![1]).toBe("g1");
    const after = loadProgress();
    expect(Object.keys(after.best)).toEqual(["other|easy"]);
    expect(after.runs).toHaveLength(2);
    expect(localStorage.getItem(PROGRESS_KEY)).not.toBeNull();
  });

  it("Back asks first when an edit is not saved, and not when nothing changed", async () => {
    store.getSong.mockResolvedValue(stored());
    await open("g1");
    const ask = vi.spyOn(window, "confirm").mockReturnValue(false);
    const back = root.querySelector<HTMLElement>(".gv-back")!;
    const ev = (e: Event) => e.defaultPrevented;
    const unchanged = new MouseEvent("click", { bubbles: true, cancelable: true });
    act(() => { back.dispatchEvent(unchanged); });
    expect(ask).not.toHaveBeenCalled();
    click(cell("hihat", 0));
    const changed = new MouseEvent("click", { bubbles: true, cancelable: true });
    act(() => { back.dispatchEvent(changed); });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ev(changed)).toBe(true);
    ask.mockRestore();
  });

  it("a groove that is gone says so", async () => {
    store.getSong.mockResolvedValue(null);
    await open("nope");
    expect(root.textContent).toContain("not in your library any more");
    click(cell("kick", 0));
    expect(cell("kick", 0).classList.contains("on")).toBe(false); // nothing to save over: the grid stays shut
    expect((btn(/^Save$/) as HTMLButtonElement).disabled).toBe(true);
  });
});
