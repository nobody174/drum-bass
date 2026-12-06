import type { MidiStatus, MidiInputInfo } from "../midi";

/** Pure logic for the Home screen, kept free of UI and storage so it can be tested. */

/** New key (storage rules): the id of the song the player opened last. Classic never reads it. */
export const LAST_SONG_KEY = "drumbass.lastSong";

export function loadLastSongId(): string | null {
  try {
    return localStorage.getItem(LAST_SONG_KEY);
  } catch {
    return null;
  }
}

export function rememberSong(id: string): void {
  try {
    localStorage.setItem(LAST_SONG_KEY, id);
  } catch {
    /* blocked storage: Home falls back to the newest song */
  }
}

export interface HomeSong {
  id: string;
  title: string;
  artist: string;
  addedAt: number;
}

export type ContinueTarget =
  | { kind: "empty" }
  | { kind: "song"; song: HomeSong; resumed: boolean };

/** Last opened song if it still exists, else the newest imported one, else the empty state. */
export function pickContinue(songs: readonly HomeSong[], lastId: string | null): ContinueTarget {
  if (songs.length === 0) return { kind: "empty" };
  const last = lastId ? songs.find((s) => s.id === lastId) : undefined;
  if (last) return { kind: "song", song: last, resumed: true };
  const newest = [...songs].sort((a, b) => b.addedAt - a.addedAt || a.id.localeCompare(b.id))[0]!;
  return { kind: "song", song: newest, resumed: false };
}

export type KitChipState = "connected" | "disconnected" | "unsupported";
export interface KitChip {
  state: KitChipState;
  label: string;
}

/** Kit status chip text. Status is always carried by the words, never by colour alone. */
export function kitChip(status: MidiStatus, inputs: readonly MidiInputInfo[], selectedId: string | null): KitChip {
  if (status === "unsupported") return { state: "unsupported", label: "MIDI not supported" };
  if (status === "ready") {
    const live = inputs.filter((i) => i.state === "connected");
    const chosen = live.find((i) => i.id === selectedId) ?? live[0];
    if (chosen) return { state: "connected", label: "Kit: connected" };
  }
  return { state: "disconnected", label: "Kit: not connected" };
}
