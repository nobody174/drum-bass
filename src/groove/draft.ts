import { parseDraft, serializeDraft } from "./editor";
import type { GrooveGrid } from "./grid";

/** Where the editor keeps the groove being built between visits (this device only, not part of backups yet). */
export const DRAFT_KEY = "drumbass.grooveDraft";

export function loadDraft(): GrooveGrid | null {
  try {
    return parseDraft(localStorage.getItem(DRAFT_KEY));
  } catch {
    return null;
  }
}

export function saveDraft(g: GrooveGrid): void {
  try {
    localStorage.setItem(DRAFT_KEY, serializeDraft(g));
  } catch {
    /* storage full or blocked: the groove just is not kept between visits */
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}
