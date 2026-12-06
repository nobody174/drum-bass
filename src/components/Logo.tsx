/**
 * Wordmark "DRUM·BASS" with crossed sticks. Original artwork: two rounded strokes and a text label in the
 * display font, coloured by tokens (no raster, no outside logo).
 */
export function Logo(props: { size?: "sm" | "lg" }) {
  return (
    <span class={`ds-logo ds-logo-${props.size ?? "sm"}`} role="img" aria-label="Drum Bass">
      <svg viewBox="0 0 40 40" aria-hidden="true" class="ds-logo-sticks">
        <path d="M6 33 L30 7" />
        <path d="M34 33 L10 7" />
        <circle cx="30" cy="7" r="3.2" />
        <circle cx="10" cy="7" r="3.2" />
      </svg>
      <span class="ds-logo-word" aria-hidden="true">DRUM<span class="ds-logo-dot">·</span>BASS</span>
    </span>
  );
}
