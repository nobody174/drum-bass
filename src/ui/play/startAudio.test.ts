import { describe, expect, it, vi } from "vitest";
import { START_TIMEOUT_MS, startCopy, unlockAudio, watchStart, type UnlockableContext } from "./startAudio";

function fakeCtx(state: string, opts: { resumeThrows?: boolean; bufferThrows?: boolean } = {}) {
  const calls: string[] = [];
  const ctx: UnlockableContext = {
    state,
    resume: () => {
      calls.push("resume");
      return opts.resumeThrows ? Promise.reject(new Error("no")) : new Promise(() => {}); // a resume that never answers
    },
    createBuffer: () => {
      if (opts.bufferThrows) throw new Error("no buffer");
      calls.push("buffer");
      return {} as AudioBuffer;
    },
    createBufferSource: () =>
      ({ buffer: null, connect: () => calls.push("connect"), start: () => calls.push("start") }) as unknown as AudioBufferSourceNode,
    destination: {} as AudioNode,
  };
  return { ctx, calls };
}

/** Manual timers so the watchdog is tested without real time. */
function timers() {
  let pending: (() => void) | null = null;
  return {
    setTimer: (fn: () => void) => { pending = fn; return 1; },
    clearTimer: () => { pending = null; },
    fire: () => { const f = pending; pending = null; f?.(); },
    get armed() { return pending !== null; },
  };
}

describe("unlockAudio (runs inside the tap)", () => {
  it("asks a suspended context to resume and plays one silent sample, synchronously", () => {
    const { ctx, calls } = fakeCtx("suspended");
    expect(unlockAudio(ctx)).toBe(true);
    expect(calls).toEqual(["resume", "buffer", "connect", "start"]);
  });
  it("does not call resume on a running context but still plays the sample", () => {
    const { ctx, calls } = fakeCtx("running");
    expect(unlockAudio(ctx)).toBe(false);
    expect(calls).toEqual(["buffer", "connect", "start"]);
  });
  it("never throws (missing context, rejected resume, failing buffer)", () => {
    expect(unlockAudio(null)).toBe(false);
    expect(() => unlockAudio(fakeCtx("suspended", { resumeThrows: true }).ctx)).not.toThrow();
    expect(() => unlockAudio(fakeCtx("suspended", { bufferThrows: true }).ctx)).not.toThrow();
  });
});

describe("watchStart", () => {
  it("reports started when the transport plays in time", async () => {
    const tm = timers();
    const res = watchStart(Promise.resolve(), { timeoutMs: START_TIMEOUT_MS, isRunning: () => true, onLateStart: vi.fn(), ...tm });
    await expect(res).resolves.toBe("started");
    expect(tm.armed).toBe(false);
  });

  it("reports not-started when the start returns without playing (a newer tap took over)", async () => {
    const tm = timers();
    await expect(watchStart(Promise.resolve(), { timeoutMs: 10, isRunning: () => false, onLateStart: vi.fn(), ...tm })).resolves.toBe("not-started");
  });

  it("reports stuck when resume never answers (the 'Tap to play did nothing' bug)", async () => {
    const tm = timers();
    const res = watchStart(new Promise(() => {}), { timeoutMs: 10, isRunning: () => false, onLateStart: vi.fn(), ...tm });
    tm.fire();
    await expect(res).resolves.toBe("stuck");
  });

  it("a stuck start that completes later still reaches the Play screen", async () => {
    const tm = timers();
    let finish!: () => void;
    const late = vi.fn();
    const res = watchStart(new Promise<void>((r) => { finish = r; }), { timeoutMs: 10, isRunning: () => true, onLateStart: late, ...tm });
    tm.fire();
    await expect(res).resolves.toBe("stuck");
    finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(late).toHaveBeenCalledTimes(1);
  });

  it("a late completion that is not playing does nothing", async () => {
    const tm = timers();
    let finish!: () => void;
    const late = vi.fn();
    const res = watchStart(new Promise<void>((r) => { finish = r; }), { timeoutMs: 10, isRunning: () => false, onLateStart: late, ...tm });
    tm.fire();
    await res;
    finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(late).not.toHaveBeenCalled();
  });

  it("passes the start's own error through when it fails in time", async () => {
    const tm = timers();
    await expect(watchStart(Promise.reject(new Error("Audio is blocked")), { timeoutMs: 10, isRunning: () => false, onLateStart: vi.fn(), ...tm })).rejects.toThrow("Audio is blocked");
    expect(tm.armed).toBe(false);
  });
});

describe("start copy", () => {
  it("normal, starting, first stuck, then reload", () => {
    expect(startCopy(0, false)).toEqual({ button: "Tap to play", note: null, reload: false });
    expect(startCopy(0, true).button).toBe("Starting...");
    const one = startCopy(1, false);
    expect(one.button).toBe("Tap to try again");
    expect(one.note).toMatch(/did not start/);
    expect(one.reload).toBe(false);
    const two = startCopy(2, false);
    expect(two.reload).toBe(true);
    expect(two.note).toMatch(/Reload/);
  });
});
