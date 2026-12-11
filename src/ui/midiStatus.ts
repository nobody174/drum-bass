import type { WebMidiState } from "../midi/webMidi";

const STATUS_TEXT: Record<string, string> = {
  unsupported: "Web MIDI is not supported in this browser (use Chrome on Android or desktop).",
  idle: "Not connected. Tap Connect MIDI to ask for permission.",
  requesting: "Waiting for permission...",
  denied: "Permission denied. Allow MIDI access in the browser site settings, then try again.",
  error: "Error while opening MIDI.",
};

/**
 * One truthful line for the MIDI monitor. "Connected" (green) only when an input is actually there; MIDI access
 * without a device is the neutral "No kit connected yet". `tone` picks the status style.
 */
export function monitorStatus(midi: Pick<WebMidiState, "status" | "inputs" | "selectedId">): { tone: string; text: string } {
  if (midi.status !== "ready") return { tone: midi.status, text: STATUS_TEXT[midi.status] ?? "" };
  const live = midi.inputs.filter((i) => i.state === "connected");
  const kit = live.find((i) => i.id === midi.selectedId) ?? live[0];
  if (!kit) return { tone: "none", text: "No kit connected yet. Plug the kit in by USB-OTG, then tap Rescan MIDI." };
  return { tone: "ready", text: `Kit connected: ${kit.name}` };
}
