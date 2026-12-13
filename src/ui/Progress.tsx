import { useEffect, useState } from "preact/hooks";
import { ProgressView } from "./ProgressView";
import { bestRows, dayOf, loadProgress, type SongBestRow } from "../progress/progress";
import { ensureDemoSong } from "../home/demoSong";
import { songStore } from "../storage/songs";
import { lessonRows } from "../lessons/lessons";

/** Progress screen: reads local progress and the song library; nothing is sent anywhere. */
export default function Progress() {
  const [data] = useState(loadProgress);
  const [songs, setSongs] = useState<{ rows: SongBestRow[]; ids: Set<string> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    songStore.listSongs()
      .then((list) => {
        const all = [...list, ...lessonRows(data)]; // lesson stars and bests count too
        if (alive) setSongs({ rows: bestRows(all, data), ids: new Set(all.map((s) => s.id)) });
      })
      .catch(() => alive && setSongs({ rows: [], ids: new Set() }));
    return () => { alive = false; };
  }, []);
  const playDemo = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const id = await ensureDemoSong();
      if (id) { location.hash = `#/song/${encodeURIComponent(id)}`; return; }
      setMsg("The demo song is not available here. Add a song in Songs.");
    } catch (e) {
      setMsg(`The demo song could not be loaded (${e instanceof Error ? e.message : String(e)}).`);
    }
    setBusy(false);
  };
  if (!songs) return <div class="pg"><h1 class="pg-title">Progress</h1></div>;
  return (
    <ProgressView data={data} songs={songs.rows} songIds={songs.ids} today={dayOf(Date.now())}
      onPlayDemo={() => void playDemo()} demoBusy={busy} demoMessage={msg} />
  );
}
