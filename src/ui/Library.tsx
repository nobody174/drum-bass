import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { importSongFiles } from "../chart/importSong";
import { demoExists, loadDemoFiles } from "../home/demoSong";
import { displayBest, requestPersistentStorageOnce, songStore, type SongSummary } from "../storage/songs";
import "../styles/theme.css";
import "../styles/library.css";
import { ART } from "../art";
import { Badge, Button, Chip, LinkButton } from "../components";
import { TIERS, TIER_LABEL, songTier, type Tier } from "../songs/tier";
import { bestGrade, loadProgress } from "../progress/progress";
import { DIFFICULTIES } from "./play/params";
import { isEditorSong } from "../groove/buildSong";

/** Best of the highest difficulty played, e.g. "12,345 (expert)". Scores of different difficulties are not comparable. */
const bestLabel = (s: SongSummary) => {
  const b = displayBest(s);
  return b ? `${b.score.toLocaleString("en-US")}${b.difficulty ? ` (${b.difficulty})` : ""}` : null;
};

export default function Library() {
  const [songs, setSongs] = useState<SongSummary[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [info, setInfo] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const alive = useRef(true);
  const rootRef = useRef<HTMLDivElement>(null);
  /** Selector to focus after the next render: a choice, Delete or Keep removes the focused element. */
  const focusNext = useRef<string | null>(null);
  useLayoutEffect(() => {
    const sel = focusNext.current;
    if (!sel) return;
    focusNext.current = null;
    rootRef.current?.querySelector<HTMLElement>(sel)?.focus();
  });

  const refresh = useCallback(async () => {
    try {
      const list = await songStore.listSongs();
      if (!alive.current) return;
      setSongs([...list].sort((a, b) => b.addedAt - a.addedAt));
      setLoadErr(null);
    } catch (e) {
      if (alive.current) setLoadErr(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void refresh();
    void demoExists().then((ok) => { if (alive.current) setDemo(ok); });
    return () => { alive.current = false; };
  }, [refresh]);

  const doImport = useCallback(async (files: File[]) => {
    if (!files.length || busy) return;
    setError(null);
    setWarnings([]);
    setInfo(null);
    try {
      setBusy(`Reading ${files.length} file${files.length === 1 ? "" : "s"}...`);
      const imported = await importSongFiles(files);
      if (!alive.current) return;
      setBusy("Saving to your library...");
      let replace = false;
      const dup = await songStore.findDuplicate(imported.meta.title, imported.meta.artist);
      if (dup) {
        replace = window.confirm(`"${dup.title}" is already in your library. Replace it?`);
        if (!replace) {
          setInfo("Import cancelled.");
          return;
        }
      }
      const saved = await songStore.saveImported(imported, { replaceDuplicate: replace });
      void requestPersistentStorageOnce(); // once per session, after a successful save; silent if unsupported
      tierCache.current.delete(saved.id);
      setFilter(null);
      setQuery("");
      setInfo(`Imported "${saved.title}"${saved.artist ? ` by ${saved.artist}` : ""}.`);
      setWarnings(imported.warnings);
      await refresh();
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (alive.current) setBusy(null);
    }
  }, [busy, refresh]);

  const onPick = (e: Event) => {
    const input = e.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = ""; // allow picking the same selection again
    void doImport(files);
  };

  const importDemo = async () => {
    setBusy("Loading demo song...");
    const files = await loadDemoFiles();
    setBusy(null);
    if (!files.length) {
      setDemo(false);
      return;
    }
    await doImport(files);
  };

  const del = async (id: string) => {
    try {
      await songStore.deleteSong(id);
      setConfirmId(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const [adding, setAdding] = useState(false);
  // Tiers are worked out from the charts after the list shows; a song whose chart cannot be read has none.
  const [tiers, setTiers] = useState<Record<string, Tier>>({});
  const [tiersReady, setTiersReady] = useState(false);
  /** Read once per song while the screen is open (an edit happens on another screen, which remounts this one). */
  const tierCache = useRef(new Map<string, Tier | null>());
  const [filter, setFilter] = useState<Tier | null>(null);
  const [query, setQuery] = useState("");
  const [byName, setByName] = useState(false);
  useEffect(() => {
    if (!songs) return;
    let on = true;
    void (async () => {
      const cache = tierCache.current;
      for (const s of songs) {
        if (cache.has(s.id)) continue;
        try {
          const chart = await songStore.getChart(s.id);
          cache.set(s.id, chart ? songTier(chart) : null);
        } catch {
          cache.set(s.id, null); // no badge for this song
        }
        if (!on) return;
      }
      const found: Record<string, Tier> = {};
      for (const [id, t] of cache) if (t) found[id] = t;
      setTiers(found);
      setTiersReady(true);
    })();
    return () => { on = false; };
  }, [songs]);
  const [progress] = useState(loadProgress);
  // Every choice keeps the old import path exactly: the same inputs, onPick and importDemo.
  const pick = (e: Event) => { focusNext.current = ".lib-addbtn"; setAdding(false); onPick(e); };
  const addChoices = (
    <div class="lib-add" id="lib-add" role="group" aria-label="Add songs">
      <label class={`lib-choice${busy ? " off" : ""}`} aria-disabled={!!busy}>
        <span class="lib-choice-name">Song folder</span>
        <span class="lib-choice-hint">A Clone Hero song folder (notes.mid or notes.chart, song.ini, audio).</span>
        <input class="lib-hidden" type="file" multiple disabled={!!busy} onChange={pick} ref={(el) => { el?.setAttribute("webkitdirectory", ""); }} />
      </label>
      <label class={`lib-choice${busy ? " off" : ""}`} aria-disabled={!!busy}>
        <span class="lib-choice-name">Files or zip</span>
        <span class="lib-choice-hint">A zipped song, or the song's files picked together. General MIDI drum files work too.</span>
        <input class="lib-hidden" type="file" multiple disabled={!!busy} onChange={pick} accept=".zip,.mid,.midi,.chart,.ini,.ogg,.opus,.mp3,.wav,.m4a,audio/*" />
      </label>
      <a class="lib-choice" href="#/groove">
        <span class="lib-choice-name">Make a groove</span>
        <span class="lib-choice-hint">Tap notes into a grid, hear them loop and build your own beat.</span>
      </a>
      {demo && (
        <button type="button" class="lib-choice" disabled={!!busy} onClick={() => { focusNext.current = ".lib-addbtn"; setAdding(false); void importDemo(); }}>
          <span class="lib-choice-name">Import demo song</span>
          <span class="lib-choice-hint">A short built-in rock beat to try the app.</span>
        </button>
      )}
    </div>
  );

  // With one song there is nothing to search, filter or sort.
  const tools = (songs?.length ?? 0) > 1;
  const q = tools ? query.trim().toLowerCase() : "";
  const shown = (songs ?? [])
    .filter((s) => (!tools || !filter || tiers[s.id] === filter) && (!q || `${s.title} ${s.artist}`.toLowerCase().includes(q)));
  if (tools && byName) shown.sort((a, b) => a.title.localeCompare(b.title));

  return (
    <div class="lib" ref={rootRef}>
      <div class="lib-head">
        <h1 class="lib-h1">Songs</h1>
        <LinkButton href="#/lessons">Lessons</LinkButton>
        <button type="button" class="ds-btn ds-btn-play lib-addbtn" disabled={!!busy} aria-expanded={adding} aria-controls={adding ? "lib-add" : undefined} onClick={() => setAdding((v) => !v)}>
          {adding ? "Close" : "Add songs"}
        </button>
      </div>
      {adding && addChoices}

      {busy && <p class="lib-status" role="status">{busy}</p>}
      {error && <p class="lib-status err" role="alert">{error}</p>}
      {info && <p class="lib-status" role="status">{info}</p>}
      {warnings.length > 0 && (
        <div class="lib-status" role="status">
          Import warnings:
          <ul>{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </div>
      )}
      {loadErr && (
        <p class="lib-status err" role="alert">
          Could not read the library: {loadErr} <Button onClick={() => void refresh()}>Retry</Button>
        </p>
      )}

      {songs && songs.length === 0 && !loadErr && (
        <section class="ds-card lib-empty">
          <img class="lib-empty-art" src={ART.emptySongs} alt="" aria-hidden="true" width={480} height={240} draggable={false} />
          <h2 class="lib-h2">No songs yet</h2>
          <p class="lib-p">Tap Add songs to import a Clone Hero song or a MIDI drum file. Everything stays on this device.</p>
        </section>
      )}

      {tools && (
        <div class="lib-tools">
          <input class="lib-search" type="search" placeholder="Search title or artist" aria-label="Search songs" value={query} onInput={(e) => setQuery((e.currentTarget as HTMLInputElement).value)} />
          <div class="lib-filter" role="group" aria-label="Tier">
            {TIERS.map((t) => (
              <Chip key={t} selected={filter === t} disabled={!tiersReady} onClick={() => setFilter(filter === t ? null : t)}>{TIER_LABEL[t]}</Chip>
            ))}
          </div>
          <div class="lib-sort">
            <Chip selected={byName} onClick={() => setByName((v) => !v)}>A-Z</Chip>
          </div>
        </div>
      )}
      {tools && shown.length === 0 && <p class="lib-status" role="status">No song matches. Clear the search or tap the tier again.</p>}

      <ul class="lib-list">
        {shown.map((s) => {
          const grade = bestGrade(progress, s.id);
          const best = bestLabel(s);
          return (
            <li class="ds-card lib-song" key={s.id}>
              <button class="lib-main" onClick={() => { location.hash = `#/song/${encodeURIComponent(s.id)}`; }} aria-label={`Open ${s.title}`}>
                <span class="lib-title">{s.title}</span>
                <span class="lib-artist">{s.artist || "Unknown artist"}</span>
              </button>
              <span class="lib-meta">
                {tiers[s.id] && <Badge tone="info">{TIER_LABEL[tiers[s.id]!]}</Badge>}
                {isEditorSong(s) ? <Badge tone="reward">Mine</Badge> : DIFFICULTIES.filter((d) => s.difficulties.includes(d)).map((d) => <Badge key={d}>{d}</Badge>)}
                {grade && <Badge tone="reward">Best grade {grade}</Badge>}
                {best && <span class="lib-best">Best {best}</span>}
              </span>
              {confirmId === s.id ? (
                <span class="lib-confirm" role="group" aria-label={`Delete ${s.title}?`}>
                  <span class="lib-confirm-q">Delete this song?</span>
                  <Button kind="danger" onClick={() => void del(s.id)}>Delete</Button>
                  <Button onClick={() => { focusNext.current = `.lib-del[data-id="${CSS.escape(s.id)}"]`; setConfirmId(null); }}>Keep</Button>
                </span>
              ) : (
                <span class="lib-actions">
                  {isEditorSong(s) && <a class="lib-del lib-edit" href={`#/groove/${encodeURIComponent(s.id)}`} aria-label={`Edit ${s.title}`}>Edit</a>}
                  <button type="button" class="lib-del" data-id={s.id} aria-label={`Delete ${s.title}`} onClick={() => { focusNext.current = ".lib-confirm .ds-btn:last-child"; setConfirmId(s.id); }}>Delete</button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
