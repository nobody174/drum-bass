import { beforeEach, describe, expect, it, vi } from "vitest";
import { h, render } from "preact";

const store = vi.hoisted(() => ({
  songs: [] as { id: string; title: string; artist: string; difficulties: string[]; addedAt: number; bestByDifficulty?: Record<string, number> }[],
  deleted: [] as string[],
}));
vi.mock("../storage/songs", () => ({
  songStore: {
    getChart: async (id: string) => ({
      // s1 and "slow": a plain beat; "fast": sixteenth notes.
      expert: Array.from({ length: 64 }, (_, i) => ({ piece: "hihat", timeSec: i * (id === "fast" ? 0.125 : 0.3), velocity: 100 })),
    }),
    listSongs: async () => store.songs,
    deleteSong: async (id: string) => { store.deleted.push(id); store.songs = store.songs.filter((s) => s.id !== id); },
    findDuplicate: async () => null,
    saveImported: async () => ({ id: "n", title: "N", artist: "" }),
  },
  displayBest: (s: { bestByDifficulty?: Record<string, number> }) => {
    const e = Object.entries(s.bestByDifficulty ?? {});
    return e.length ? { score: e[e.length - 1]![1], difficulty: e[e.length - 1]![0] } : null;
  },
  requestPersistentStorageOnce: async () => {},
}));
vi.mock("../home/demoSong", () => ({ demoExists: async () => true, loadDemoFiles: async () => [] }));

import Library from "./Library";
import { PROGRESS_KEY, emptyProgress, recordRun } from "../progress/progress";

let root: HTMLElement;
const flush = () => new Promise((r) => setTimeout(r, 0));
/** Waits until the song list has rendered (the store is read asynchronously). */
const loaded = async () => { for (let i = 0; i < 50 && !root.querySelector(".lib-song, .lib-empty"); i++) await new Promise((r) => setTimeout(r, 5)); };
beforeEach(() => {
  root = document.createElement("div");
  document.body.replaceChildren(root);
  store.deleted = [];
  store.songs = [{ id: "s1", title: "Demo Rock", artist: "Band", difficulties: ["easy", "expert"], addedAt: 1, bestByDifficulty: { expert: 4200 } }];
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(recordRun(emptyProgress(), {
    at: Date.now(), songId: "s1", title: "Demo Rock", difficulty: "expert", score: 4200, accuracy: 91, grade: "A", stars: 3, practice: false,
  })));
});

describe("Songs screen (Block F)", () => {
  it("shows one Add songs button; the import choices only open from it", async () => {
    render(h(Library, {}), root);
    await loaded();
    expect(root.querySelector("input[type=file]")).toBeNull();
    const add = [...root.querySelectorAll("button")].find((b) => b.textContent === "Add songs")!;
    expect(add.getAttribute("aria-expanded")).toBe("false");
    add.click();
    await flush();
    expect(add.getAttribute("aria-expanded")).toBe("true");
    const inputs = root.querySelectorAll("#lib-add input[type=file]");
    expect(inputs).toHaveLength(2);
    expect(inputs[0]!.hasAttribute("webkitdirectory")).toBe(true); // folder import unchanged
    expect(inputs[1]!.getAttribute("accept")).toBe(".zip,.mid,.midi,.chart,.ini,.ogg,.opus,.mp3,.wav,.m4a,audio/*");
    expect(root.textContent).toMatch(/Import demo song/);
  });

  it("each card shows its difficulty tags and the best grade", async () => {
    render(h(Library, {}), root);
    await loaded();
    const card = root.querySelector(".lib-song")!;
    for (let i = 0; i < 50 && !card.querySelector(".ds-badge-info"); i++) await new Promise((r) => setTimeout(r, 5)); // the tier arrives after the list
    expect([...card.querySelectorAll(".ds-badge")].map((b) => b.textContent)).toEqual(["Beginner", "easy", "expert", "Best grade A"]);
  });

  it("Delete is a small secondary button and always asks first", async () => {
    render(h(Library, {}), root);
    await loaded();
    const del = root.querySelector(".lib-del") as HTMLButtonElement;
    expect(del.classList.contains("ds-btn-danger")).toBe(false);
    del.click();
    await flush();
    expect(store.deleted).toEqual([]);
    expect(root.textContent).toMatch(/Delete this song\?/);
    const keep = [...root.querySelectorAll("button")].find((b) => b.textContent === "Keep")!;
    expect(document.activeElement).toBe(keep); // focus follows the question, not lost to <body>
    keep.click();
    await flush();
    expect(store.deleted).toEqual([]);
    expect(document.activeElement).toBe(root.querySelector(".lib-del")); // and goes back to the row's Delete
    (root.querySelector(".lib-del") as HTMLButtonElement).click();
    await flush();
    [...root.querySelectorAll("button")].find((b) => b.textContent === "Delete" && b.classList.contains("ds-btn-danger"))!.click();
    await flush(); await flush();
    expect(store.deleted).toEqual(["s1"]);
  });
});

describe("Songs tiers, search and sort", () => {
  const three = () => {
    store.songs = [
      { id: "s1", title: "Demo Rock", artist: "Band", difficulties: ["expert"], addedAt: 1 },
      { id: "slow", title: "Autumn", artist: "Other", difficulties: ["expert"], addedAt: 3 },
      { id: "fast", title: "Zoom", artist: "Band", difficulties: ["expert"], addedAt: 2 },
    ];
  };
  const titles = () => [...root.querySelectorAll(".lib-title")].map((e) => e.textContent);
  const chip = (label: string) => [...root.querySelectorAll<HTMLButtonElement>(".lib-tools button")].find((b) => b.textContent === label)!;
  const show = async () => {
    render(h(Library, {}), root);
    await loaded();
    for (let i = 0; i < 50 && root.querySelectorAll(".lib-meta .ds-badge-info").length < 3; i++) await new Promise((r) => setTimeout(r, 5));
    await new Promise((r) => setTimeout(r, 20));
  };

  it("badges each song with its tier and filters by it", async () => {
    three();
    await show();
    expect([...root.querySelectorAll(".lib-meta")].map((m) => m.querySelector(".ds-badge-info")!.textContent)).toEqual(["Beginner", "Hard", "Beginner"]);
    chip("Hard").click();
    await flush();
    expect(titles()).toEqual(["Zoom"]);
    chip("Hard").click();
    await flush();
    expect(titles()).toEqual(["Autumn", "Zoom", "Demo Rock"]);
    chip("Intermediate").click();
    await flush();
    expect(root.textContent).toContain("No song matches");
  });

  it("searches title and artist, and sorts A-Z", async () => {
    three();
    await show();
    const input = root.querySelector<HTMLInputElement>(".lib-search")!;
    input.value = "band";
    input.dispatchEvent(new Event("input"));
    await flush();
    expect(titles()).toEqual(["Zoom", "Demo Rock"]);
    chip("A-Z").click();
    await flush();
    expect(titles()).toEqual(["Demo Rock", "Zoom"]);
  });
});
