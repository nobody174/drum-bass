/**
 * Resolves the Vite base path. The classic app lives at /drum-bass/; the redesign preview is built
 * with DRUMBASS_BASE=/drum-bass/redesign/ so it has its own PWA scope and installs separately.
 */
export const DEFAULT_BASE = "/drum-bass/";

export function resolveBase(raw: string | undefined): string {
  const v = (raw ?? "").trim();
  if (!v) return DEFAULT_BASE;
  if (!/^\/[A-Za-z0-9._~\-/]*$/.test(v)) throw new Error(`DRUMBASS_BASE must be an absolute path like /drum-bass/redesign/, got "${v}"`);
  return v.endsWith("/") ? v : `${v}/`;
}

export interface BuildIdentity {
  isPreview: boolean;
  name: string;
  shortName: string;
  /** File-name prefix of the icon set emitted for this build ("" = the classic files in public/). */
  iconPrefix: string;
}

/** Any build whose base differs from the classic one is a preview and must be tellable apart on the phone. */
export function buildIdentity(base: string): BuildIdentity {
  const isPreview = base !== DEFAULT_BASE;
  return isPreview
    ? { isPreview, name: "Drum Bass Preview", shortName: "DB Preview", iconPrefix: "preview-" }
    : { isPreview, name: "Drum Bass", shortName: "DrumBass", iconPrefix: "" };
}
