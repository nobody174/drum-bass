import type { KitPiece, PieceId } from "../../kit/types";
import { inputBus } from "../../midi";
import { laneLabel } from "../../render/lanes";
import { pieceName } from "./params";

function firstNote(p: KitPiece): number | null {
  const v = Object.values(p.midiNotes);
  return v.length ? v[0]! : null;
}

/** Note shape of a piece, as on the highway: cymbals are diamonds, pedals bars, drums circles. */
const shapeOf = (p: KitPiece): "cymbal" | "pedal" | "drum" => (p.kind === "cymbal" ? "cymbal" : p.kind === "pedal" ? "pedal" : "drum");

/**
 * Compact touch pad row (one pad per lane, same order and words as the lane band). Emits through the shared input bus.
 * Each pad carries the drum colour, its note shape and its label, so colour is never the only cue.
 */
export function PadRow({ lanes, hidden }: { lanes: readonly KitPiece[]; hidden?: ReadonlySet<PieceId> }) {
  return (
    <div class="pl-pads" role="group" aria-label="On-screen pads">
      {lanes.map((p) => {
        const note = firstNote(p);
        return (
          <button
            key={p.id}
            type="button"
            class={hidden?.has(p.id) ? "pl-pad off" : "pl-pad"}
            style={{ "--c": p.color } as Record<string, string>}
            disabled={note === null}
            aria-label={pieceName(p.id)}
            onPointerDown={(e) => {
              if (note === null || (e.pointerType === "mouse" && e.button !== 0)) return;
              e.preventDefault();
              inputBus.emit({ note, velocity: 100, channel: 9, source: "pad", timeStamp: performance.now() });
            }}
          >
            <span class={`pl-pad-shape pl-pad-${shapeOf(p)}`} aria-hidden="true" />
            {laneLabel(p.id)}
          </button>
        );
      })}
    </div>
  );
}
