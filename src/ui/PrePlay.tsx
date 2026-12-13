import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { remapToKit } from "../chart/remap";
import type { Difficulty } from "../chart/types";
import { kitStore, type KitPreset } from "../kit";
import { settingsStore } from "../settings/store";
import { songStore, type StoredSong } from "../storage/songs";
import { PASS_ACCURACY, PASS_RUNS, findExercise, isLessonId, passesOf } from "../lessons/lessons";
import { loadSong } from "../lessons/loadSong";
import {
  COUNT_INS, DIFFICULTIES, MIXES, defaultDifficulty, defaultMix, mixAvailability, playHref, remapLine, loadApproach, loadDisplayMode, saveApproach, saveDisplayMode, type PlayParams,
} from "./play/params";
import { MAX_APPROACH_SEC, MIN_APPROACH_SEC } from "../render/kitGeometry";
import { MAX_RATE, MIN_RATE, RATE_PRESETS, RATE_STEP, clampRate, loadPractice, rateLabel, sanitizeHidden, savePractice, toggleHidden } from "./play/practice";
import { pieceName } from "./play/params";
import { rememberSong } from "../home/homeModel";
import { Badge, Button, Card, Chip, LinkButton, Segmented, Slider, Switch } from "../components";
import { TIER_LABEL, tierOfNotes } from "../songs/tier";
import { bestKey, loadProgress } from "../progress/progress";
import { loadPlayLook, savePlayLook } from "../settings/playLook";
import "../styles/play.css";

export default function PrePlay({ songId }: { songId: string }) {
  useEffect(() => { if (!isLessonId(songId)) rememberSong(songId); }, [songId]); // Home "Continue" target
  const [song, setSong] = useState<StoredSong | null>(null);
  const [preset, setPreset] = useState<KitPreset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useState<PlayParams | null>(null);
  const [offset, setOffset] = useState(0);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [lanes, setLanes] = useState(() => loadPlayLook().lanes);
  const [tools, setTools] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const toolsBtn = useRef<HTMLButtonElement>(null);
  const timer = useRef(0);
  const pending = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [s, p] = await Promise.all([loadSong(songId), kitStore.ensureDefault()]);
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
          difficulty: pr.difficulty && present.includes(pr.difficulty) ? pr.difficulty : defaultDifficulty(present),
          mix: pr.mix && mixAvailability(roles)[pr.mix] ? pr.mix : defaultMix(roles), countIn: settingsStore.get().defaultCountIn, display: loadDisplayMode(), approach: loadApproach(),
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

  // Drawer: focus its close button on open, Escape closes, focus returns to the button that opened it.
  useEffect(() => {
    if (!tools) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTools(false);
      if (e.key !== "Tab") return;
      // The drawer is modal: Tab wraps inside it instead of reaching Start or the nav behind the scrim.
      const all = [...(drawerRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled)") ?? [])];
      if (all.length === 0) return;
      const i = all.indexOf(document.activeElement as HTMLElement);
      if (i === -1 || (e.shiftKey ? i === 0 : i === all.length - 1)) {
        e.preventDefault();
        all[e.shiftKey ? all.length - 1 : 0]!.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); toolsBtn.current?.focus(); };
  }, [tools]);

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
    if (patch.rate !== undefined || patch.wait !== undefined || patch.hidden !== undefined || patch.difficulty || patch.mix) {
      savePractice(songId, {
        rate: next.rate, wait: next.wait, hidden: next.hidden,
        ...(patch.difficulty ? { difficulty: patch.difficulty } : {}), ...(patch.mix ? { mix: patch.mix } : {}),
      });
    }
    setParams(next);
  };
  const lesson = findExercise(songId);
  const back = lesson ? "#/lessons" : "#/library";
  const laneIds = songPieces.map((p) => p.id);
  const hiddenSet = sanitizeHidden(params.hidden, laneIds);
  const noteCount = remap?.notes.length ?? 0;
  const best = loadProgress().best[bestKey(songId, params.difficulty)];
  const stars = best?.stars ?? 0;
  const tier = tierOfNotes(song.notesByDifficulty[params.difficulty] ?? []); // of the chart about to be played, like the stars
  const view = params.display === "kit" ? "kit" : lanes;
  const setView = (v: "highway" | "flat" | "kit") => {
    if (v !== "kit") {
      setLanes(v);
      savePlayLook({ ...loadPlayLook(), lanes: v }); // the same choice as Settings and the Play drawer
    }
    set({ display: v === "kit" ? "kit" : "lanes" });
  };
  // What the drawer has changed from a plain run, so nothing is active out of sight.
  const active = [
    params.wait ? "Wait mode" : "",
    hiddenSet.size ? `${hiddenSet.size} ${hiddenSet.size === 1 ? "piece" : "pieces"} hidden` : "",
    song.audio.length > 0 && params.mix !== defaultMix(song.audio.map((a) => a.role)) ? MIXES.find((m) => m.id === params.mix)!.label : "",
  ].filter(Boolean).join(", ");
  const isPractice = params.rate !== 1 || params.wait || hiddenSet.size > 0 || (params.mix === "clickonly" && song.format !== "editor");

  return (
    <div class="pp">
      <div class="pp-head">
        <LinkButton href={back} kind="ghost">Back</LinkButton>
        <div class="pp-title">
          <h1>{song.title}</h1>
          <p class="pp-sub">{song.artist || "Unknown artist"} - {noteCount} notes</p>
          <p class="pp-best">
            {tier && <Badge tone="info">{TIER_LABEL[tier]}</Badge>}
            <span class="pp-stars" role="img" aria-label={`${stars} of 3 stars`}>
              {[1, 2, 3].map((n) => <span key={n} class={n <= stars ? "on" : ""} aria-hidden="true">{n <= stars ? "★" : "☆"}</span>)}
            </span>
            <span class="pp-sub">{best ? `Best${best.grade ? `: grade ${best.grade}` : ""}, ${Math.round(best.accuracy)}%` : "No best yet"}</span>
          </p>
        </div>
        <Button kind="primary" disabled={noteCount === 0} onClick={() => { location.hash = playHref(songId, { ...params, hidden: [...hiddenSet] }); }}>
          Start
        </Button>
      </div>

      <Card>
        {present.length > 1 && (
          <div class="pp-row">
            <span class="pp-lbl">Difficulty</span>
            <div class="ds-seg pp-seg" role="group" aria-label="Difficulty">
              {DIFFICULTIES.filter((d) => present.includes(d)).map((d) => (
                <button key={d} type="button" aria-pressed={params.difficulty === d} onClick={() => set({ difficulty: d })}>{d}</button>
              ))}
            </div>
          </div>
        )}
        <div class="pp-row">
          <span class="pp-lbl">Speed</span>
          <div class="pp-presets" role="group" aria-label="Speed">
            {RATE_PRESETS.map((r) => (
              <Chip key={r} selected={Math.abs(params.rate - r) < 0.001} onClick={() => set({ rate: r })}>{rateLabel(r)}</Chip>
            ))}
            {!RATE_PRESETS.some((r) => Math.abs(params.rate - r) < 0.001) && <Chip selected onClick={() => setTools(true)}>{rateLabel(params.rate)}</Chip>}
          </div>
        </div>
        <div class="pp-row">
          <span class="pp-lbl">View</span>
          <Segmented label="View" value={view} options={[{ value: "highway", label: "Highway" }, { value: "flat", label: "Flat" }, { value: "kit", label: "Kit" }]} onChange={setView} />
        </div>
        <div class="pp-row">
          <button type="button" class="ds-btn ds-btn-secondary" ref={toolsBtn} aria-expanded={tools} onClick={() => setTools(true)}>Practice tools</button>
          <span class="pp-sub">{[active, isPractice ? "Practice run: your best is not changed" : ""].filter(Boolean).join(". ")}</span>
        </div>
      </Card>

      {song.missingAudio && song.missingAudio.length > 0 && (
        <p class="pp-notice" role="alert">
          Missing audio in storage: {song.missingAudio.join(", ")}. {song.audio.length ? "The song will play without those stems." : "Re-import the song to restore its audio."}
        </p>
      )}
      {lesson && (
        <p class="pp-notice">
          {lesson.lesson.goal} The app plays bass and a click along. Try it slowly or in wait mode first. Clean runs at full speed ({PASS_ACCURACY}% or more): {Math.min(PASS_RUNS, passesOf(loadProgress(), songId))} of {PASS_RUNS}.
        </p>
      )}
      {!lesson && song.audio.length === 0 && (
        <p class="pp-notice">
          {song.format === "editor" ? "A groove you made: you play to its metronome click, and the run counts like any other. Add a backing track to it in the editor." : "No audio is stored for this song: you will play to a metronome click that follows the chart's tempo."}
        </p>
      )}
      {remap && remap.remapped.length > 0 && (
        <div class="pp-notice" role="status">
          Kit remap ({preset.name}):
          <ul>{remap.remapped.map((r, i) => <li key={i}>{remapLine(r)}</li>)}</ul>
        </div>
      )}

      {tools && (
        <>
          <div class="pp-scrim" onClick={() => setTools(false)} />
          <div class="pl-drawer pp-drawer" ref={drawerRef} role="dialog" aria-modal="true" aria-label="Practice tools">
            <div class="pl-drawer-head">
              <h2>Practice tools</h2>
              <button type="button" class="pl-close" ref={closeRef} aria-label="Close practice tools" onClick={() => setTools(false)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
            <Slider label="Speed" value={Math.round(params.rate * 100)} min={Math.round(MIN_RATE * 100)} max={Math.round(MAX_RATE * 100)} step={Math.round(RATE_STEP * 100)} format={(v) => rateLabel(v / 100)}
              onChange={(v) => set({ rate: clampRate(v / 100) })} />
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
            <p class="ds-hint">Unselected pieces are not shown and not scored. {song.format === "editor" ? "Slowing down, wait mode or hiding pieces makes a run practice: it does not change your best score." : "Practice runs do not change your best score."}</p>
            <div class="pp-field">
              <span class="pp-lbl">Audio</span>
              <div class="ds-seg pp-seg pp-mix" role="group" aria-label="Audio mix">
                {MIXES.map((m) => (
                  <button key={m.id} type="button" disabled={!avail[m.id]} aria-pressed={params.mix === m.id} onClick={() => set({ mix: m.id })}>{m.label}</button>
                ))}
              </div>
              {params.mix === "clickonly" && song.audio.length > 0 && <p class="ds-hint">No music, just a metronome that follows the chart's tempo (accent on beat 1).</p>}
            </div>
            <div class="pp-field">
              <span class="pp-lbl">Count-in beats</span>
              <Segmented label="Count-in beats" value={params.countIn} options={COUNT_INS.map((c) => ({ value: c, label: c === 0 ? "None" : String(c) }))} onChange={(v) => set({ countIn: v })} />
            </div>
            {!lesson && (<>
            <Slider label="Audio offset" value={offset} min={-300} max={300} step={5} format={(v) => `${v > 0 ? "+" : ""}${v} ms`} onChange={saveOffset} />
            <p class="ds-hint">If the chart feels early or late against the music, nudge this. Saved per song.</p>
            {saveErr && <p class="pp-notice" role="alert">Could not save offset: {saveErr}</p>}
            </>)}
            {params.display === "kit" && (
              <Slider label="Ring approach time" value={params.approach} min={MIN_APPROACH_SEC} max={MAX_APPROACH_SEC} step={0.1} format={(v) => `${v.toFixed(1)} s`} onChange={(v) => set({ approach: v })} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
