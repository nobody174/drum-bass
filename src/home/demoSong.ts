import { importSongFiles } from "../chart/importSong";
import { songStore } from "../storage/songs";

/**
 * The built-in synthetic demo song (public/demo/demo-rock, generated, no copyrighted content). Shared by the Library
 * ("Import demo song") and the first-run journey (first groove).
 */
const DEMO_DIR = `${import.meta.env.BASE_URL}demo/demo-rock/`;
/** Optional manifest (["song.ini","notes.mid",...]); otherwise these common names are probed. */
const DEMO_GUESSES = ["song.ini", "notes.mid", "notes.chart", "song.ogg", "song.opus", "song.mp3", "drums.ogg", "drums.opus", "drums.mp3", "guitar.ogg", "bass.ogg", "rhythm.ogg", "vocals.ogg"];

/** True when the response is a real file (the dev server answers unknown paths with index.html). */
async function fetchAsset(name: string): Promise<File | null> {
  try {
    const r = await fetch(DEMO_DIR + name);
    if (!r.ok) return null;
    if ((r.headers.get("content-type") ?? "").includes("text/html")) return null;
    return new File([await r.blob()], name);
  } catch {
    return null;
  }
}

export async function loadDemoFiles(): Promise<File[]> {
  let names = DEMO_GUESSES;
  try {
    const r = await fetch(DEMO_DIR + "files.json");
    if (r.ok && !(r.headers.get("content-type") ?? "").includes("text/html")) {
      const j = (await r.json()) as unknown;
      if (Array.isArray(j) && j.every((x) => typeof x === "string")) names = j as string[];
    }
  } catch { /* use guesses */ }
  const out = (await Promise.all(names.map(fetchAsset))).filter((f): f is File => !!f);
  return out;
}

export async function demoExists(): Promise<boolean> {
  try {
    const r = await fetch(DEMO_DIR + "song.ini", { method: "GET" });
    return r.ok && !(r.headers.get("content-type") ?? "").includes("text/html");
  } catch {
    return false;
  }
}

/**
 * Id of the demo song in the library, importing it first when it is not there yet. Never replaces or duplicates
 * an existing copy. null when the demo files are not deployed.
 */
export async function ensureDemoSong(): Promise<string | null> {
  const files = await loadDemoFiles();
  if (!files.length) return null;
  const imported = await importSongFiles(files);
  const dup = await songStore.findDuplicate(imported.meta.title, imported.meta.artist);
  if (dup) return dup.id;
  const saved = await songStore.saveImported(imported, { replaceDuplicate: false });
  return saved.id;
}
