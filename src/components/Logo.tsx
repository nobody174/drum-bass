import { ART } from "../art";

/**
 * Wordmark "DRUM·BASS" with the crossed-sticks badge (public/art/icon-sticks.svg, also the app icon).
 * The text is live so it uses the bundled Bebas Neue; public/art/logo-drumbass.svg is the same mark as one file.
 */
export function Logo(props: { size?: "sm" | "lg" }) {
  const lg = props.size === "lg";
  return (
    <span class={`ds-logo ds-logo-${props.size ?? "sm"}`} role="img" aria-label="Drum Bass">
      <img class="ds-logo-sticks" src={ART.sticks} alt="" aria-hidden="true" width={lg ? 48 : 32} height={lg ? 48 : 32} draggable={false} />
      <span class="ds-logo-word" aria-hidden="true">DRUM<span class="ds-logo-dot">·</span>BASS</span>
    </span>
  );
}
