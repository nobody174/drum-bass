import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { remapToKit } from "../chart/remap";
import type { Difficulty } from "../chart/types";
import { kitStore, type KitPreset } from "../kit";
import { settingsStore } from "../settings/store";
import { songStore, type StoredSong } from "../storage/songs";
import {
  COUNT_INS, DIFFICULTIES, MIXES, defaultDifficulty, defaultMix, mixAvailability, playHref, remapLine, loadApproach, loadDisplayMode, saveApproach, saveDisplayMode, type PlayParams,
} from "./play/params";
import { MAX_APPROACH_SEC, MIN_APPROACH_SEC } from "../render/kitGeometry";
import { MAX_RATE, MIN_RATE, RATE_PRESETS, RATE_STEP, clampRate, loadPractice, rateLabel, sanitizeHidden, savePractice, toggleHidden } from "./play/practice";
import { pieceName } from "./play/params";
import { rememberSong } from "../home/homeModel";
import { Button, Card, Chip, LinkButton, Segmented, Slider, Switch } from "../components";
import "../styles/play.css";

export default function PrePlay({ songId }: { songId: string }) {
  useEffect(() => rememberSong(songId), [songId]); // Home "Continue" target
  const [song, setSong] = useState<StoredSong | null>(null);
  const [preset, setPreset] = useState<KitPreset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useState<PlayParams | null>(null);
  const [offset, setOffset] = useState(0);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const timer = useRef(0);
  const pending = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [s, p] = await Promise.all([songStore.getSong(songId), kitStore.ensureDefault()]);
        if (!alive) return;
        if (!s) {
          setError("This song is not in your library any more.");
          return;
        }
        const present = DIFFICULTIES.filter((d) => (s.notesByDifficulty[d]?.length ?? 0) > 0);
        const roles = s.audio.map((a) => a.role);
        setSong(s);
        setPreset(p);
        setOffset(s.offsetMs);
        const pr = loadPractice(songId);
        setParams({
          difficulty: defaultDifficulty(present), mix: defaultMix(roles), countIn: settingsStore.get().defaultCountIn, display: loadDisplayMode(), approach: loadApproach(),
          rate: pr.rate, wait: pr.wait, hidden: pr.hidden,
        });
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      alive = false;
      window.clearTimeout(timer.current);
      if (pending.current !== null) void songStore.setOffset(songId, pending.current).catch(() => {});
    };
  }, [songId]);

  const present = useMemo<Difficulty[]>(
    () => (song ? DIFFICULTIES.filter((d) => (song.notesByDifficulty[d]?.length ?? 0) > 0) : []),
    [song],
  );
  const avail = useMemo(() => mixAvailability(song?.audio.map((a) => a.role) ?? []), [song]);
  const remap = useMemo(() => {
    if (!song || !preset || !params) return null;
    return remapToKit(song.notesByDifficulty[params.difficulty] ?? [], preset);
  }, [song, preset, params?.difficulty]);

  // Pieces the song uses after remapping, ordered like the kit (left to right).
  const songPieces = useMemo(() => {
    if (!remap || !preset) return [];
    const used = new Set(remap.notes.map((n) => n.piece));
    return preset.pieces.filter((p) => used.has(p.id)).sort((a, b) => a.x - b.x || a.id.localeCompare(b.id));
  }, [remap, preset]);

  const saveOffset = (ms: number) => {
    setOffset(ms);
    pending.current = ms;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      pending.current = null;
      songStore.setOffset(songId, ms).then(() => setSaveErr(null), (e) => setSaveErr(e instanceof Error ? e.message : String(e)));
    }, 300);
  };

  if (error) {
    return (
      <div class="pp">
        <p class="pp-notice" role="alert">{error}</p>
        <div><LinkButton href="#/library">Back to songs</LinkButton></div>
      </div>
    );
  }
  if (!song || !params || !preset) return <p class="pp-loading">Loading...</p>;

  const set = (patch: Partial<PlayParams>) => {
    if (patch.display) saveDisplayMode(patch.display);
    if (patch.approach !== undefined) saveApproach(patch.approach);
    const next = { ...params, ...patch };
    if (patch.rate !== undefined || patch.wait !== undefined || patch.hidden !== undefined) savePractice(songId, { rate: next.rate, wait: next.wait, hidden: next.hidden });
    setParams(next);
  };
  const laneIds = songPieces.map((p) => p.id);
  const hiddenSet = sanitizeHidden(params.hidden, laneIds);
  const noteCount = remap?.notes.length ?? 0;

  return (
    <div class="pp">
      <div class="pp-head">
        <LinkButton href="#/library" kind="ghost">Back</LinkButton>
        <div class="pp-title">
          <h1>{song.title}</h1>
          <p class="pp-sub">{song.artist || "Unknown artist"} - kit: {preset.name} - {noteCount} notes</p>
        </div>
        <Button kind="primary" disabled={noteCount === 0} onClick={() => { location.hash = playHref(songId, { ...params, hidden: [...hiddenSet] }); }}>
          Start
        </Button>
      </div>

      <div class="pp-grid">
        <Card title="Song">
          <div class="pp-field">
            <span class="pp-lbl">Difficulty</span>
            <div class="ds-seg pp-seg" role="group" aria-label="Difficulty">
              {DIFFICULTIES.map((d) => (
                <button key={d} type="button" disabled={!present.includes(d)} aria-pressed={params.difficulty === d} onClick={() => set({ difficulty: d })}>{d}</button>
              ))}
            </div>
          </div>
          <div class="pp-field">
            <span class="pp-lbl">Audio</span>
            <div class="ds-seg pp-seg pp-mix" role="group" aria-label="Audio mix">
              {MIXES.map((m) => (
                <button key={m.id} type="button" disabled={!avail[m.id]} aria-pressed={params.mix === m.id} onClick={() => set({ mix: m.id })}>{m.label}</button>
              ))}
            </div>
          </div>
          <div class="pp-field">
            <span class="pp-lbl">View</span>
            <Segmented label="Display mode" value={params.display} options={[{ value: "lanes", label: "Lanes" }, { value: "kit", label: "Kit view" }]} onChange={(v) => set({ display: v })} />
          </div>
          <div class="pp-field">
            <span class="pp-lbl">Count-in beats</span>
            <Segmented label="Count-in beats" value={params.countIn} options={COUNT_INS.map((c) => ({ value: c, label: c === 0 ? "None" : String(c) }))} onChange={(v) => set({ countIn: v })} />
          </div>
        </Card>

        <Card title="Timing">
          <Slider label="Audio offset" value={offset} min={-300} max={300} step={5} format={(v) => `${v > 0 ? "+" : ""}${v} ms`} onChange={saveOffset} />
          <p class="ds-hint">If the chart feels early or late against the music, nudge this. Saved per song.</p>
          <Slider label={`Ring approach time${params.display !== "kit" ? " (kit view only)" : ""}`} value={params.approach} min={MIN_APPROACH_SEC} max={MAX_APPROACH_SEC} step={0.1} format={(v) => `${v.toFixed(1)} s`}
            disabled={params.display !== "kit"} onChange={(v) => set({ approach: v })} />
          {saveErr && <p class="pp-notice" role="alert">Could not save offset: {saveErr}</p>}
          {remap && remap.remapped.length > 0 && (
            <div class="pp-notice" role="status">
              Kit remap:
              <ul>{remap.remapped.map((r, i) => <li key={i}>{remapLine(r)}</li>)}</ul>
            </div>
          )}
          {remap && remap.remapped.length === 0 && <p class="ds-hint">Every chart piece exists on your kit.</p>}
        </Card>

        <div class="pp-wide">
          <Card title="Practice">
            <div class="pp-rate">
              <Slider label="Speed" value={Math.round(params.rate * 100)} min={Math.round(MIN_RATE * 100)} max={Math.round(MAX_RATE * 100)} step={Math.round(RATE_STEP * 100)} format={(v) => rateLabel(v / 100)}
                onChange={(v) => set({ rate: clampRate(v / 100) })} />
              <div class="pp-presets" role="group" aria-label="Speed presets">
                {RATE_PRESETS.map((r) => (
                  <Chip key={r} selected={Math.abs(params.rate - r) < 0.001} onClick={() => set({ rate: r })}>{rateLabel(r)}</Chip>
                ))}
              </div>
            </div>
            <Switch label="Wait mode" hint="The song waits for you to hit the next note" checked={params.wait} onChange={(v) => set({ wait: v })} />
            <span class="pp-lbl">Practice only these pieces</span>
            <div class="pp-pieces" role="group" aria-label="Practice only these pieces">
              {songPieces.map((p) => {
                const off = hiddenSet.has(p.id);
                return (
                  <button key={p.id} type="button" class="ds-chip pp-piece" aria-pressed={!off} style={{ "--c": p.color } as Record<string, string>}
                    onClick={() => set({ hidden: [...toggleHidden(hiddenSet, p.id, laneIds)] })}>
                    <span class="pp-dot" aria-hidden="true" />
                    {pieceName(p.id)}
                  </button>
                );
              })}
            </div>
            <p class="ds-hint">Unselected pieces are not shown and not scored. Speed, wait mode and pieces are remembered for this song. {song.format === "editor" ? "Slowing down, wait mode or hiding pieces makes a run practice: it does not change your best score." : "Practice runs do not change your best score."}</p>
          </Card>
        </div>
      </div>

      {song.missingAudio && song.missingAudio.length > 0 && (
        <p class="pp-notice" role="alert">
          Missing audio in storage: {song.missingAudio.join(", ")}. {song.audio.length ? "The song will play without those stems." : "Re-import the song to restore its audio."}
        </p>
      )}
      {song.audio.length === 0 && (
        <p class="pp-notice">
          {song.format === "editor" ? "A groove you made: you play to its metronome click, and the run counts like any other." : "No audio is stored for this song: you will play to a metronome click that follows the chart's tempo."}
        </p>
      )}
      {params.mix === "clickonly" && song.audio.length > 0 && (
        <p class="ds-hint">Click only: no music, just a metronome that follows the chart's tempo (accent on beat 1).</p>
      )}
      <p class="ds-hint">On the next screen, tap once more to unlock audio (browsers require a tap).</p>
    </div>
  );
}
