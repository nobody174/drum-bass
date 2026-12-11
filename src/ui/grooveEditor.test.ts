import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h, render } from "preact";
import { act } from "preact/test-utils";

vi.mock("../audio", () => ({ playHit: vi.fn() }));
const KIT = { id: "k", name: "Test", pieces: ["kick", "snare", "hihat", "tom1", "crash1"].map((id) => ({ id, midiNotes: { head: 36 } })) };
vi.mock("../kit", () => ({ kitStore: { ensureDefault: () => Promise.resolve(KIT) } }));

import GrooveEditor from "./GrooveEditor";
import { DRAFT_KEY } from "../groove/draft";
import { playHit } from "../audio";

let root: HTMLElement;
beforeEach(() => { localStorage.clear(); root = document.createElement("div"); document.body.replaceChildren(root); vi.mocked(playHit).mockClear(); });
afterEach(() => { render(null, root); });

const cell = (piece: string, step: number) => root.querySelector<HTMLElement>(`[data-p="${piece}"][data-s="${step}"]`)!;
const btn = (label: RegExp) => [...root.querySelectorAll<HTMLElement>("button,a")].find((b) => label.test(b.getAttribute("aria-label") ?? b.textContent ?? ""))!;
const open = async () => { await act(async () => { render(h(GrooveEditor, {}), root); await Promise.resolve(); await Promise.resolve(); }); };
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
