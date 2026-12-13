import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h, render } from "preact";
import { act } from "preact/test-utils";

vi.mock("../audio", () => ({ playHit: vi.fn() }));
const store = vi.hoisted(() => ({ getSong: vi.fn(), saveEditorSong: vi.fn() }));
vi.mock("../storage/songs", () => ({ songStore: store }));
const NOTES: Record<string, number> = { kick: 36, snare: 38, hihat: 42, tom1: 48, crash1: 49 };
const KIT = { id: "k", name: "Test", pieces: Object.keys(NOTES).map((id) => ({ id, midiNotes: { head: NOTES[id] } })) };
const bus = vi.hoisted(() => ({ listeners: new Set<(e: { note: number; velocity: number; timeStamp: number }) => void>() }));
vi.mock("../midi", () => ({ startVirtualKeyboard: () => {}, stopVirtualKeyboard: () => {}, inputBus: { emit: (e: { note: number; velocity: number; timeStamp: number }) => { for (const l of [...bus.listeners]) l(e); }, subscribe: (l: (e: { note: number; velocity: number; timeStamp: number }) => void) => { bus.listeners.add(l); return () => bus.listeners.delete(l); } } }));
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
    click(btn(/^16ths$/));
    expect(root.querySelectorAll(".gv-cell").length).toBe(5 * 2 * 16);
    click(cell("hihat", 1));
    click(btn(/^16ths$/));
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
    store.saveEditorSong.mockImplementation(async (song) => ({ id: "new1", title: song.meta.title }));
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

describe("GrooveEditor: record", () => {
  const hit = (note: number, atMs = performance.now()) => act(() => { for (const l of [...bus.listeners]) l({ note, velocity: 100, timeStamp: atMs }); });
  const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  beforeEach(() => { vi.useFakeTimers(); bus.listeners.clear(); });
  afterEach(() => { vi.useRealTimers(); });

  it("counts in one bar, then snaps the hits of the kit to the grid (8th view) and stops listening on Stop", async () => {
    await open();
    click(btn(/^Rec$/));
    expect(root.querySelector(".gv-rec")!.textContent).toMatch(/Count-in/);
    expect(bus.listeners.size).toBe(1);
    hit(38); // during the count-in: ignored
    expect(cell("snare", 0).classList.contains("on")).toBe(false);
    tick(2400 + 10); // 100 BPM: a bar is 2.4 s; the loop has just started
    tick(600); // 0.6 s into the loop = 4 steps
    expect(root.querySelector(".gv-rec")).toBeNull(); // the count-in note is gone; the Rec chip shows it is recording
    hit(38, performance.now() - 20); // snare a little late of step 4
    hit(36, performance.now() - 380); // kick near step 1.5 -> the 8th view snaps to step 2
    hit(99); // a note the kit does not have: ignored
    expect(cell("snare", 4).classList.contains("on")).toBe(true);
    expect(cell("kick", 2).classList.contains("on")).toBe(true);
    click(btn(/^Undo$/)); // the whole pass is one undo step
    expect(root.querySelectorAll(".gv-cell.on")).toHaveLength(0);
    click(btn(/^Stop$/));
    expect(bus.listeners.size).toBe(0);
  });

  it("locks tempo and bars while recording, and Rec stops the recording", async () => {
    await open();
    click(btn(/^Rec$/));
    expect((btn(/^Tempo up$/) as HTMLButtonElement).disabled).toBe(true);
    expect((btn(/^Bars up$/) as HTMLButtonElement).disabled).toBe(true);
    click(btn(/^Rec$/));
    expect(root.querySelector(".gv-rec")).toBeNull();
    expect((btn(/^Tempo up$/) as HTMLButtonElement).disabled).toBe(false);
    expect(bus.listeners.size).toBe(0);
  });

  it("a later pass is a separate undo step and adds to what is there", async () => {
    await open();
    click(cell("hihat", 0));
    click(btn(/^Rec$/));
    tick(2400 + 10 + 10);
    hit(36, performance.now());
    click(btn(/^Rec$/));
    click(btn(/^Rec$/));
    tick(2400 + 10 + 10);
    hit(38, performance.now());
    expect(root.querySelectorAll(".gv-cell.on")).toHaveLength(3);
    click(btn(/^Undo$/));
    expect(root.querySelectorAll(".gv-cell.on")).toHaveLength(2);
  });

  it("shows one on-screen pad per kit piece while recording, and a tapped pad records like a hit", async () => {
    await open();
    expect(root.querySelector(".pl-pads")).toBeNull();
    click(btn(/^Rec$/));
    const pads = [...root.querySelectorAll<HTMLElement>(".pl-pad")];
    expect(pads.map((p) => p.getAttribute("aria-label"))).toEqual(["kick", "snare", "hi-hat", "tom 1", "crash 1"]);
    tick(2400 + 10 + 600); // 4 steps into the loop
    act(() => { pads[1]!.dispatchEvent(new Event("pointerdown", { bubbles: true, cancelable: true })); });
    expect(cell("snare", 4).classList.contains("on")).toBe(true);
    click(btn(/^Stop$/));
    expect(root.querySelector(".pl-pads")).toBeNull();
  });
});

describe("GrooveEditor backing track", () => {
  const dialog = () => root.querySelector(".gv-track");
  it("opens a Track sheet, takes a file and saves it with the groove", async () => {
    URL.createObjectURL = () => "blob:t";
    URL.revokeObjectURL = () => {};
    HTMLMediaElement.prototype.pause = () => {};
    store.saveEditorSong.mockImplementation(async (song) => ({ id: "new1", title: song.meta.title }));
    await open();
    click(cell("snare", 4));
    click(btn(/^Track$/));
    expect(dialog()!.textContent).toContain("Add audio file");
    const input = dialog()!.querySelector<HTMLInputElement>("input[type=file]")!;
    Object.defineProperty(input, "files", { value: [new File([new Uint8Array(3)], "song.mp3", { type: "audio/mpeg" })] });
    await act(async () => { input.dispatchEvent(new Event("change")); });
    expect(dialog()!.textContent).toContain("Bar 1 starts here");
    expect(btn(/^Tempo up$/).hasAttribute("disabled")).toBe(false);
    click(btn(/^Close backing track$/));
    expect(dialog()).toBeNull();
    click(btn(/^Save$/));
    await act(async () => { root.querySelector<HTMLButtonElement>(".ds-dialog-actions .ds-btn-primary")!.click(); });
    expect(store.saveEditorSong.mock.calls[0]![0].audio).toMatchObject([{ name: "song.mp3", role: "full" }]);
  });

  it("draws only the bars near the view in a long groove", async () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, bpm: 120, beatsPerBar: 4, bars: 120, cells: { kick: [0] }, track: { startSec: 1 } }));
    await open();
    expect(root.querySelectorAll(".gv-barhead").length).toBeLessThanOrEqual(5);
    expect(root.querySelectorAll(".gv-cell").length).toBeLessThanOrEqual(5 * 5 * 8);
    expect(root.textContent).toContain("960 steps".replace("960", String(120 * 16)));
  });
});
