import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { playHit } from "../audio";
import { kitStore, type KitPreset } from "../kit";
import type { PieceId } from "../kit/types";
import { IconButton, Button, Chip, Dialog } from "../components";
import { inputBus, startVirtualKeyboard, stopVirtualKeyboard } from "../midi";
import { matchNote } from "../kit/model";
import { settingsStore } from "../settings/store";
import { songStore } from "../storage/songs";
import { dropSongBests, loadProgress, saveProgress } from "../progress/progress";
import { GrooveError, buildEditorSong, isEditorSong, TITLE_MAX } from "../groove/buildSong";
import { clearDraft, loadDraft, saveDraft } from "../groove/draft";
import { editorReduce, emptyGrid, newEditor, type EditorAction, type EditorState } from "../groove/editor";
import { BARS_RANGE, BPM_RANGE, GROOVE_VELOCITY, STEPS_PER_BEAT, noteCount, notesToGrid, stepsOf, stepsPerBar, totalSteps } from "../groove/grid";
import { createPreview, noteForPiece, quantizeStep, type Preview } from "../groove/preview";
import { laneLabel } from "../render/lanes";
import { pieceName } from "./play/params";
import { PadRow } from "./play/PadRow";
import "../styles/theme.css";
import "../styles/play.css"; // the pad row
import "../styles/groove.css";

/** Top to bottom: the pieces a rock beat needs first, then toms and cymbals. */
const ROW_ORDER: readonly PieceId[] = ["kick", "snare", "hihat", "tom1", "tom2", "tom3", "tom4", "crash1", "crash2", "crash3", "ride", "splash", "china"];

type Res = 8 | 16;

/** A -/+ pair that repeats while held (tempo 40 to 200 would take too many taps otherwise). */
function Stepper(props: { label: string; unit: string; value: number; min: number; max: number; disabled?: boolean; onStep: (dir: 1 | -1) => void }) {
  const hold = useRef<{ t: number; i: number }>({ t: 0, i: 0 });
  const step = useRef(props.onStep);
  step.current = props.onStep;
  const stop = () => { window.clearTimeout(hold.current.t); window.clearInterval(hold.current.i); };
  useEffect(() => stop, []);
  const down = (dir: 1 | -1) => (e: PointerEvent) => {
    e.preventDefault();
    stop();
    window.addEventListener("pointerup", stop, { once: true }); // also when the button turns disabled under the finger
    step.current(dir);
    hold.current.t = window.setTimeout(() => { hold.current.i = window.setInterval(() => step.current(dir), 70); }, 400);
  };
  const key = (dir: 1 | -1) => (e: MouseEvent) => { if (e.detail === 0) step.current(dir); }; // keyboard clicks only
  return (
    <div class="gv-stepper" role="group" aria-label={props.label}>
      <button type="button" class="ds-icon-btn" aria-label={`${props.label} down`} disabled={props.disabled || props.value <= props.min} onPointerDown={down(-1)} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop} onClick={key(-1)}>−</button>
      <span class="gv-val" aria-live="polite"><strong>{props.value}</strong><small>{props.unit}</small></span>
      <button type="button" class="ds-icon-btn" aria-label={`${props.label} up`} disabled={props.disabled || props.value >= props.max} onPointerDown={down(1)} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop} onClick={key(1)}>+</button>
    </div>
  );
}

export const DEFAULT_TITLE = "My beat";

/** `songId` set: editing a saved groove (#/groove/<id>); otherwise a new groove that is kept as a draft until saved. */
export default function GrooveEditor({ songId }: { songId?: string }) {
  const [st, setSt] = useState<EditorState>(() => newEditor((songId ? null : loadDraft()) ?? emptyGrid()));
  const [editId, setEditId] = useState<string | null>(songId ?? null);
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [loadMsg, setLoadMsg] = useState<string | null>(null);
  /** A saved groove can be edited once it has loaded; if it cannot be loaded there is nothing to save over. */
  const [ready, setReady] = useState(!songId);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ id: string; title: string } | null>(null);
  /** The grid as last loaded or saved; a different grid means unsaved changes. */
  const cleanGrid = useRef(st.grid);
  const [preset, setPreset] = useState<KitPreset | null>(null);
  /** Rows wait for the kit so the grid does not show 13 rows and then shrink. */
  const [kitLoaded, setKitLoaded] = useState(false);
  const [res, setRes] = useState<Res>(8);
  const [bar, setBar] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [click, setClick] = useState(true);
  /** Recording: a count-in, then the loop; what is played on the kit or pads is quantized into the grid. */
  const [recording, setRecording] = useState(false);
  const [countIn, setCountIn] = useState<number | null>(null);
  const sessionRef = useRef(0);
  const resRef = useRef<Res>(8);
  resRef.current = res;

  const stRef = useRef(st);
  stRef.current = st;
  const clickRef = useRef(click);
  clickRef.current = click;
  const presetRef = useRef<KitPreset | null>(null);
  presetRef.current = preset;
  const scrollRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<Preview | null>(null);

  const dispatch = useCallback((a: EditorAction) => setSt((s) => editorReduce(s, a)), []);

  useEffect(() => {
    let alive = true;
    void kitStore.ensureDefault().then((p) => { if (alive) { setPreset(p); setKitLoaded(true); } }).catch(() => { if (alive) setKitLoaded(true); });
    return () => { alive = false; };
  }, []);

  // A new groove is kept as a draft after every change (a few hundred bytes); a saved one is only changed by Save.
  useEffect(() => { if (!editId) saveDraft(st.grid); }, [st.grid, editId]);

  // Open a saved groove for editing.
  useEffect(() => {
    if (!songId) return;
    let alive = true;
    void songStore.getSong(songId).then((s) => {
      if (!alive) return;
      if (!s || !isEditorSong(s)) { setLoadMsg("This groove is not in your library any more."); return; }
      setReady(true);
      const notes = s.notesByDifficulty.medium ?? Object.values(s.notesByDifficulty).find((n) => n?.length) ?? [];
      const { grid, dropped } = notesToGrid(notes, s.meta);
      cleanGrid.current = grid;
      setSt(newEditor(grid));
      setTitle(s.title);
      if (dropped > 0) setLoadMsg(`${dropped} note${dropped === 1 ? "" : "s"} fell outside the groove and ${dropped === 1 ? "was" : "were"} left out.`);
    }).catch((e) => { if (alive) setLoadMsg(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [songId]);

  const stop = useCallback(() => {
    previewRef.current?.stop();
    setPlaying(false);
    setRecording(false);
    setCountIn(null);
    if (playheadRef.current) playheadRef.current.style.transform = "translateX(0)";
  }, []);
  useEffect(() => stop, [stop]);
  useEffect(() => {
    const onHide = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [stop]);

  if (!previewRef.current) {
    previewRef.current = createPreview({
      now: () => performance.now(),
      getGrid: () => stRef.current.grid,
      noteFor: (p) => noteForPiece(presetRef.current, p),
      hit: (n, v) => playHit(n, v),
      // The click is a plain blip (an unmapped note); the accent is louder.
      click: (accent) => playHit(0, accent ? 127 : 80),
      clickOn: () => clickRef.current,
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (id) => window.clearTimeout(id),
    });
  }

  // Playhead: transform only, no re-render. The view pages along when the head leaves it.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const frame = () => {
      const pv = previewRef.current;
      const head = playheadRef.current;
      const sc = scrollRef.current;
      if (pv && head && sc) {
        const cell = sc.querySelector<HTMLElement>(".gv-cell")?.offsetWidth || 48;
        const p = pv.position();
        if (recording) { const n = p < 0 ? Math.ceil(-p / STEPS_PER_BEAT) : null; setCountIn((prev) => (prev === n ? prev : n)); }
        const x = (Math.max(0, p) / (res === 8 ? 2 : 1)) * cell;
        head.style.transform = `translateX(${x}px)`;
        const label = sc.querySelector<HTMLElement>(".gv-label")?.offsetWidth ?? 0;
        if (x + label > sc.scrollLeft + sc.clientWidth - cell || x < sc.scrollLeft) sc.scrollLeft = Math.max(0, x - cell);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing, res, recording]);

  // While recording, every hit (kit, keyboard or pads) lands on the nearest step, corrected by the calibrated latency.
  useEffect(() => {
    if (!recording) return;
    startVirtualKeyboard(); // the computer keyboard plays the kit while recording (Space = kick, J = snare, K = hi-hat)
    const off = inputBus.subscribe((e) => {
      const pv = previewRef.current;
      const kit = presetRef.current;
      if (!pv || !kit) return;
      const hit = matchNote(kit, e.note);
      if (!hit) return;
      const cfg = settingsStore.get();
      const g = stRef.current.grid;
      const step = quantizeStep(pv.positionAt(e.timeStamp - (cfg.inputLatencyMs + cfg.outputLatencyMs)), totalSteps(g), resRef.current === 8 ? 2 : 1);
      if (step !== null) dispatch({ type: "record", piece: hit.piece, step, session: sessionRef.current });
    });
    return () => { off(); stopVirtualKeyboard(); };
  }, [recording, dispatch]);

  const toggleRec = () => {
    (document.activeElement as HTMLElement | null)?.blur?.(); // Space must play the kick, not press this button again
    const pv = previewRef.current!;
    if (recording) { stop(); return; }
    pv.stop();
    sessionRef.current++;
    pv.start(stepsPerBar(stRef.current.grid.beatsPerBar)); // one bar of count-in
    setRecording(true);
    setCountIn(stRef.current.grid.beatsPerBar);
    setPlaying(true);
  };

  const togglePlay = () => {
    const pv = previewRef.current!;
    if (pv.isPlaying()) { stop(); return; }
    pv.start();
    setPlaying(true);
  };

  const g = st.grid;
  const dirty = !!editId && st.grid !== cleanGrid.current;
  const perBar = stepsPerBar(g.beatsPerBar);
  const stride = res === 8 ? 2 : 1;
  const cellsPerBar = perBar / stride;
  const empty = noteCount(g) === 0;

  const rows = useMemo(() => {
    if (!kitLoaded) return [];
    const inKit = new Set(preset?.pieces.map((p) => p.id) ?? ROW_ORDER);
    const ids = ROW_ORDER.filter((p) => inKit.has(p) || stepsOf(g, p).length > 0);
    return ids.map((id) => ({ id, off: !inKit.has(id), steps: new Set(stepsOf(g, id)) }));
  }, [preset, kitLoaded, g]);

  /** The kit's pieces in grid order, for the on-screen pads shown while recording. */
  const padPieces = useMemo(() => {
    const order = (id: PieceId) => ROW_ORDER.indexOf(id);
    return [...(preset?.pieces ?? [])].sort((a, b) => order(a.id) - order(b.id));
  }, [preset]);

  const onGridClick = (e: MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-s]");
    if (!el || !ready) return;
    const piece = el.dataset.p as PieceId;
    const step = Number(el.dataset.s);
    setBar(Math.floor(step / perBar));
    const had = stepsOf(stRef.current.grid, piece).includes(step);
    dispatch({ type: "toggle", piece, step });
    const note = noteForPiece(presetRef.current, piece);
    if (!had && note !== null) playHit(note, GROOVE_VELOCITY); // hear what you placed
  };

  const openSave = () => { stop(); setSaveErr(null); setSaved(null); setSaveOpen(true); };
  const doSave = async () => {
    setSaving(true);
    setSaveErr(null);
    try {
      const song = buildEditorSong({ title, grid: st.grid });
      const rec = await songStore.saveEditorSong(song, editId ?? undefined);
      if (editId) saveProgress(dropSongBests(loadProgress(), rec.id)); // the old stars and grades belong to the old notes
      else { setEditId(rec.id); clearDraft(); }
      cleanGrid.current = st.grid;
      setTitle(rec.title);
      setSaved({ id: rec.id, title: rec.title });
    } catch (e) {
      setSaveErr(e instanceof GrooveError ? e.problems.join(" ") : e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };
  const onBack = (e: MouseEvent) => {
    if (dirty && !window.confirm("Leave without saving your changes?")) e.preventDefault();
  };

  const selBar = Math.min(bar, g.bars - 1);
  useEffect(() => { if (bar > g.bars - 1) setBar(g.bars - 1); }, [bar, g.bars]);
  const cols: number[] = [];
  for (let i = 0; i < g.bars * cellsPerBar; i++) cols.push(i * stride);
  const gridStyle = { gridTemplateColumns: `var(--gv-label) repeat(${cols.length}, var(--gv-cell))` };

  return (
    <div class={`gv${recording && padPieces.length > 0 ? " gv-recording" : ""}`}>
      <div class="gv-bar">
        <a class="ds-icon-btn gv-back" href="#/library" aria-label="Back to Songs" onClick={onBack}>←</a>
        <Button kind="play" onClick={togglePlay}>{playing ? "Stop" : "Play"}</Button>
        <IconButton label="Undo" onClick={() => dispatch({ type: "undo" })} disabled={st.past.length === 0}>↶</IconButton>
        <IconButton label="Redo" onClick={() => dispatch({ type: "redo" })} disabled={st.future.length === 0}>↷</IconButton>
        <Stepper label="Tempo" unit="BPM" disabled={recording} value={g.bpm} min={BPM_RANGE.min} max={BPM_RANGE.max} onStep={(d) => dispatch({ type: "bpm", bpm: stRef.current.grid.bpm + d })} />
        <Stepper label="Bars" unit={g.bars === 1 ? "bar" : "bars"} disabled={recording} value={g.bars} min={BARS_RANGE.min} max={BARS_RANGE.max} onStep={(d) => dispatch({ type: "bars", bars: stRef.current.grid.bars + d })} />
        <Chip selected={res === 16} onClick={() => setRes((r) => (r === 8 ? 16 : 8))}>16ths</Chip>
        <Chip selected={recording} onClick={toggleRec} disabled={!preset}>Rec</Chip>
        <Chip selected={click} onClick={() => setClick((v) => !v)}>Click</Chip>
      </div>

      <div class="gv-body">
        <div class="gv-scroll" ref={scrollRef}>
          <div class="gv-grid" style={gridStyle} role="grid" aria-label="Groove grid" onClick={onGridClick}>
            <div class="gv-corner" aria-hidden="true" />
            {Array.from({ length: g.bars }, (_, b) => (
              <button type="button" key={b} class={`gv-barhead${b === selBar ? " sel" : ""}`} style={{ gridColumn: `span ${cellsPerBar}` }} onClick={() => setBar(b)} aria-pressed={b === selBar}>
                <span class="gv-barname">Bar {b + 1}</span>
              </button>
            ))}
            {rows.map((r) => [
              <div key={`${r.id}-l`} class={`gv-label${r.off ? " off" : ""}`} role="rowheader" title={r.off ? `${pieceName(r.id)} is not on this kit` : pieceName(r.id)}>{laneLabel(r.id)}</div>,
              ...cols.map((s) => {
                const on = r.steps.has(s);
                const tail = stride === 2 && r.steps.has(s + 1);
                const inBar = Math.floor(s / perBar) === selBar;
                const beat = s % STEPS_PER_BEAT === 0;
                const cls = `gv-cell${on ? " on" : ""}${tail ? " tail" : ""}${inBar ? " selbar" : ""}${beat ? " beat" : ""}${s % perBar === 0 ? " barstart" : ""}`;
                return <div key={`${r.id}-${s}`} class={cls} role="gridcell" aria-selected={on} data-p={r.id} data-s={s} />;
              }),
            ])}
            <div class="gv-playhead" ref={playheadRef} aria-hidden="true" style={{ display: playing ? "block" : "none" }} />
          </div>
        </div>

        <div class="gv-tools" role="group" aria-label="Groove tools">
          <Button kind="primary" onClick={openSave} disabled={empty || !ready}>Save</Button>
          <button type="button" class="ds-btn gv-tool" onClick={() => dispatch({ type: "clearBar", bar: selBar })}>Clear bar</button>
          <button type="button" class="ds-btn gv-tool" onClick={() => { dispatch({ type: "copyBar", bar: selBar }); setBar(Math.min(selBar + 1, BARS_RANGE.max - 1)); }}>Copy to next</button>
          <button type="button" class="ds-btn gv-tool" onClick={() => dispatch({ type: "repeatBar", bar: selBar })}>Repeat to end</button>
          <button type="button" class="ds-btn gv-tool" onClick={() => dispatch({ type: "clearAll" })} disabled={empty}>Clear all</button>
        </div>
      </div>
      {recording && padPieces.length > 0 && <PadRow lanes={padPieces} />}
      {recording && countIn !== null && <p class="gv-hint gv-rec" role="status">Count-in: {countIn}. Then play your kit or tap the pads; hits snap to the grid.</p>}
      {empty && !loadMsg && !recording && <p class="gv-hint">Tap a square to place a note. Play loops what you built.</p>}
      {loadMsg && <p class="gv-hint gv-msg" role="status">{loadMsg}</p>}
      {saveOpen && (
        <Dialog
          title={saved ? "Saved" : editId ? "Save changes" : "Save groove"}
          actions={saved ? (
            <>
              <Button onClick={() => setSaveOpen(false)}>Keep editing</Button>
              <a class="ds-btn ds-btn-play ds-link" href={`#/song/${encodeURIComponent(saved.id)}`}>Play it</a>
            </>
          ) : (
            <>
              <Button onClick={() => setSaveOpen(false)} disabled={saving}>Cancel</Button>
              <Button kind="primary" onClick={() => void doSave()} disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
            </>
          )}
        >
          {saved ? (
            <p class="gv-dlg">"{saved.title}" is in Songs, marked Mine.</p>
          ) : (
            <div class="gv-dlg">
              <label class="gv-name">
                <span>Name</span>
                <input type="text" value={title} maxLength={TITLE_MAX} onInput={(e) => setTitle((e.currentTarget as HTMLInputElement).value)} />
              </label>
              {editId && <p class="gv-warn">Saving changes resets this groove's best score.</p>}
              {saveErr && <p class="gv-warn" role="alert">{saveErr}</p>}
            </div>
          )}
        </Dialog>
      )}
      <span class="gv-sr" aria-live="polite">{totalSteps(g)} steps, {noteCount(g)} notes</span>
    </div>
  );
}
