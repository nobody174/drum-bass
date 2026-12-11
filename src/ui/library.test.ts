import { beforeEach, describe, expect, it, vi } from "vitest";
import { h, render } from "preact";

const store = vi.hoisted(() => ({
  songs: [] as { id: string; title: string; artist: string; difficulties: string[]; addedAt: number; bestByDifficulty?: Record<string, number> }[],
  deleted: [] as string[],
}));
vi.mock("../storage/songs", () => ({
  songStore: {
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
    expect([...card.querySelectorAll(".ds-badge")].map((b) => b.textContent)).toEqual(["easy", "expert", "Best grade A"]);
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
