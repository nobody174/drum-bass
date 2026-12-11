import { ART, HERO_HEIGHT, HERO_WIDTHS } from "../art";

/**
 * Hero backdrop for Home: the owner's stage key art (public/art/home-hero.webp, a phone-sized variant in the srcset)
 * placed so the drum kit sits on the right, with a dark scrim under the text. No animation.
 */
export function HeroArt() {
  return (
    <>
      <img
        class="ds-hero-img"
        src={ART.heroSmall}
        srcset={`${ART.heroSmall} ${HERO_WIDTHS.heroSmall}w, ${ART.hero} ${HERO_WIDTHS.hero}w`}
        sizes="(max-width: 600px) 100vw, 60vw"
        width={HERO_WIDTHS.hero}
        height={HERO_HEIGHT}
        alt=""
        aria-hidden="true"
        decoding="async"
        draggable={false}
      />
      <div class="ds-hero-scrim" aria-hidden="true" />
    </>
  );
}
