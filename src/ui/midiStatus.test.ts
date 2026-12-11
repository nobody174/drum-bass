import { describe, expect, it } from "vitest";
import { monitorStatus } from "./midiStatus";

const input = (id: string, name: string, state = "connected") => ({ id, name, manufacturer: "", state }) as never;

describe("MIDI monitor status line", () => {
  it("MIDI access but no device: neutral 'No kit connected yet', never 'Connected'", () => {
    const s = monitorStatus({ status: "ready", inputs: [], selectedId: null });
    expect(s.tone).toBe("none");
    expect(s.text).toMatch(/^No kit connected yet/);
    expect(monitorStatus({ status: "ready", inputs: [input("a", "Kit", "disconnected")], selectedId: "a" }).tone).toBe("none");
  });
  it("a connected input: green with its name (the selected one first)", () => {
    const s = monitorStatus({ status: "ready", inputs: [input("a", "Other"), input("b", "Alesis Nitro Max")], selectedId: "b" });
    expect(s).toEqual({ tone: "ready", text: "Kit connected: Alesis Nitro Max" });
  });
  it("other states keep their own text", () => {
    expect(monitorStatus({ status: "idle", inputs: [], selectedId: null }).text).toMatch(/Tap Connect MIDI/);
  });
});
