import { useEffect, useRef, useState } from "preact/hooks";
import type { KitPiece, PieceId } from "../../kit/types";
import { MAX_RATE, MIN_RATE, RATE_PRESETS, presetLabel, dragHandle, minLoopForHandles, movedEnough, rateLabel, secToFrac, xToSec } from "./practice";
import { pieceName } from "./params";
import type { PlayLook } from "../../settings/playLook";

export interface PracticeDockProps {
  /** Current song time in seconds (read in the bar's own RAF loop, never through state). */
  getTime: () => number;
  durationSec: number;
  rate: number;
  onRate: (rate: number) => void;
  onStepRate: (dir: 1 | -1) => void;
  /** A speed change is being rendered: the controls are disabled until the transport has the new speed. */
  pendingRate?: number | null;
  /** One-line notice, e.g. the device limits the slowest speed. */
  rateNote?: string;
  /** Dragging A while no B exists: only the marker moves. */
  onMoveA?: (a: number) => void;
  loopA: number | null;
  loopB: number | null;
  onSetA: () => void;
  onSetB: () => void;
  onClearLoop: () => void;
  /** Commit after a handle drag or keyboard nudge (Play snaps to beats and validates). */
  onLoopChange: (a: number, b: number) => void;
  lanes: readonly KitPiece[];
  hidden: ReadonlySet<PieceId>;
  onToggleHidden: (piece: PieceId) => void;
  wait: boolean;
  /** Closes the drawer (the HUD button, the close button and Escape all call this). */
  onClose: () => void;
  /** Kit view only: ring approach time controls. */
  approach?: { sec: number; min: number; max: number; onNudge: (dir: 1 | -1) => void };
  /** Lanes view only: Highway or Flat, and Reduced effects (saved, same setting as in Settings). */
  look?: PlayLook;
  onLook?: (patch: Partial<PlayLook>) => void;
}

type Drag = { which: "a" | "b"; a: number; b: number; startX: number; moved: boolean; origA: number; origB: number | null };

/** Practice drawer: slides in from the left, 320 px, over the playfield. Mounted only while open. */
export function PracticeDock(p: PracticeDockProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") p.onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const [dragState, setDragState] = useState<Drag | null>(null);
  // Handlers read the ref: a quick tap fires pointerdown and pointerup before Preact re-renders.
  const dragRef = useRef<Drag | null>(null);
  const drag = dragState;
  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };
  const trackRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const getTime = useRef(p.getTime);
  getTime.current = p.getTime;
  const dur = p.durationSec;
  const busy = p.pendingRate !== null && p.pendingRate !== undefined;
  const shown = busy ? (p.pendingRate as number) : p.rate;

  // Playhead and fill follow the song clock without re-rendering the component.
  useEffect(() => {
    let raf = 0;
    let lastFrac = -1;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const f = secToFrac(getTime.current(), dur);
      if (f === lastFrac) return;
      lastFrac = f;
      if (headRef.current) headRef.current.style.left = `${f * 100}%`;
      if (fillRef.current) fillRef.current.style.width = `${f * 100}%`;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [dur]);

  const a = drag ? drag.a : p.loopA;
  const b = drag ? drag.b : p.loopB;
  const hasLoop = a !== null && b !== null && b > a;

  const minLen = () => minLoopForHandles(dur, trackRef.current?.getBoundingClientRect().width ?? 0);

  const onDown = (which: "a" | "b") => (e: PointerEvent) => {
    if (a === null) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    // B is a placeholder while only A exists; it is never committed.
    setDrag({ which, a, b: b ?? Math.min(dur, a + 1), startX: e.clientX, moved: false, origA: a, origB: b });
  };
  const onMove = (e: PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || !trackRef.current) return;
    const moved = drag.moved || movedEnough(drag.startX, e.clientX);
    if (!moved) return;
    const r = trackRef.current.getBoundingClientRect();
    const sec = xToSec(e.clientX, r.left, r.width, dur);
    if (drag.origB === null) {
      setDrag({ ...drag, moved, a: Math.min(Math.max(0, sec), dur) });
      return;
    }
    const [na, nb] = dragHandle(drag.which, sec, drag.a, drag.b, dur, minLen());
    setDrag({ ...drag, moved, a: na, b: nb });
  };
  const onUp = () => {
    const d = dragRef.current;
    if (!d) return;
    setDrag(null);
    // A plain tap changes nothing: no commit, no pass reset, no seek.
    if (!d.moved) return;
    if (d.origB === null) p.onMoveA?.(d.a);
    else p.onLoopChange(d.a, d.b);
  };
  /** Pointer cancelled (e.g. the browser took over the gesture): revert to the previous values. */
  const onCancel = () => setDrag(null);
  const onKey = (which: "a" | "b") => (e: KeyboardEvent) => {
    if (a === null) return;
    const dir = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    const step = dir * (e.shiftKey ? 2 : 0.5);
    if (b === null) {
      p.onMoveA?.(Math.min(dur, Math.max(0, a + step)));
      return;
    }
    const [na, nb] = dragHandle(which, (which === "a" ? a : b) + step, a, b, dur, minLen());
    p.onLoopChange(na, nb);
  };

  const handle = (which: "a" | "b", sec: number) => (
    <button
      key={which}
      class={`pl-h pl-h-${which}${drag?.which === which ? " drag" : ""}`}
      style={{ left: `${secToFrac(sec, dur) * 100}%` }}
      role="slider"
      aria-label={which === "a" ? "Loop start" : "Loop end"}
      aria-valuemin={0}
      aria-valuemax={Math.round(dur)}
      aria-valuenow={Math.round(sec)}
      aria-valuetext={`${sec.toFixed(1)} seconds`}
      onPointerDown={onDown(which)}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      onKeyDown={onKey(which)}
    >
      <i>{which.toUpperCase()}</i>
    </button>
  );

  return (
    <div class="pl-drawer" role="dialog" aria-label="Practice">
      <div class="pl-drawer-head">
        <h2>Practice{p.wait ? " (wait mode)" : ""}</h2>
        <button ref={closeRef} class="pl-close" aria-label="Close practice" onClick={p.onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div class="pl-row pl-speed" role="group" aria-label="Playback speed">
        <button aria-label="Slower" disabled={shown <= MIN_RATE + 0.001} onClick={() => p.onStepRate(-1)}>-</button>
        <span class={busy ? "pl-speedval busy" : "pl-speedval"} aria-live="polite" aria-busy={busy}>
          {rateLabel(shown)}{busy && <small>Rendering...</small>}
        </span>
        <button aria-label="Faster" disabled={shown >= MAX_RATE - 0.001} onClick={() => p.onStepRate(1)}>+</button>
        {RATE_PRESETS.map((r) => (
          <button key={r} class="pl-chipbtn" aria-pressed={Math.abs(p.rate - r) < 0.001} onClick={() => p.onRate(r)}>{presetLabel(r)}</button>
        ))}
      </div>
      {p.rateNote && <div class="pl-note" role="status">{p.rateNote}</div>}
      <div class="pl-sec">
        <span class="pl-lbl">Loop A-B</span>
        <div class="pl-barwrap">
          <div class="pl-bar" ref={trackRef}>
            <div class="pl-bar-fill" ref={fillRef} />
            {hasLoop && <div class="pl-bar-loop" style={{ left: `${secToFrac(a!, dur) * 100}%`, width: `${(secToFrac(b!, dur) - secToFrac(a!, dur)) * 100}%` }} />}
            <div class="pl-bar-head" ref={headRef} />
          </div>
          {a !== null && handle("a", a)}
          {a !== null && b !== null && (drag ? drag.origB !== null : p.loopB !== null) && handle("b", b)}
        </div>
        <div class="pl-row">
          <button class="pl-chipbtn" onClick={p.onSetA}>Set A</button>
          <button class="pl-chipbtn" onClick={p.onSetB} disabled={p.loopA === null}>Set B</button>
          <button class="pl-chipbtn" onClick={p.onClearLoop} disabled={p.loopA === null && p.loopB === null}>Clear</button>
        </div>
      </div>
      <div class="pl-sec" role="group" aria-label="Show or hide pieces">
        <span class="pl-lbl">Pieces</span>
        <div class="pl-row">
          {p.lanes.map((l) => {
            const off = p.hidden.has(l.id);
            return (
              <button
                key={l.id}
                class={`pl-piece${off ? " off" : ""}`}
                style={{ "--c": l.color } as Record<string, string>}
                aria-pressed={!off}
                aria-label={`${pieceName(l.id)}: ${off ? "hidden" : "shown"}`}
                onClick={() => p.onToggleHidden(l.id)}
              >
                {pieceName(l.id)}
              </button>
            );
          })}
        </div>
      </div>
      {p.look && p.onLook && (
        <div class="pl-sec" role="group" aria-label="Lanes look">
          <span class="pl-lbl">View</span>
          <div class="pl-row">
            <button class="pl-chipbtn" aria-pressed={p.look.lanes === "highway"} onClick={() => p.onLook!({ lanes: "highway" })}>Highway</button>
            <button class="pl-chipbtn" aria-pressed={p.look.lanes === "flat"} onClick={() => p.onLook!({ lanes: "flat" })}>Flat</button>
            <button class="pl-chipbtn" aria-pressed={p.look.reducedEffects} onClick={() => p.onLook!({ reducedEffects: !p.look!.reducedEffects })}>Reduced effects</button>
          </div>
        </div>
      )}
      {p.approach && (
        <div class="pl-sec" role="group" aria-label="Ring approach time">
          <span class="pl-lbl">Approach</span>
          <div class="pl-row pl-speed">
            <button aria-label="Shorter approach time" disabled={p.approach.sec <= p.approach.min + 0.01} onClick={() => p.approach!.onNudge(-1)}>-</button>
            <span class="pl-speedval">{p.approach.sec.toFixed(1)} s</span>
            <button aria-label="Longer approach time" disabled={p.approach.sec >= p.approach.max - 0.01} onClick={() => p.approach!.onNudge(1)}>+</button>
          </div>
        </div>
      )}
    </div>
  );
}
