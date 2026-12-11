import { useEffect, useRef, useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { Button, LinkButton } from "../components";
import { clearNote, kitStore, matchNote, setNote, type KitPreset } from "../kit";
import { inputBus, startVirtualKeyboard, stopVirtualKeyboard, useWebMidi } from "../midi";
import {
  JOURNEY, clampStep, connectLine, grooveParams, loadFirstRun, nextStep, prevStep, saveFirstRun,
} from "../home/firstRun";
import { ensureDemoSong } from "../home/demoSong";
import { LearnWizard } from "./kit/LearnWizard";
import type { NoteEffect } from "./kit/learnPlan";
import { sendNote } from "./kit/VirtualPads";
import CalibrationSection from "./settings/CalibrationSection";
import { pieceName, playHref } from "./play/params";
import "./kitEditor.css";
import "../styles/firstrun.css";

/**
 * First-run journey (redesign screen 2): Connect, Check signal, Learn pads, Calibrate, First groove.
 * Every step has one main action and "Skip for now"; Back and Close work from every step, so it never traps the user.
 * Reuses the Learn-all-pads wizard and the latency calibration as they are. `?step=N` opens a step directly.
 */
export default function FirstRun({ query }: { query: URLSearchParams }) {
  const [step, setStepState] = useState(() => {
    const q = query.get("step");
    return q !== null ? clampStep(Number(q)) : loadFirstRun().step;
  });
  const cur = JOURNEY[step]!;
  const root = useRef<HTMLDivElement>(null);
  // Every step starts at the top (the Learn and Calibrate steps are taller than the screen).
  useEffect(() => { root.current?.scrollIntoView?.({ block: "start" }); }, [step]);

  /** Set once the journey is left (Close, the end, or the route changed): late async callbacks then do nothing. */
  const left = useRef(false);
  useEffect(() => () => { left.current = true; }, []);

  const go = (i: number) => {
    if (left.current) return;
    setStepState(i);
    saveFirstRun({ done: false, step: i });
  };
  /** Ends the journey (finished, skipped past the end or closed). It can be run again from Home or Kit. */
  const leave = (href = "#/") => {
    if (left.current) return;
    left.current = true;
    saveFirstRun({ done: true, step: 0 });
    location.hash = href;
  };
  const next = () => {
    const n = nextStep(step);
    if (n === null) leave();
    else go(n);
  };
  const back = () => {
    const p = prevStep(step);
    if (p !== null) go(p);
  };

  return (
    <div class="fr" ref={root}>
      <header class="fr-head">
        <ol class="fr-dots" aria-label={`Step ${step + 1} of ${JOURNEY.length}: ${cur.name}`}>
          {JOURNEY.map((s, i) => (
            <li key={s.id} class={i === step ? "now" : i < step ? "past" : ""} aria-current={i === step ? "step" : undefined}>
              <span class="fr-dot" aria-hidden="true" />
              <span class="fr-dot-name">{s.name}</span>
            </li>
          ))}
        </ol>
        <Button kind="ghost" onClick={() => leave()}>Close</Button>
      </header>
      <section class="fr-body" aria-labelledby="fr-title">
        <h1 id="fr-title" class="fr-title">{cur.title}</h1>
        <p class="fr-text">{cur.body}</p>
        {cur.id === "connect" && <ConnectStep onNext={next} onBack={back} onSkip={next} />}
        {cur.id === "signal" && <SignalStep onNext={next} onBack={back} onSkip={next} />}
        {cur.id === "learn" && <LearnStep onNext={next} onBack={back} onSkip={next} />}
        {cur.id === "calibrate" && <CalibrateStep onNext={next} onBack={back} onSkip={next} />}
        {cur.id === "groove" && <GrooveStep onBack={back} onSkip={() => leave()} onStart={(href) => leave(href)} />}
      </section>
    </div>
  );
}

interface StepProps {
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}

/** Back, "Skip for now" and the step's one main action, always in the same places. */
function Actions(props: { onBack?: () => void; onSkip: () => void; children: ComponentChildren }) {
  return (
    <div class="fr-actions">
      {props.onBack ? <Button kind="ghost" onClick={props.onBack}>Back</Button> : <span />}
      <Button onClick={props.onSkip}>Skip for now</Button>
      {props.children}
    </div>
  );
}

function ConnectStep({ onNext, onSkip }: StepProps) {
  const midi = useWebMidi();
  const device = midi.status === "ready"
    ? (midi.inputs.find((i) => i.id === midi.selectedId && i.state === "connected") ?? midi.inputs.find((i) => i.state === "connected"))?.name ?? null
    : null;
  return (
    <>
      <p class={`fr-status${device ? " on" : ""}`} role="status" aria-live="polite">
        <span class="fr-status-dot" aria-hidden="true" />
        <span class="fr-status-text">{connectLine(midi.status, device)}</span>
      </p>
      <Actions onSkip={onSkip}>
        {device || midi.status === "unsupported"
          ? <Button kind="play" onClick={onNext}>Next</Button>
          : <Button kind="play" disabled={midi.status === "requesting"} onClick={() => void midi.connect()}>Connect kit</Button>}
      </Actions>
    </>
  );
}

/** Loads the active kit preset once (creates the default on a fresh install). */
function useActivePreset(): [KitPreset | null, (p: KitPreset) => void] {
  const [preset, setPreset] = useState<KitPreset | null>(null);
  useEffect(() => {
    let alive = true;
    kitStore.ensureDefault().then((p) => alive && setPreset(p)).catch(() => {});
    return () => { alive = false; };
  }, []);
  return [preset, setPreset];
}

function SignalStep({ onNext, onBack, onSkip }: StepProps) {
  const [preset] = useActivePreset();
  const presetRef = useRef<KitPreset | null>(null);
  presetRef.current = preset;
  const [heard, setHeard] = useState<{ label: string; color: string; n: number } | null>(null);
  useEffect(() => {
    startVirtualKeyboard();
    const off = inputBus.subscribe((ev) => {
      const p = presetRef.current;
      const m = p ? matchNote(p, ev.note) : null;
      const piece = m ? p!.pieces.find((x) => x.id === m.piece) : null;
      setHeard((h) => ({ label: piece ? pieceName(piece.id) : `note ${ev.note}`, color: piece?.color ?? "var(--alive)", n: (h?.n ?? 0) + 1 }));
    });
    return () => { off(); stopVirtualKeyboard(); };
  }, []);
  // One tap pad per kit piece (its first note), so the step works without the kit.
  const pads = (preset?.pieces ?? []).map((p) => ({ id: p.id, note: Object.values(p.midiNotes)[0] })).filter((p) => p.note !== undefined);
  return (
    <>
      <div class="fr-signal">
        <div key={heard?.n ?? 0} class={`fr-light${heard ? " on" : ""}`} style={heard ? { "--fr-c": heard.color } as Record<string, string> : undefined} role="status" aria-live="polite">
          {heard ? <>Heard: <b>{heard.label}</b></> : "Waiting for a hit..."}
        </div>
        <div class="fr-pads" role="group" aria-label="On-screen pads">
          {pads.map((p) => (
            <button key={p.id} class="fr-pad" onPointerDown={(e) => { if (e.pointerType === "mouse" && e.button !== 0) return; sendNote(p.note!); }}
              onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); sendNote(p.note!); } }}>
              {pieceName(p.id)}
            </button>
          ))}
        </div>
      </div>
      <Actions onBack={onBack} onSkip={onSkip}>
        <Button kind="play" disabled={!heard} onClick={onNext}>Next</Button>
      </Actions>
    </>
  );
}

function LearnStep({ onNext, onBack, onSkip }: StepProps) {
  const [preset, setPreset] = useActivePreset();
  const presetRef = useRef<KitPreset | null>(null);
  presetRef.current = preset;
  /** Saves run in order; resolves false once any save failed. */
  const saving = useRef<Promise<boolean>>(Promise.resolve(true));
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Keyboard keys play pads too (as in the kit editor), so Learn works without the kit.
  useEffect(() => { startVirtualKeyboard(); return () => stopVirtualKeyboard(); }, []);

  /** Same model functions as the kit editor; every change is saved at once (in order). */
  const apply = (effects: NoteEffect[]) => {
    const p = presetRef.current;
    if (!p) return;
    const next = effects.reduce((acc, e) => (e.note === null ? clearNote(acc, e.piece, e.zone) : setNote(acc, e.piece, e.zone, e.note)), p);
    presetRef.current = next;
    setPreset(next);
    saving.current = saving.current.then((ok) => kitStore.savePreset(next).then(() => ok, () => false));
  };
  /** Finish moves on once everything is saved; Cancel stays on this step. A failed save stays here and says so. */
  const exit = (finished: boolean) => {
    setRunning(false);
    void saving.current.then((ok) => {
      if (!ok) { setError("Could not save the pad notes. Try Learn again, or skip and use Kit later."); saving.current = Promise.resolve(true); return; }
      if (finished) onNext();
    });
  };

  if (running && preset) {
    return (
      <div class="fr-learn">
        <LearnWizard preset={preset} onApply={apply} onTarget={() => {}} onExit={exit} />
      </div>
    );
  }
  return (
    <>
      {error && <p class="fr-status" role="alert">{error}</p>}
      <Actions onBack={onBack} onSkip={onSkip}>
        <Button kind="play" disabled={!preset} onClick={() => setRunning(true)}>Start learning</Button>
      </Actions>
    </>
  );
}

function CalibrateStep({ onNext, onBack, onSkip }: StepProps) {
  return (
    <>
      <div class="fr-cal"><CalibrationSection /></div>
      <Actions onBack={onBack} onSkip={onSkip}>
        <Button kind="play" onClick={onNext}>Next</Button>
      </Actions>
    </>
  );
}

function GrooveStep({ onBack, onSkip, onStart }: { onBack: () => void; onSkip: () => void; onStart: (href: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setMissing(null);
    try {
      const id = await ensureDemoSong();
      if (id) { onStart(playHref(id, grooveParams())); return; }
      setMissing("The demo song is not available here. Pick one of your own songs instead.");
    } catch (e) {
      setMissing(`The demo song could not be loaded (${e instanceof Error ? e.message : String(e)}). Pick one of your own songs instead.`);
    }
    setBusy(false);
  };
  return (
    <>
      {missing && (
        <p class="fr-status" role="alert">{missing} <LinkButton href="#/library">Songs</LinkButton></p>
      )}
      <Actions onBack={onBack} onSkip={onSkip}>
        <Button kind="primary" disabled={busy} onClick={() => void start()}>{busy ? "Loading..." : "Play first groove"}</Button>
      </Actions>
    </>
  );
}
