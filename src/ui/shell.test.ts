import { describe, expect, it, beforeEach } from "vitest";
import { h, render } from "preact";
import { HomeView } from "./HomeView";
import { NAV_ITEMS, NavRail } from "../components/NavRail";
import { NAV_IDS } from "../routes";

let root: HTMLElement;
beforeEach(() => { root = document.createElement("div"); document.body.replaceChildren(root); });

const chipOff = { state: "disconnected", label: "Kit: not connected" } as const;
const chipOn = { state: "connected", label: "Kit: connected" } as const;

describe("NavRail", () => {
  it("shows exactly the five nav items, in order, matching the routes", () => {
    expect(NAV_ITEMS.map((i) => i.id)).toEqual([...NAV_IDS]);
    render(h(NavRail, { current: "kit" }), root);
    const links = [...root.querySelectorAll("a")];
    expect(links.map((a) => a.textContent)).toEqual(["Home", "Songs", "Progress", "Kit", "Settings"]);
    expect(links.map((a) => a.getAttribute("aria-current"))).toEqual([null, null, null, "page", null]);
    expect(links.every((a) => a.querySelector("svg"))).toBe(true);
  });
  it("has no developer tool in it", () => {
    render(h(NavRail, { current: "home" }), root);
    expect(root.textContent).not.toMatch(/pads|monitor|components/i);
  });
});

describe("HomeView", () => {
  it("shows the empty state with one primary action to Songs", () => {
    render(h(HomeView, { target: { kind: "empty" }, kit: chipOff }), root);
    expect(root.querySelector("h1")!.textContent).toBe("Let's get you playing");
    expect(root.querySelectorAll(".home-hero .ds-btn-primary")).toHaveLength(1);
    expect(root.querySelector(".home-hero .ds-btn-primary")!.getAttribute("href")).toBe("#/library");
  });
  it("shows Continue with the song and a Play link", () => {
    render(h(HomeView, { target: { kind: "song", resumed: true, song: { id: "a b", title: "Song", artist: "Band", addedAt: 1 } }, kit: chipOn }), root);
    expect(root.querySelector(".home-eyebrow")!.textContent).toBe("Continue");
    expect(root.querySelector("h1")!.textContent).toBe("Song");
    const play = root.querySelector(".home-hero .ds-btn-primary")!;
    expect(play.textContent).toBe("Play");
    expect(play.getAttribute("href")).toBe("#/song/a%20b");
  });
  it("labels a not-resumed song as newest", () => {
    render(h(HomeView, { target: { kind: "song", resumed: false, song: { id: "a", title: "S", artist: "", addedAt: 1 } }, kit: chipOff }), root);
    expect(root.querySelector(".home-eyebrow")!.textContent).toBe("Newest song");
    expect(root.querySelector(".home-sub")).toBeNull();
  });
  it("kit chip is a link to Kit and says the state in words", () => {
    render(h(HomeView, { target: { kind: "empty" }, kit: chipOn }), root);
    const chip = root.querySelector(".ds-status")!;
    expect(chip.textContent).toBe("Kit: connected");
    expect(chip.getAttribute("href")).toBe("#/kit");
    expect(chip.classList.contains("ds-status-on")).toBe(true);
  });
  it("a fresh start offers the first-run journey as the one primary action", () => {
    render(h(HomeView, { target: { kind: "empty" }, kit: chipOff, setup: true }), root);
    const cta = root.querySelectorAll(".home-hero .ds-btn-primary");
    expect(cta).toHaveLength(1);
    expect(cta[0]!.getAttribute("href")).toBe("#/start");
    expect(cta[0]!.textContent).toBe("Start setup");
    // Songs stays one tap away, so the journey is never forced.
    expect([...root.querySelectorAll(".home-side a")].some((a) => a.getAttribute("href") === "#/library")).toBe(true);
  });
  it("has exactly one hero", () => {
    render(h(HomeView, { target: { kind: "empty" }, kit: chipOff }), root);
    expect(root.querySelectorAll(".home-hero")).toHaveLength(1);
  });
});
