import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h, render } from "preact";
import { act } from "preact/test-utils";

const store = vi.hoisted(() => ({ getSong: vi.fn(), setOffset: vi.fn(() => Promise.resolve()) }));
vi.mock("../storage/songs", () => ({ songStore: store }));
const KIT = vi.hoisted(() => ({
  id: "k", name: "Test kit",
  pieces: [["kick", 36], ["snare", 38], ["hihat", 42]].map(([id, n], i) => ({ id, x: i / 3, y: 0.5, color: "#fff", shape: "circle", midiNotes: { head: n } })),
}));
vi.mock("../kit", () => ({ kitStore: { ensureDefault: () => Promise.resolve(KIT) } }));

import PrePlay from "./PrePlay";
import { loadPractice, savePractice } from "./play/practice";
import { loadPlayLook } from "../settings/playLook";
import { emptyProgress, recordRun, saveProgress } from "../progress/progress";

const note = (piece: string, timeSec: number) => ({ piece, timeSec, velocity: 100 });
const song = (over: Record<string, unknown> = {}) => ({
  id: "s1", title: "Test song", artist: "Tester", format: "chart", offsetMs: 0, audio: [],
  notesByDifficulty: { easy: [note("kick", 1)], medium: [note("kick", 1), note("snare", 2)] }, ...over,
});

let root: HTMLElement;
beforeEach(() => { localStorage.clear(); location.hash = ""; store.getSong.mockReset(); store.getSong.mockResolvedValue(song()); root = document.createElement("div"); document.body.replaceChildren(root); });
// Preact flushes late effects on a timer (35 ms); let it run before the test environment is torn down.
afterEach(async () => { render(null, root); await new Promise((r) => setTimeout(r, 50)); });

// Two passes: the first flushes the mount effect, the second lets its promises resolve and re-render.
const open = async () => {
  await act(() => { render(h(PrePlay, { songId: "s1" }), root); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};
const btn = (label: string) => [...root.querySelectorAll<HTMLButtonElement>("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").trim() === label);
const click = (label: string) => act(() => { btn(label)!.click(); });
const drawer = () => root.querySelector(".pp-drawer");

describe("Song start", () => {
  it("shows only the main choices until Practice tools is opened", async () => {
    await open();
    expect(drawer()).toBeNull();
    for (const l of ["Start", "50%", "75%", "100%", "Highway", "Flat", "Kit", "Practice tools", "easy", "medium"]) expect(btn(l), l).toBeDefined();
    expect(btn("hard")).toBeUndefined(); // only the difficulties the song has
    expect(root.textContent).toContain("No best yet");
    expect(root.querySelector(".pp-best")!.textContent).toContain("Beginner");
    await click("Practice tools");
    expect(drawer()!.textContent).toContain("Wait mode");
    expect(drawer()!.textContent).toContain("Audio offset");
    await act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(drawer()).toBeNull();
  });

  it("keeps Tab inside the open drawer", async () => {
    await open();
    await click("Practice tools");
    const all = [...drawer()!.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled)")];
    const tab = (shiftKey: boolean) => act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey, cancelable: true })); });
    all.at(-1)!.focus();
    await tab(false);
    expect(document.activeElement).toBe(all[0]);
    await tab(true);
    expect(document.activeElement).toBe(all.at(-1));
  });

  it("starts with the chosen speed, view and difficulty, and remembers them", async () => {
    await open();
    await click("easy");
    await click("75%");
    await click("Flat");
    expect(loadPlayLook().lanes).toBe("flat");
    expect(root.textContent).toContain("Practice run");
    await click("Start");
    expect(location.hash).toContain("d=easy");
    expect(location.hash).toContain("v=lanes");
    expect(location.hash).toContain("r=0.75");
    expect(loadPractice("s1")).toMatchObject({ difficulty: "easy", rate: 0.75 });
    render(null, root);
    await open();
    expect(btn("easy")!.getAttribute("aria-pressed")).toBe("true");
    await click("Kit");
    await click("Start");
    expect(location.hash).toContain("v=kit");
  });

  it("shows the best stars and grade of the chosen difficulty", async () => {
    saveProgress(recordRun(emptyProgress(), { at: 1, songId: "s1", title: "Test song", difficulty: "medium", score: 10, accuracy: 91.4, grade: "A", stars: 2, practice: false }));
    await open();
    expect(root.querySelector(".pp-stars")!.getAttribute("aria-label")).toBe("2 of 3 stars");
    expect(root.textContent).toContain("Best: grade A, 91%");
    await click("easy");
    expect(root.textContent).toContain("No best yet");
  });

  it("keeps the Song start choices when the Play drawer saves its practice settings", () => {
    savePractice("s1", { rate: 1, wait: false, hidden: [], difficulty: "hard", mix: "nodrums" });
    savePractice("s1", { rate: 0.5, wait: true, hidden: [] });
    expect(loadPractice("s1")).toEqual({ rate: 0.5, wait: true, hidden: [], difficulty: "hard", mix: "nodrums" });
  });
});
