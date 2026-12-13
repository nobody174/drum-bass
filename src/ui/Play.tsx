import { useEffect, useRef, useState } from "preact/hooks";
import { remapToKit } from "../chart/remap";
import { createTransport, getSharedAudioContext, type TransportImpl } from "../audio/transportImpl";
import { Judge, type JudgeSummary } from "../game/judge";
import { createWaitMode, snapLoopToBeats, type PassStats, type WaitHit, type WaitMode } from "../game";
import { settingsStore, TIMING_WINDOWS } from "../settings/store";
import { applyPalette } from "../settings/palette";
import { buildTimeline, songTempo, type Timeline } from "../game/timeline";
import { kitStore, matchNote, type KitPiece, type KitPreset, type PieceId } from "../kit";
import { inputBus, startVirtualKeyboard, stopVirtualKeyboard, useWebMidi } from "../midi";
import { kitChip } from "../home/homeModel";
import { kitLinkAction, padsVisible } from "./play/kitLink";
import type { Phase } from "./play/phase";
import { PlayHud } from "./play/PlayHud";
import { LAYOUT } from "../tokens";
import { createLanesRenderer } from "../render/lanes";
import { createKitViewRenderer, type PlayRenderer } from "../render/kitView";
import { loadSong } from "../lessons/loadSong";
import { bestFor } from "../storage/songs";
import Results from "./Results";
import { silentStem } from "./play/silentWav";
import { PadRow } from "./play/PadRow";
import { MAX_RATE, MIN_RATE } from "./play/practice";
import { PracticeDock } from "./play/PracticeDock";
import { isRankedRun, parseDisplayMode, loadApproach, loadDisplayMode, parseParams, pieceName, saveApproach, saveDisplayMode, type DisplayMode, type PlayParams } from "./play/params";
import {
  clampRate, detectWrap, loopInside, rateNoticeText, waitLimit, hiddenFlags, waitTransportAction, hiddenToParam, isPracticeRun, passLabel, rateLabel, sanitizeHidden, savePractice, snapToBeat, stepRate, toggleHidden,
} from "./play/practice";
import { clampApproach, stepApproach, MIN_APPROACH_SEC, MAX_APPROACH_SEC } from "../render/kitGeometry";
import { loadPlayLook, savePlayLook, subscribePlayLook, type PlayLook } from "../settings/playLook";
import { gradeSoFar } from "./play/hudModel";
import { START_TIMEOUT_MS, startCopy, unlockAudio, watchStart } from "./play/startAudio";
import "../styles/play.css";

/** Time after the last note before the run ends on its own (audio may carry on with an outro). */
const END_TAIL_SEC = 2.5;
/** Receipt-delay compensation is clamped so a stale timestamp can never move a hit far. */
const MAX_COMP_SEC = 0.1;

interface Session {
  transport: TransportImpl;
  judge: Judge;
  timeline: Timeline;
  /** Per-frame hook for the active renderer: advances scoring and returns song time. */
  tick: () => number;
  countIn: { beats: number; beatSec: number } | undefined;
  params: PlayParams;
  bpm: number;
  prevBest: number;
  /** Song title (for the run history). */
  title: string;
  /** Click-only runs are practice and never recorded as a best. */
  ranked: boolean;
  /** Chart seconds the progress bar and loop handles span (last note + tail). */
  songLen: number;
  tempo: { points: { timeSec: number; bpm: number }[]; beatsPerBar: number };
  laneIds: PieceId[];
  wait: WaitMode | null;
  /** Hits (song time) not yet seen by the wait-mode machine. */
  waitHits: WaitHit[];
  /** Lane flags for the renderers (read live). */
  hiddenFlags: Uint8Array;
  requiredFlags: Uint8Array;
  /** Previous frame's song time and wrap counter, for synchronous loop-wrap detection in tick(). */
  prevT: number;
  wrapsSeen: number;
  passNo: number;
}

/** Synchronous loop wrap counter of the transport (increments exactly when songTime wraps). */
const wrapsOf = (t: TransportImpl): number | undefined => (typeof t.loopWraps === "number" ? t.loopWraps : undefined);

interface RunFlags {
  started: boolean;
  minRate: number;
  maxRate: number;
  wait: boolean;
  loopPasses: number;
  loopUsed: boolean;
  hiddenUsed: boolean;
}
export interface PracticeInfo {
  active: boolean;
  minRate: number;
  maxRate: number;
  wait: boolean;
  loopPasses: number;
  hidden: string[];
  /** Run ended from a loop / wait session: stats are cumulative over the passes played. */
  loopSession: boolean;
  lastPass: PassStats | null;
}
const freshFlags = (wait: boolean): RunFlags => ({ started: false, minRate: 1, maxRate: 1, wait, loopPasses: 0, loopUsed: false, hiddenUsed: false });

/** Writes some `?key=value` params into the address bar without a hashchange (which would rebuild the run). */
function writeParamsToUrl(patch: Record<string, string | null>): void {
  try {
    const h = location.hash;
    const q = h.indexOf("?");
    const base = q < 0 ? h : h.slice(0, q);
    const params = new URLSearchParams(q < 0 ? "" : h.slice(q + 1));
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) params.delete(k);
      else params.set(k, v);
    }
    history.replaceState(history.state, "", `${location.pathname}${location.search}${base}?${params.toString()}`);
  } catch {
    /* ignore */
  }
}

/** Keeps `?v=` in the address bar in sync without a hashchange (which would rebuild the run). */
function writeDisplayToUrl(mode: DisplayMode): void {
  writeParamsToUrl({ v: mode });
}

export default function Play({ songId, query }: { songId: string; query: URLSearchParams }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<string | null>(null);
  const [lanes, setLanes] = useState<readonly KitPiece[]>([]);
  const [summary, setSummary] = useState<JudgeSummary | null>(null);
  const [run, setRun] = useState(0);
  const [sessVer, setSessVer] = useState(0);
  const [display, setDisplay] = useState<DisplayMode>(() => parseDisplayMode(query.get("v")) ?? loadDisplayMode());
  const approachRef = useRef(query.get("a") ? clampApproach(Number(query.get("a"))) : loadApproach());
  const [approach, setApproachState] = useState(approachRef.current);
  const rendererRef = useRef<PlayRenderer | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<Phase>("loading");
  const sess = useRef<Session | null>(null);
  const presetRef = useRef<KitPreset | null>(null);
  // Practice state: refs are the source of truth for callbacks, state mirrors them for rendering.
  const practiceRef = useRef<{ rate: number; hidden: Set<PieceId> }>({ rate: 1, hidden: new Set() });
  const practiceKeyRef = useRef("");
  const loopRef = useRef<{ a: number | null; b: number | null }>({ a: null, b: null });
  const flagsRef = useRef<RunFlags>(freshFlags(false));
  const holdRef = useRef(false);
  const resumingRef = useRef(false);
  const finishRef = useRef<() => void>(() => {});
  const promptRef = useRef("");
  const toastTimer = useRef(0);
  const [rate, setRateState] = useState(1);
  const pendingRate = useRef<number | null>(null);
  const rateTok = useRef(0);
  const [ratePending, setRatePending] = useState<number | null>(null);
  const [rateNote, setRateNote] = useState("");
  const [hidden, setHiddenState] = useState<ReadonlySet<PieceId>>(new Set());
  const [loop, setLoopState] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const [waitOn, setWaitOnState] = useState(false);
  const waitOnRef = useRef(false);
  const setWaitOn = (v: boolean) => {
    waitOnRef.current = v;
    setWaitOnState(v);
  };
  const [prompt, setPrompt] = useState("");
  const [toast, setToast] = useState("");
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [forcePads, setForcePads] = useState(false);
  const [kitLost, setKitLost] = useState(false);
  const midi = useWebMidi();
  const kitConnected = kitChip(midi.status, midi.inputs, midi.selectedId).state === "connected";
  const kitWas = useRef(false);
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const [practice, setPractice] = useState<PracticeInfo | null>(null);
  const [look, setLook] = useState<PlayLook>(loadPlayLook);
  useEffect(() => subscribePlayLook(setLook), []);
  // Start button: a tap that never gets audio going is noticed (watchdog) and offered again, then a reload.
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);
  const [stuckTries, setStuckTries] = useState(0);
  const startTry = useRef(0);
  const lockRef = useRef<WakeLockSentinel | null>(null);
  const keepAwakeRef = useRef(true);
  const queryStr = query.toString();

  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  function flashToast(text: string): void {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2400);
  }

  /** Highlights the pieces wait mode asks for (renderer ring/lane + the "Hit:" prompt). Only touches state on change. */
  function showRequired(s: Session, pieces: readonly PieceId[]): void {
    s.requiredFlags.fill(0);
    for (const p of pieces) {
      const i = s.laneIds.indexOf(p);
      if (i >= 0) s.requiredFlags[i] = 1;
    }
    rendererRef.current?.setRequired(pieces.length ? s.requiredFlags : null);
    const text = pieces.length ? `Hit: ${pieces.map(pieceName).join(" + ")}` : "";
    if (text !== promptRef.current) {
      promptRef.current = text;
      setPrompt(text);
    }
  }

  /** Per-frame wait-mode driver: parks the transport at the note, resumes when the pieces were hit. */
  function runWait(s: Session, t: number): void {
    const wm = s.wait!;
    const hits = s.waitHits;
    const res = wm.update(t, s.judge.pendingNotes(64, waitLimit(loopRef.current.b !== null && loopRef.current.a !== null ? loopRef.current.b : null)), hits);
    hits.length = 0;
    for (const n of res.completed) s.judge.resolveWaited(n.piece, n.timeSec);
    const act = waitTransportAction(res.action, holdRef.current, s.transport.state, resumingRef.current);
    if (res.action === "hold") {
      if (act === "pause") {
        holdRef.current = true;
        s.transport.pause();
        if (res.holdAtSec !== null && Math.abs(s.transport.songTime - res.holdAtSec) > 0.005) s.transport.seek(res.holdAtSec);
      }
      showRequired(s, res.requiredPieces);
      return;
    }
    showRequired(s, []);
    if (act === "resume") {
      resumingRef.current = true;
      s.transport.play({}).then(
        () => { resumingRef.current = false; holdRef.current = false; },
        (e) => { resumingRef.current = false; setError(e instanceof Error ? e.message : String(e)); go("error"); },
      );
    }
  }

  /**
   * Synchronous wrap check (tick and input handler): detects the wrap from the transport counter, closes the pass and
   * returns the post-wrap song time. Also repairs a loop the transport disarmed (playhead already past the loop end).
   */
  function checkWrap(s: Session, t0: number): number {
    let t = t0;
    const lp = loopRef.current;
    const active = lp.a !== null && lp.b !== null;
    const wraps = wrapsOf(s.transport);
    if (detectWrap(active, s.prevT, t, s.wrapsSeen, wraps)) {
      applyWrap(s, lp.a!, lp.b!);
      t = s.transport.songTime;
    } else if (active && t >= lp.b! + 0.1) {
      // Safety net: the loop was disarmed (e.g. resumed at/after B). Wrap by hand so the player is never stuck outside it.
      s.transport.seek(lp.a!);
      s.transport.setLoop(lp.a!, lp.b!);
      applyWrap(s, lp.a!, lp.b!);
      t = s.transport.songTime;
    }
    const w = wrapsOf(s.transport);
    if (w !== undefined) s.wrapsSeen = w;
    s.prevT = t;
    return t;
  }

  /** Loop wrap seen by tick(): finish the pass and start a clean one in the SAME frame, before judge.update. */
  function applyWrap(s: Session, a: number, b: number): void {
    s.judge.resetFrom(a, { passEnd: b });
    s.wait?.reset();
    s.waitHits.length = 0;
    holdRef.current = false;
    showRequired(s, []);
    rendererRef.current?.setCombo(0);
    s.passNo++;
    flagsRef.current.loopPasses = Math.max(flagsRef.current.loopPasses, s.passNo);
    const lastPass = s.judge.lastPass();
    flashToast(lastPass && lastPass.resolved > 0 ? passLabel(s.passNo, lastPass.accuracy) : "Pass " + s.passNo);
  }

  const persist = () => {
    const pr = practiceRef.current;
    savePractice(songId, { rate: pr.rate, wait: waitOnRef.current, hidden: [...pr.hidden] });
    writeParamsToUrl({ r: String(pr.rate), w: waitOnRef.current ? "1" : "0", h: pr.hidden.size ? hiddenToParam(pr.hidden) : null });
  };

  /** Applies the rate the transport really renders: judge, flags, saved settings. Never called with a refused rate. */
  function applyEffectiveRate(s: Session, requested: number, effective: number): void {
    const r = Math.min(MAX_RATE, Math.max(MIN_RATE, effective));
    practiceRef.current.rate = r;
    setRateState(r);
    s.judge.setRate(r);
    const f = flagsRef.current;
    if (f.started) {
      f.minRate = Math.min(f.minRate, r);
      f.maxRate = Math.max(f.maxRate, r);
    }
    const note = rateNoticeText(requested, r, s.transport.rateLimit?.reason);
    setRateNote(note ?? "");
    if (note) flashToast(note);
    persist();
  }

  /**
   * Speed change. Taps coalesce: every tap steps from the pending target (ten taps from 100% reach 50%) and calls
   * transport.setRate (which debounces and keeps only the newest). Judge, flags and saved rate follow only when the
   * NEWEST request resolves, with the effective rate it returns.
   */
  const changeRate = async (next: number) => {
    const s = sess.current;
    const r = clampRate(next);
    if (!s) return;
    if (pendingRate.current === null && Math.abs(r - practiceRef.current.rate) < 1e-6) return;
    pendingRate.current = r;
    setRatePending(r);
    const tok = ++rateTok.current;
    try {
      const res = (await s.transport.setRate(r)) as unknown;
      if (tok !== rateTok.current || sess.current !== s) return; // a newer tap superseded this one
      pendingRate.current = null;
      setRatePending(null);
      applyEffectiveRate(s, r, typeof res === "number" && Number.isFinite(res) ? res : r);
    } catch (e) {
      if (tok !== rateTok.current || sess.current !== s) return;
      pendingRate.current = null;
      setRatePending(null);
      flashToast("Speed change failed: " + (e instanceof Error ? e.message : String(e)));
    }
  };
  const nudgeRate = (dir: 1 | -1) => changeRate(stepRate(pendingRate.current ?? practiceRef.current.rate, dir));

  const togglePiece = (piece: PieceId) => {
    const s = sess.current;
    if (!s) return;
    const next = toggleHidden(practiceRef.current.hidden, piece, s.laneIds);
    if (next.size === practiceRef.current.hidden.size) {
      flashToast("Keep at least one piece visible");
      return;
    }
    practiceRef.current.hidden = next;
    s.judge.setHiddenPieces(next);
    hiddenFlags(s.laneIds, next, s.hiddenFlags);
    rendererRef.current?.setHidden(s.hiddenFlags);
    setHiddenState(new Set(next));
    if (flagsRef.current.started) flagsRef.current.hiddenUsed = true;
    persist();
  };

  /** Applies a validated loop: transport loop, renderer region, and a clean judge pass. */
  const commitLoop = (a: number, b: number) => {
    const s = sess.current;
    if (!s) return;
    const r = snapLoopToBeats(a, b, s.songLen, s.tempo.points, { minLenSec: 1 });
    if (!r) {
      flashToast("Loop must be at least 1 second");
      return;
    }
    loopRef.current = { a: r.startSec, b: r.endSec };
    setLoopState({ a: r.startSec, b: r.endSec });
    s.transport.setLoop(r.startSec, r.endSec);
    rendererRef.current?.setLoop(r.startSec, r.endSec);
    if (flagsRef.current.started) flagsRef.current.loopUsed = true;
    // Start the first pass cleanly: jump into the loop when the playhead is outside it.
    const t = s.transport.songTime;
    // The transport arms the loop from its audio position, which is ahead of the heard time by latency x rate.
    const inside = loopInside(t, r.startSec, r.endSec, s.transport.outputLatencySec, practiceRef.current.rate);
    if (!inside) s.transport.seek(r.startSec);
    s.wrapsSeen = wrapsOf(s.transport) ?? 0;
    s.prevT = inside ? t : r.startSec;
    s.passNo = 0;
    s.judge.resetFrom(inside ? t : r.startSec);
    s.wait?.reset();
    s.waitHits.length = 0;
    holdRef.current = false;
    showRequired(s, []);
    rendererRef.current?.setCombo(0);
  };
  const setLoopA = () => {
    const s = sess.current;
    if (!s) return;
    const a = snapToBeat(Math.max(0, s.transport.songTime), s.tempo.points);
    const b = loopRef.current.b;
    if (b !== null && b - a >= 1) commitLoop(a, b);
    else clearLoop(a);
  };
  const setLoopB = () => {
    const s = sess.current;
    const a = loopRef.current.a;
    if (!s || a === null) return;
    commitLoop(a, snapToBeat(Math.max(0, s.transport.songTime), s.tempo.points));
  };
  /** Dragging A while no B exists: only the marker moves, no loop is created. */
  const moveMarkerA = (a: number) => {
    const s = sess.current;
    if (!s) return;
    clearLoop(snapToBeat(Math.max(0, Math.min(a, s.songLen)), s.tempo.points));
  };
  /** Clears the active loop. With `keepA` only the A marker stays (waiting for B). */
  function clearLoop(keepA: number | null = null): void {
    const s = sess.current;
    s?.transport.setLoop(null);
    if (s) s.wrapsSeen = wrapsOf(s.transport) ?? 0;
    rendererRef.current?.setLoop(null);
    loopRef.current = { a: keepA, b: null };
    setLoopState({ a: keepA, b: null });
  }

  // Build everything for one run. `run` changes on Retry.
  useEffect(() => {
    let alive = true;
    let transport: TransportImpl | null = null;
    let offEnded: (() => void) | null = null;
    go("loading");
    setSummary(null);
    setError(null);
    startingRef.current = false;
    setStarting(false);
    setStuckTries(0);
    startTry.current++;
    startVirtualKeyboard();

    /** `early`: leaving a loop / wait session by hand: only notes up to the last played position are scored. */
    const finishRun = (early = false) => {
      const s = sess.current;
      if (!alive || !s || phaseRef.current === "results") return;
      if (early) s.judge.finishAt(s.transport.songTime);
      else s.judge.finish();
      s.transport.pause();
      rendererRef.current?.stop();
      const f = flagsRef.current;
      setPractice({
        active: isPracticeRun(f), minRate: f.minRate, maxRate: f.maxRate, wait: f.wait, loopPasses: f.loopPasses,
        hidden: f.hiddenUsed ? [...practiceRef.current.hidden].map(pieceName) : [],
        loopSession: early, lastPass: early ? (s.judge.lastPass() ?? s.judge.snapshot()) : null,
      });
      setSummary(s.judge.summary());
      go("results");
    };
    finishRef.current = () => finishRun(true);

    (async () => {
      try {
        const [song, storedPreset] = await Promise.all([loadSong(songId), kitStore.ensureDefault()]);
        if (!alive) return;
        // Settings are read once per run: changes made in Settings apply to the next run.
        const cfg = settingsStore.get();
        const preset = applyPalette(storedPreset, cfg.colorblindPalette);
        if (!song) throw new Error("This song is not in your library any more.");
        presetRef.current = preset;
        const present = (["easy", "medium", "hard", "expert"] as const).filter((d) => (song.notesByDifficulty[d]?.length ?? 0) > 0);
        const params = parseParams(new URLSearchParams(queryStr), [...present], song.audio.map((a) => a.role));
        const mapped = remapToKit(song.notesByDifficulty[params.difficulty] ?? [], preset);
        const timeline = buildTimeline(mapped.notes, preset);
        if (timeline.notes.length === 0) throw new Error("This difficulty has no notes that fit your kit.");
        setLanes(timeline.lanes);

        const laneIndex = new Map(timeline.lanes.map((l, i) => [l.id, i]));
        const laneIds = timeline.lanes.map((l) => l.id);
        // Practice settings: from the address bar when the song/link changes, kept across Restart and Retry.
        const pkey = `${songId}|${queryStr}`;
        if (practiceKeyRef.current !== pkey) {
          practiceKeyRef.current = pkey;
          practiceRef.current = { rate: params.rate, hidden: new Set(params.hidden) };
          loopRef.current = { a: null, b: null };
        }
        const hiddenNow = sanitizeHidden([...practiceRef.current.hidden], laneIds);
        practiceRef.current.hidden = hiddenNow;
        const rateNow = practiceRef.current.rate;
        const waitNow = params.wait;
        flagsRef.current = freshFlags(waitNow);
        holdRef.current = false;
        resumingRef.current = false;
        promptRef.current = "";
        setPrompt("");
        setRateState(rateNow);
        setHiddenState(new Set(hiddenNow));
        setLoopState({ ...loopRef.current });
        setWaitOn(waitNow);
        const judge = new Judge(timeline.notes, {
          windows: TIMING_WINDOWS[cfg.timingPreset],
          latencyMs: cfg.inputLatencyMs,
          rate: rateNow,
          mode: waitNow ? "wait" : "play",
          hiddenPieces: hiddenNow,
          onEvent: (e) => {
            const li = laneIndex.get(e.piece);
            if (li !== undefined) rendererRef.current?.judgement(li, e.kind);
            if (e.kind !== "stray") rendererRef.current?.setCombo(e.combo);
          },
        });
        transport = createTransport();
        transport.outputLatencySec = cfg.outputLatencyMs / 1000;
        transport.setMetronome(cfg.metronomeDuringPlay);
        // The delay lines the chart up with its audio; without audio there is nothing to line up with (and a long delay would cut the silence short).
        await transport.load(song.audio.length ? song.audio : [silentStem(timeline.lastTime + END_TAIL_SEC + 2)], { delayMs: song.audio.length ? song.meta.delayMs + song.offsetMs : 0 });
        if (!alive) return;
        const tempo = songTempo(song.meta, timeline.notes);
        transport.setClickTrack({ points: tempo.points, beatsPerBar: tempo.beatsPerBar });
        transport.setMix(params.mix);
        // Skip the render (and the transport's debounce) when it is already at the wanted rate.
        if (Math.abs(transport.rate - rateNow) > 1e-6) {
          const effRes = (await transport.setRate(rateNow)) as unknown;
          if (!alive) return;
          const eff = typeof effRes === "number" && Number.isFinite(effRes) ? effRes : rateNow;
          const note = rateNoticeText(rateNow, eff, transport.rateLimit?.reason);
          if (note) {
            // The device could not render the requested speed: judge, URL and saved settings follow what is really playing.
            practiceRef.current.rate = eff;
            judge.setRate(eff);
            setRateState(eff);
            setRateNote(note);
            persist();
          } else setRateNote("");
        } else setRateNote("");
        const songLen = timeline.lastTime + END_TAIL_SEC;
        const lp = loopRef.current;
        if (lp.a !== null && lp.b !== null) transport.setLoop(lp.a, lp.b);
        else transport.setLoop(null);

        const countIn = params.countIn > 0 ? { beats: params.countIn, beatSec: 60 / tempo.startBpm } : undefined;
        const tick = () => {
          const s = sess.current;
          if (!s) return 0;
          let t = s.transport.songTime;
          if (phaseRef.current === "playing") {
            t = checkWrap(s, t);
            if (s.wait && t >= 0) runWait(s, t);
            s.judge.update(t);
            if (t > s.timeline.lastTime + END_TAIL_SEC) finishRun();
          }
          return t;
        };
        sess.current = {
          transport, judge, timeline, tick, countIn, params, bpm: tempo.startBpm, prevBest: bestFor(song, params.difficulty), title: song.title, ranked: isRankedRun(params.mix, song.format),
          songLen, tempo: { points: tempo.points, beatsPerBar: tempo.beatsPerBar }, laneIds,
          wait: waitNow ? createWaitMode() : null, waitHits: [],
          hiddenFlags: hiddenFlags(laneIds, hiddenNow), requiredFlags: new Uint8Array(laneIds.length),
          prevT: 0, wrapsSeen: wrapsOf(transport) ?? 0, passNo: 0,
        };
        offEnded = transport.onEnded(() => finishRun());
        setSessVer((n) => n + 1); // the renderer effect picks the session up
        go("ready");
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : String(e));
        go("error");
      }
    })();

    return () => {
      alive = false;
      offEnded?.();
      window.clearTimeout(toastTimer.current);
      rendererRef.current?.destroy();
      rendererRef.current = null;
      transport?.dispose();
      sess.current = null;
      stopVirtualKeyboard();
    };
  }, [songId, queryStr, run]);

  // Renderer: created per (display mode, session). Switching only swaps this; transport and judge keep running.
  useEffect(() => {
    const s = sess.current;
    const canvas = canvasRef.current;
    const preset = presetRef.current;
    if (!s || !canvas || !preset || sessVer === 0) return;
    const common = {
      notes: { times: s.timeline.times, laneOf: s.timeline.laneOf, state: s.judge.state },
      durationSec: s.timeline.lastTime + END_TAIL_SEC,
      reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
      countIn: s.countIn,
      gutter: LAYOUT.gutter,
    };
    const r: PlayRenderer = display === "kit"
      ? createKitViewRenderer(canvas, { ...common, pieces: preset.pieces, lanes: s.timeline.lanes, approachSec: approachRef.current })
      : createLanesRenderer(canvas, { ...common, lanes: s.timeline.lanes, perspective: look.lanes === "highway", reducedEffects: look.reducedEffects });
    r.setCombo(s.judge.combo);
    r.setHidden(s.hiddenFlags);
    const lp = loopRef.current;
    if (lp.a !== null && lp.b !== null) r.setLoop(lp.a, lp.b);
    r.setRequired(promptRef.current ? s.requiredFlags : null);
    r.setPaused(phaseRef.current === "paused");
    rendererRef.current = r;
    r.start(s.tick);
    if (phaseRef.current === "results") r.stop();
    return () => {
      r.destroy();
      if (rendererRef.current === r) rendererRef.current = null;
    };
    // look: kit view ignores it, so only the lanes renderer is rebuilt when Highway/Flat or effects change.
  }, [display, sessVer, display === "kit" ? "" : `${look.lanes}|${look.reducedEffects}`]);

  const switchDisplay = () => {
    const next: DisplayMode = display === "kit" ? "lanes" : "kit";
    saveDisplayMode(next);
    writeDisplayToUrl(next);
    setDisplay(next);
  };

  const nudgeApproach = (dir: 1 | -1) => {
    const v = stepApproach(approachRef.current, dir);
    approachRef.current = v;
    setApproachState(v);
    saveApproach(v);
    rendererRef.current?.setApproach?.(v);
  };

  // Live input: pads, keyboard and MIDI all arrive through the bus.
  useEffect(() => {
    return inputBus.subscribe((e) => {
      const s = sess.current;
      const preset = presetRef.current;
      if (!s || !preset || phaseRef.current !== "playing") return;
      const m = matchNote(preset, e.note);
      if (!m) return;
      // Song time at receipt, minus how long the event waited before reaching us (0 for taps and keys).
      const waited = Math.min(MAX_COMP_SEC, Math.max(0, (performance.now() - e.timeStamp) / 1000));
      // Song time runs in chart seconds: a real-time delay covers `rate` chart seconds.
      // A hit right after a wrap must be judged against the NEW pass: run the wrap check first.
      const at = checkWrap(s, s.transport.songTime) - waited * practiceRef.current.rate;
      s.judge.hit(m.piece, at);
      if (s.wait) s.waitHits.push({ piece: m.piece, songTime: at });
    });
  }, []);

  // Wake lock while playing; auto-pause when the tab is hidden.
  useEffect(() => {
    const release = () => {
      void lockRef.current?.release().catch(() => {});
      lockRef.current = null;
    };
    let acquiring = false;
    let alive = true;
    const acquire = async () => {
      try {
        if (keepAwakeRef.current && phaseRef.current === "playing" && !lockRef.current && !acquiring && document.visibilityState === "visible") {
          acquiring = true;
          const lock = (await navigator.wakeLock?.request("screen")) ?? null;
          acquiring = false;
          // The phase may have changed while the request was pending: do not keep a lock we no longer need.
          if (lock && (phaseRef.current !== "playing" || !alive)) void lock.release().catch(() => {});
          else lockRef.current = lock;
        }
      } catch { acquiring = false; /* not supported or denied: ignore */ }
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        if (phaseRef.current === "playing") pause();
        release();
      } else void acquire();
    };
    if (phase === "playing") {
      keepAwakeRef.current = settingsStore.get().keepAwake;
      void acquire();
    } else release();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVis);
      release();
    };
  }, [phase]);

  // Real kit unplugged during a run: pause and offer the on-screen pads. Only reads the connection state.
  useEffect(() => {
    const act = kitLinkAction(kitWas.current, kitConnected, phaseRef.current);
    if (kitConnected) kitWas.current = true;
    if (act === "lost") {
      if (phaseRef.current === "playing") pause();
      setKitLost(true);
    } else if (act === "back") setKitLost(false);
  }, [kitConnected]);

  const start = async () => {
    const s = sess.current;
    if (!s || startingRef.current || phaseRef.current !== "ready") return;
    // Inside the tap, before anything is awaited: resume the audio context and play one silent sample.
    try {
      unlockAudio(getSharedAudioContext());
    } catch {
      /* no Web Audio: play() below reports it */
    }
    const myTry = ++startTry.current;
    const enterPlaying = () => {
      if (sess.current !== s || phaseRef.current !== "ready") return;
      startingRef.current = false;
      setStarting(false);
      setStuckTries(0);
      rendererRef.current?.setPaused(false);
      go("playing");
      // A late start can land while the app is in the background: pause at once, like leaving the app mid-song.
      if (document.visibilityState === "hidden") pause();
    };
    startingRef.current = true;
    setStarting(true);
    try {
      // play() must run synchronously inside this tap so the browser lets audio start.
      const f = flagsRef.current;
      f.started = true;
      f.minRate = f.maxRate = practiceRef.current.rate;
      f.hiddenUsed = practiceRef.current.hidden.size > 0;
      f.loopUsed = loopRef.current.a !== null && loopRef.current.b !== null;
      const outcome = await watchStart(s.transport.play({ countInBeats: s.params.countIn, bpm: s.bpm }), {
        timeoutMs: START_TIMEOUT_MS,
        isRunning: () => s.transport.state === "playing",
        onLateStart: enterPlaying,
      });
      // A newer tap, a new run, or an earlier stuck start that has since begun playing: nothing to report.
      if (myTry !== startTry.current || phaseRef.current !== "ready") return;
      if (outcome === "started") {
        enterPlaying();
        return;
      }
      startingRef.current = false;
      setStarting(false);
      if (outcome === "stuck") setStuckTries((n) => n + 1);
    } catch (e) {
      if (myTry !== startTry.current) return;
      startingRef.current = false;
      setStarting(false);
      setError(e instanceof Error ? e.message : String(e));
      go("error");
    }
  };

  function pause() {
    const s = sess.current;
    if (!s || phaseRef.current !== "playing") return;
    s.transport.pause();
    holdRef.current = false; // wait mode re-evaluates (and re-holds) after Resume
    showRequired(s, []);
    rendererRef.current?.setPaused(true);
    go("paused");
  }

  const resume = async () => {
    const s = sess.current;
    if (!s) return;
    try {
      await s.transport.play({});
      rendererRef.current?.setPaused(false);
      go("playing");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      go("error");
    }
  };

  // A fresh run is the simplest way to reset judge state and renderer together (audio is decoded again).
  const restart = () => setRun((n) => n + 1);

  const back = () => {
    location.hash = `#/song/${encodeURIComponent(songId)}`;
  };

  const live = phase === "ready" || phase === "playing" || phase === "paused";
  const showPads = live && padsVisible(kitConnected, forcePads);
  const closePractice = () => setPracticeOpen(false);
  const copy = startCopy(stuckTries, starting);

  return (
    <div class="play">
      {/* With the Practice drawer open the canvas sits beside it (the view re-fits), so no lane or piece is covered. */}
      <div class={live && practiceOpen ? "pl-field pl-drawer-open" : "pl-field"}>
        <canvas key={display} ref={canvasRef} aria-label={display === "kit" ? "Notes on the kit" : "Falling notes"} />
        {live && (
          <PlayHud
            getCombo={() => sess.current?.judge.combo ?? 0}
            getScore={() => {
              const j = sess.current?.judge;
              if (!j) return { score: 0, grade: null };
              const sm = j.summary();
              return { score: sm.score, grade: gradeSoFar(sm) };
            }}
            reducedMotion={reducedMotion}
            showPause={phase === "playing"}
            showTools
            display={display}
            practiceOpen={practiceOpen}
            onPause={pause}
            onSwitchDisplay={switchDisplay}
            onPractice={() => setPracticeOpen((o) => !o)}
          />
        )}
        {toast && <div class="pl-toast" role="status">{toast}</div>}
        {prompt && phase === "playing" && <div class="pl-wait" role="status">{prompt}</div>}
        {sess.current && live && practiceOpen && (
          <PracticeDock
            getTime={() => sess.current?.transport.songTime ?? 0}
            durationSec={sess.current.songLen}
            rate={rate}
            onRate={changeRate}
            onStepRate={nudgeRate}
            pendingRate={ratePending}
            rateNote={rateNote}
            onMoveA={moveMarkerA}
            loopA={loop.a}
            loopB={loop.b}
            onSetA={setLoopA}
            onSetB={setLoopB}
            onClearLoop={() => clearLoop()}
            onLoopChange={commitLoop}
            lanes={lanes}
            hidden={hidden}
            onToggleHidden={togglePiece}
            wait={waitOn}
            onClose={closePractice}
            approach={display === "kit" ? { sec: approach, min: MIN_APPROACH_SEC, max: MAX_APPROACH_SEC, onNudge: nudgeApproach } : undefined}
            look={display === "kit" ? undefined : look}
            onLook={(patch) => savePlayLook(patch)}
          />
        )}
      {phase === "results" && summary && sess.current && (
        <div class="pl-results">
          <Results
            summary={summary} songId={songId} title={sess.current.title} prevBest={sess.current.prevBest} lanes={lanes}
            difficulty={sess.current.params.difficulty} ranked={sess.current.ranked} practice={practice}
            onRetry={() => setRun((n) => n + 1)} onBack={back}
          />
        </div>
      )}
      {phase === "loading" && <div class="pl-overlay"><h2>Loading...</h2></div>}
      {phase === "ready" && (
        <div class="pl-overlay">
          <h2>Ready</h2>
          {(rate !== 1 || waitOn || hidden.size > 0) && (
            <p class="pl-ctx">
              {[rate !== 1 ? `Speed ${rateLabel(rate)}` : "", waitOn ? "Wait mode" : "", hidden.size > 0 ? `${hidden.size} piece${hidden.size === 1 ? "" : "s"} hidden` : ""].filter(Boolean).join(" - ")}
            </p>
          )}
          {copy.note && <p class="pl-ctx pl-stuck" role="alert">{copy.note}</p>}
          <div class="pl-menu">
            <button class="ds-btn ds-btn-play" aria-busy={starting} onClick={() => void start()}>{copy.button}</button>
            {copy.reload && <button class="ds-btn" onClick={() => location.reload()}>Reload</button>}
            <button class="ds-btn" onClick={back}>Back</button>
          </div>
        </div>
      )}
      {phase === "paused" && !kitLost && (
        <div class="pl-overlay">
          <h2>Paused</h2>
          <div class="pl-menu">
            <button class="ds-btn ds-btn-play" onClick={() => void resume()}>Resume</button>
            <button class="ds-btn" onClick={restart}>Restart</button>
            {((loop.a !== null && loop.b !== null) || waitOn) && <button class="ds-btn" onClick={() => finishRef.current()}>Finish</button>}
            <button class="ds-btn" onClick={back}>Back</button>
          </div>
        </div>
      )}
      {kitLost && (phase === "paused" || phase === "playing") && (
        <div class="pl-overlay">
          <div class="pl-card" role="alertdialog" aria-labelledby="pl-lost-title">
            <h2 id="pl-lost-title">Kit disconnected</h2>
            <p>The run is paused. Check the USB cable, or carry on with the on-screen pads.</p>
            <div class="pl-menu">
              <button class="ds-btn ds-btn-play" onClick={() => { setForcePads(true); setKitLost(false); }}>Use on-screen pads</button>
              <button class="ds-btn" onClick={back}>Back</button>
            </div>
          </div>
        </div>
      )}
      {phase === "error" && (
        <div class="pl-overlay">
          <h2>Cannot play</h2>
          <p class="pl-err" role="alert">{error}</p>
          <div class="pl-menu">
            <button class="ds-btn ds-btn-play" onClick={() => setRun((n) => n + 1)}>Try again</button>
            <button class="ds-btn" onClick={back}>Back</button>
          </div>
        </div>
      )}
      </div>
      {showPads && <PadRow lanes={lanes} hidden={hidden} />}
    </div>
  );
}
