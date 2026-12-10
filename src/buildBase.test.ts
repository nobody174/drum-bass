import { describe, expect, it } from "vitest";
import { DEFAULT_BASE, resolveBase } from "./buildBase";

describe("resolveBase", () => {
  it("defaults to the classic base", () => {
    expect(resolveBase(undefined)).toBe(DEFAULT_BASE);
    expect(resolveBase("  ")).toBe(DEFAULT_BASE);
  });
  it("accepts a preview path and adds the trailing slash", () => {
    expect(resolveBase("/drum-bass/redesign")).toBe("/drum-bass/redesign/");
    expect(resolveBase("/drum-bass/redesign/")).toBe("/drum-bass/redesign/");
  });
  it("rejects values that are not absolute paths", () => {
    expect(() => resolveBase("https://example.com/")).toThrow();
    expect(() => resolveBase("drum-bass/")).toThrow();
  });
});

import { buildIdentity } from "./buildBase";

describe("buildIdentity", () => {
  it("keeps the classic names and icons for the classic base", () => {
    expect(buildIdentity(DEFAULT_BASE)).toEqual({ isPreview: false, name: "Drum Bass", shortName: "DrumBass", iconPrefix: "" });
  });
  it("names the preview differently and uses its own icon set", () => {
    const id = buildIdentity("/drum-bass/redesign/");
    expect(id.isPreview).toBe(true);
    expect(id.name).toBe("Drum Bass Preview");
    expect(id.shortName).toBe("DB Preview");
    expect(id.iconPrefix).toBe("preview-");
  });
});
