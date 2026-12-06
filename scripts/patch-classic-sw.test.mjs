import { describe, expect, it } from "vitest";
import { patchClassicConfig } from "./patch-classic-sw.mjs";

const SAMPLE = "workbox: {\n        navigateFallback: `${BASE}index.html`,\n        cleanupOutdatedCaches: true,\n      }";

describe("patchClassicConfig", () => {
  it("adds a denylist for the preview path right after navigateFallback", () => {
    const out = patchClassicConfig(SAMPLE);
    expect(out).toContain("navigateFallbackDenylist: [new RegExp('^/drum-bass/redesign/')],");
    expect(out.indexOf("navigateFallbackDenylist")).toBeGreaterThan(out.indexOf("navigateFallback:"));
    expect(out).toContain("cleanupOutdatedCaches: true");
  });
  it("is idempotent", () => {
    const once = patchClassicConfig(SAMPLE);
    expect(patchClassicConfig(once)).toBe(once);
  });
  it("fails loudly when the anchor is missing", () => {
    expect(() => patchClassicConfig("nothing here")).toThrow(/anchor/);
  });
  it("matches the real classic config in the tag (skipped where the tag is not fetched)", async () => {
    const { execSync } = await import("node:child_process");
    let text;
    try {
      text = execSync("git show rock-v1-m5:vite.config.ts", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      return; // shallow CI checkout: the workflow's own patch step fails loudly if the anchor is missing
    }
    expect(patchClassicConfig(text)).toContain("navigateFallbackDenylist");
  });
});
