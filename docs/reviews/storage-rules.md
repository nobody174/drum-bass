# Storage rules while preview and classic coexist

The classic app (`/drum-bass/`) and the redesign preview (`/drum-bass/redesign/`) live on the same browser origin
(`nobody174.github.io`, also used by other Pages projects). They therefore share localStorage and the IndexedDB
database `drum-bass`. These rules keep classic working and keep the owner's data safe until the redesign is accepted.
`src/storage/storageCompat.test.ts` enforces most of them.

1. **Never change an existing key, the database name, the database version or the object stores.**
   Frozen: localStorage `drum-bass.settings.sound|app|display|approach|tab`, `drum-bass.midi.input`,
   `drum-bass.practice.<songId>`; IndexedDB `drum-bass` version 3 with stores `kits`, `meta`, `songs`, `songAudio`, `songMeta`.
2. **Do not bump `DB_VERSION` and do not add object stores to `drum-bass`.** A browser refuses to open a database
   with a version lower than the stored one, so a version 4 written by the preview would make classic fail with a
   `VersionError`. New persistent data goes into localStorage under a new key, or (if it is large) into a *separate*
   IndexedDB database named `drumbass-<feature>`.
3. **Every new key is prefixed `drumbass.`** (no hyphen) to avoid collisions with other projects on the origin.
   Existing keys use `drum-bass.` and stay as they are. The test fails on any new `drum-bass.` literal and on a
   literal localStorage key without the new prefix.
4. **Values of existing keys keep their format.** Add optional fields only; the classic parser must still accept them.
5. **Stored kit presets are never rewritten by the redesign.** New default colours (snare, tom 3) apply to new or reset
   presets only; a saved preset keeps its colours.
6. **Backup and restore** (`src/storage/backup.ts`) must cover new `drumbass.` keys when they appear (phase 9).

## New keys

- `drumbass.theme` (phase 2): "classic" or "stage". Default when absent: stage (since phase 3).
- `drumbass.lastSong` (phase 3): id of the song whose Start screen was opened last. Not part of backup yet (phase 9 decides what progress data is backed up).
- `drumbass.playLook` (polish sprint Block B): JSON `{ lanes: "highway" | "flat", reducedEffects: boolean }`. Default when absent: highway, effects on. Not part of backup yet (same rule as `drumbass.theme`).
