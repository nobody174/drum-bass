import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DB_NAME, DB_VERSION, STORES } from "./db";
import { SOUND_SETTINGS_KEY } from "../audio/settings";
import { APP_SETTINGS_KEY } from "../settings/store";
import { APPROACH_KEY, DISPLAY_KEY } from "../ui/play/params";
import { practiceKey } from "../ui/play/practice";

/**
 * The redesign preview and the classic app share one browser origin, so they share localStorage and the
 * IndexedDB "drum-bass". This guard freezes everything classic reads and writes. See docs/reviews/storage-rules.md.
 *  - Existing keys, the database name, its version and its object stores must not change (a version bump
 *    would make the classic app fail to open the database).
 *  - New localStorage keys must start with "drumbass." (no hyphen) so they cannot collide with other
 *    projects on the same origin.
 */
const CLASSIC_LITERALS = new Set([
  "drum-bass.settings.sound",
  "drum-bass.midi.input",
  "drum-bass.settings.app",
  "drum-bass.settings.display",
  "drum-bass.settings.approach",
  "drum-bass.settings.tab",
  "drum-bass.practice.", // prefix of the per-song key
]);

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}
const SRC = path.resolve(__dirname, "..");
const FILES = sourceFiles(SRC).map((f) => ({ f: path.relative(SRC, f).split(path.sep).join("/"), text: fs.readFileSync(f, "utf8") }));

describe("storage compatibility with the classic app", () => {
  it("keeps the classic database name, version and object stores", () => {
    expect(DB_NAME).toBe("drum-bass");
    expect(DB_VERSION).toBe(3);
    expect(STORES.map((s) => s.name)).toEqual(["kits", "meta", "songs", "songAudio", "songMeta"]);
  });

  it("keeps the classic localStorage key names", () => {
    expect(SOUND_SETTINGS_KEY).toBe("drum-bass.settings.sound");
    expect(APP_SETTINGS_KEY).toBe("drum-bass.settings.app");
    expect(DISPLAY_KEY).toBe("drum-bass.settings.display");
    expect(APPROACH_KEY).toBe("drum-bass.settings.approach");
    expect(practiceKey("abc")).toBe("drum-bass.practice.abc");
  });

  it("introduces no new 'drum-bass.' key literal", () => {
    for (const { f, text } of FILES) {
      for (const m of text.matchAll(/["'`](drum-bass\.[A-Za-z0-9_.-]*)/g)) {
        expect(CLASSIC_LITERALS.has(m[1]!), `${f}: ${m[1]}`).toBe(true);
      }
    }
  });

  it("any literal localStorage key starts with 'drumbass.'", () => {
    for (const { f, text } of FILES) {
      for (const m of text.matchAll(/localStorage\.\w+Item\(\s*["'`]([^"'`$]+)/g)) {
        expect(m[1]!.startsWith("drumbass."), `${f}: ${m[1]}`).toBe(true);
      }
    }
  });

  it("only the storage layer opens IndexedDB", () => {
    const allowed = new Set(["storage/db.ts"]);
    for (const { f, text } of FILES) {
      if (/\bindexedDB\.open\(|\bopenDB\(/.test(text)) expect(allowed.has(f), f).toBe(true);
    }
  });
});
