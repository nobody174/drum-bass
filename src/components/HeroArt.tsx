/**
 * Hero backdrop for Home: stage-light beams and a cymbal ring, drawn as static SVG with token colours.
 * No raster art, no animation (the owner approves generated key art later, see design doc section 10).
 */
export function HeroArt() {
  return (
    <svg class="ds-hero-art" viewBox="0 0 800 300" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
      <polygon class="beam beam-a" points="560,0 640,0 760,300 420,300" />
      <polygon class="beam beam-b" points="700,0 760,0 800,300 640,300" />
      <polygon class="beam beam-c" points="470,0 520,0 540,300 330,300" />
      <ellipse class="ring" cx="650" cy="220" rx="150" ry="34" />
      <ellipse class="ring" cx="650" cy="220" rx="104" ry="23" />
      <ellipse class="ring" cx="650" cy="220" rx="58" ry="12" />
    </svg>
  );
}
