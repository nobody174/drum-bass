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
