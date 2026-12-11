import { describe, expect, it } from "vitest";
import { DEFAULT_ROUTE, NAV_IDS, navIdFor, routeIdFor } from "./routes";

describe("routes", () => {
  it("opens on Home, never on a developer screen", () => {
    expect(DEFAULT_ROUTE).toBe("home");
    expect(routeIdFor("")).toBe("home");
    expect(routeIdFor("nonsense")).toBe("home");
  });
  it("keeps every classic route reachable by hash", () => {
    for (const id of ["library", "kit", "pads", "monitor", "settings"]) expect(routeIdFor(id)).toBe(id);
  });
  it("has five nav items and none of them is a developer tool", () => {
    expect(NAV_IDS).toHaveLength(5);
    expect(NAV_IDS).not.toContain("pads");
    expect(NAV_IDS).not.toContain("monitor");
  });
  it("highlights Kit for the tools and Songs for the song screens", () => {
    expect(navIdFor("pads")).toBe("kit");
    expect(navIdFor("monitor")).toBe("kit");
    expect(navIdFor("song")).toBe("library");
    expect(navIdFor("play")).toBe("library");
    expect(navIdFor("home")).toBe("home");
  });
  it("serves the hidden component gallery at #/dev, outside the nav", () => {
    expect(routeIdFor("dev")).toBe("dev");
    expect(routeIdFor("start")).toBe("start");
    expect(navIdFor("start")).toBe("home");
    expect(NAV_IDS).not.toContain("dev");
    expect(navIdFor("dev")).toBe("settings");
  });
  it("serves the groove editor under Songs, outside the nav", () => {
    expect(routeIdFor("groove")).toBe("groove");
    expect(navIdFor("groove")).toBe("library");
    expect(NAV_IDS).not.toContain("groove");
  });
  it("every nav item is a real route", () => {
    for (const id of NAV_IDS) expect(routeIdFor(id)).toBe(id);
  });
});
