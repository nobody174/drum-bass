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
6. **Backup and restore** (`src/storage/backup.ts`) must cover new `drumbass.` keys that hold the player's own data (phase 9: `drumbass.progress`). Device look and navigation keys (`theme`, `playLook`, `lastSong`, `firstRun`) stay on the device and are not backed up. The active kit (`activeKitId` in the `meta` store) is not backed up either; after a restore the first kit is active. Latency calibration is in the backup but is only restored when the import box "Also restore latency calibration" is ticked.

## New keys

- `drumbass.theme` (phase 2): "classic" or "stage". Default when absent: stage (since phase 3).
- `drumbass.lastSong` (phase 3): id of the song whose Start screen was opened last. Not backed up (device navigation, rule 6).
- `drumbass.playLook` (polish sprint Block B): JSON `{ lanes: "highway" | "flat", reducedEffects: boolean }`. Default when absent: highway, effects on. Not part of backup yet (same rule as `drumbass.theme`).
- `drumbass.firstRun` (polish sprint Block E): JSON `{ done: boolean, step: number }`. `done` once the first-run journey ends or is closed; `step` resumes an unfinished journey. Not backed up (a restored device should still offer the journey once).
- `drumbass.progress` (phase 9, Block G): JSON `{ version: 1, runs, days, best }`, local only.
  - `runs`: the last 50 runs, newest first: `{ at, songId, title, difficulty, score, accuracy, grade, stars, practice }`. A run is recorded once when Results opens; preview runs and runs with no judged notes are not recorded.
  - `days`: sorted local dates ("YYYY-MM-DD") with at least one run, at most 1100; the streak is counted from these.
  - `best`: per `"songId|difficulty"`, the best `{ stars, grade, accuracy }` (stars first, then grade, then accuracy). Practice runs (slower speed, loop, wait mode, hidden pieces) count as a played day but never as a best.
  - Read strictly (`parseProgress`): malformed entries are dropped, never trusted.
  - **Backup:** exported as `progress.json` in every backup, light ones included. Restore in replace mode writes it as it is; add mode merges it (runs and days joined, the better best kept). A backup without `progress.json` (older app) leaves progress untouched. "Clear everything" clears it; "Clear settings" keeps it.

## Added by the Song start redesign
- `drum-bass.practice.<songId>` gains the optional fields `difficulty` and `mix` (rule 4: the old parser ignores them).

## Added by the groove editor (G1 to G3)
- `ChartFormat` gains `"editor"` (songs made in the editor; no audio). No store, index or DB version change.
- localStorage `drumbass.grooveDraft`: the groove being built (new grooves only); removed on first save; not part of backups.
- Backup manifest: optional `includesGrooves` (light and full exports write `true`). Light backups carry editor songs; Replace from a light file removes only editor songs.

## Added by the backing track
- An editor song may have one audio stem (`role: "full"`); `meta.delayMs` is where bar 1 sits in it. No store or DB version change.
- `drumbass.grooveDraft` may hold `track: {startSec}`; the audio itself is not in the draft.
- Light backups leave the stem out; Replace from a light file keeps the existing groove's audio.
- Saving a groove with a new track or bar 1 position resets the song's sync offset.

## Added by the lessons
- `drumbass.progress` may hold `passes` and `scores` (lesson exercises only, key `lesson:<id>|medium`); optional, included in backups. Lessons themselves are not stored.
