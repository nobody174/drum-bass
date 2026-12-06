# Open real-world tests

Tick a line when tested and note the result; the first line of the next phase prompt carries the summary.

## Phase 0 (preview and safety), accepted with limits
Reviewer checked the live preview in desktop Chrome. Still open from the phone:
- [ ] PWA install of the preview; offline use of preview and classic; touch.

## Phase 1 (fixes and cuts)

- [ ] Remove the old preview install if you have one, reopen `https://nobody174.github.io/drum-bass/redesign/` and install again:
      the app is named "Drum Bass Preview" (short name "DB Preview") and the icon is **blue with a cyan ring**; the classic
      install keeps its orange/red icon. Both can sit on the home screen at once.
- [ ] The app opens on **Home** (not Pads). The nav shows five items: Home, Songs, Progress, Kit, Settings; every label is readable.
- [ ] Kit > scroll the right panel to **Tools**: On-screen pads, MIDI monitor and Latency calibration open the right screens, and
      the nav keeps Kit highlighted on the pads and monitor screens.
- [ ] Play a song (demo is fine): a missed note shows grey "× MISS", never red. Check in lanes and in kit view.
- [ ] Snare looks brighter red-orange and tom 3 lighter violet **only on a new or reset kit** (Kit > Reset to Nitro Max default);
      your saved kit keeps its old colours (expected).
- [ ] Ready screen: only "Ready" and the buttons, no paragraph about unlocking audio.
- [ ] Your songs and kit are still there in the preview, and classic still opens them (shared data, nothing lost).
