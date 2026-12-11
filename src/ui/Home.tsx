import { useEffect, useState } from "preact/hooks";
import { HomeView } from "./HomeView";
import { kitChip, loadLastSongId, pickContinue, type ContinueTarget } from "../home/homeModel";
import { useWebMidi } from "../midi";
import { loadFirstRun, offerJourney } from "../home/firstRun";
import { songStore } from "../storage/songs";

/** Home: one decision, "Play". Continue = last opened song (or the newest); kit status chip links to Kit. */
export default function Home() {
  const midi = useWebMidi();
  const [target, setTarget] = useState<ContinueTarget | null>(null);
  useEffect(() => {
    let alive = true;
    songStore
      .listSongs()
      .then((songs) => alive && setTarget(pickContinue(songs, loadLastSongId())))
      .catch(() => alive && setTarget({ kind: "empty" }));
    return () => {
      alive = false;
    };
  }, []);
  return <HomeView target={target} kit={kitChip(midi.status, midi.inputs, midi.selectedId)} setup={offerJourney(loadFirstRun(), target)} />;
}
