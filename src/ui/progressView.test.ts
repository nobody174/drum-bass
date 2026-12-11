import { beforeEach, describe, expect, it, vi } from "vitest";
import { h, render } from "preact";
import { ProgressView } from "./ProgressView";
import { bestRows, emptyProgress, recordRun, type RunRecord } from "../progress/progress";

let root: HTMLElement;
beforeEach(() => { root = document.createElement("div"); document.body.replaceChildren(root); });

const at = (day: string) => { const [y, m, d] = day.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d, 18).getTime(); };
const run = (p: Partial<RunRecord>): RunRecord => ({ at: at("2026-12-10"), songId: "s1", title: "Demo", difficulty: "easy", score: 1000, accuracy: 80, grade: "B", stars: 2, practice: false, ...p });

describe("ProgressView", () => {
  it("empty: a friendly card with one Play the demo song button, no placeholder text", () => {
    const onPlayDemo = vi.fn();
    render(h(ProgressView, { data: emptyProgress(), songs: [], songIds: new Set<string>(), today: "2026-12-10", onPlayDemo }), root);
    expect(root.textContent).toMatch(/No runs yet/);
    expect(root.textContent).not.toMatch(/will show up here\./); // the old placeholder sentence
    const btn = root.querySelector(".ds-btn-primary") as HTMLButtonElement;
    expect(btn.textContent).toBe("Play the demo song");
    btn.click();
    expect(onPlayDemo).toHaveBeenCalledOnce();
  });

  it("a song best without recorded runs (saved before Progress) shows the empty state, not zeros", () => {
    const songs = bestRows([{ id: "s1", title: "Demo", bestByDifficulty: { easy: 13150 } }], emptyProgress());
    expect(songs).toHaveLength(1); // the score is there...
    render(h(ProgressView, { data: emptyProgress(), songs, songIds: new Set(["s1"]), today: "2026-12-10", onPlayDemo: () => {} }), root);
    expect(root.textContent).toMatch(/No runs yet/); // ...but without grade and stars it is not a best row
    expect(root.querySelector(".pg-best-row")).toBeNull();
    expect(root.textContent).not.toMatch(/Days in a row/i);
  });

  it("hides a best row that has no grade (only rows with grade and stars show)", () => {
    const data = recordRun(emptyProgress(), run({ difficulty: "expert", grade: "C", stars: 1 }));
    const songs = bestRows([{ id: "s1", title: "Demo", bestByDifficulty: { easy: 900, expert: 3000 } }], data);
    render(h(ProgressView, { data, songs, songIds: new Set(["s1"]), today: "2026-12-10", onPlayDemo: () => {} }), root);
    const rows = [...root.querySelectorAll(".pg-best-row")];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.textContent).toMatch(/Expert.*3,000.*C/);
  });

  it("shows the streak row, total stars, the last 5 runs and the bests", () => {
    let data = emptyProgress();
    for (const [i, day] of ["2026-12-06", "2026-12-08", "2026-12-09", "2026-12-10"].entries()) data = recordRun(data, run({ at: at(day) + i, title: `Run ${i}` }));
    data = recordRun(data, run({ at: at("2026-12-10") + 10, title: "Practice pass", practice: true, grade: null, stars: 1 }));
    data = recordRun(data, run({ at: at("2026-12-10") + 20, title: "Latest", stars: 3, grade: "A", accuracy: 93 }));
    const songs = bestRows([{ id: "s1", title: "Demo", bestByDifficulty: { easy: 5000 } }], data);
    render(h(ProgressView, { data, songs, songIds: new Set(["s1"]), today: "2026-12-10", onPlayDemo: () => {} }), root);
    expect(root.querySelector(".pg-streak b")!.textContent).toBe("3"); // 8, 9, 10 in a row
    expect(root.querySelectorAll(".pg-week li")).toHaveLength(7);
    expect(root.querySelectorAll(".pg-week li.on")).toHaveLength(4);
    expect(root.querySelector(".pg-totals b")!.textContent).toBe("3"); // best on Demo easy: 3 stars
    const runs = [...root.querySelectorAll(".pg-run")];
    expect(runs).toHaveLength(5);
    expect(runs[0]!.textContent).toMatch(/Latest.*Today.*Easy.*93%.*A/);
    expect(runs[1]!.textContent).toMatch(/Practice pass.*Practice/);
    expect(root.querySelector(".pg-best .pg-link")!.getAttribute("href")).toBe("#/song/s1");
    expect(root.querySelector(".pg-best-row")!.textContent).toMatch(/Easy.*5,000.*A/);
  });
});
