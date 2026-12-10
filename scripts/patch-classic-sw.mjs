// Used only by .github/workflows/preview.yml on the classic checkout (tag rock-v1-m5).
// The classic service worker has scope /drum-bass/ and answers every navigation there with its precached index.html,
// which also captures /drum-bass/redesign/ and serves the classic app instead of the preview. This adds a
// navigateFallbackDenylist entry so the preview path goes to the network. Nothing on main or in the tag changes.
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const ANCHOR = "navigateFallback: `${BASE}index.html`,";
const DENY = "navigateFallbackDenylist: [new RegExp('^/drum-bass/redesign/')],";

export function patchClassicConfig(text) {
  if (text.includes("navigateFallbackDenylist")) return text; // already patched
  if (!text.includes(ANCHOR)) throw new Error("patch-classic-sw: anchor not found in the classic vite config");
  return text.replace(ANCHOR, `${ANCHOR}\n        ${DENY}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) throw new Error("usage: node patch-classic-sw.mjs <classic/vite.config.ts>");
  fs.writeFileSync(file, patchClassicConfig(fs.readFileSync(file, "utf8")));
  console.log("patched", file);
}
