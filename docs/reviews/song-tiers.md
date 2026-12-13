# Song tiers (phase 8)

Beginner / Intermediate / Hard, worked out from the chart (`src/songs/tier.ts`), so it works for any imported song or groove.

## Rules (estimates, not yet tuned)

"Busy rate" = hit moments per second (a chord counts once), 90th percentile over 4 s windows. "Main piece" = at least 3% of the notes.

| Tier | Rule |
|---|---|
| Hard | busy rate over 6.5, or kick busy rate over 4.5 |
| Beginner | busy rate 4.5 or less and 4 main pieces or fewer |
| Intermediate | everything else |

The Songs list shows the tier of a song's highest difficulty; Song start shows the tier of the chosen difficulty.
Demo song: Easy is Beginner (2.5/s), Expert is Intermediate (5.0/s, ride and crash).

## To tune

The owner's ladder is the benchmark: Seven Nation Army, Smoke on the Water, Highway to Hell (Beginner); Enter Sandman,
Back in Black (Intermediate); Master of Puppets (Hard). No charts of these are in the app yet. When there are, compare
the computed tier and adjust `TIER_LIMITS`. A manual pin (design section 9) is not built.

## Getting the songs legally (searched 2026-12-13; not legal advice)

- No licensed drum MIDI or Clone Hero chart of these songs was found. Community chart sites host charts for
  copyrighted music; a chart's licence does not cover the song.
- [Karaoke-Version](https://www.karaoke-version.com/custombackingtrack/the-white-stripes/seven-nation-army.html) sells
  licensed cover backing tracks (MP3) where instruments, drums included, can be switched off. Audio only: the drum chart
  still has to be made.
- Generic rock drum MIDI packs (for example [Groovemonkee](https://www.groovemonkee.com/products/classic-rock)) are
  legal practice material and should import as General MIDI drum files (not tried with a bought pack).
- The groove editor can hold the main beat of a song (up to 16 bars, played to the click), for private practice.
