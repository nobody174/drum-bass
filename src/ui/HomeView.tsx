import { HeroArt } from "../components/HeroArt";
import { Logo } from "../components/Logo";
import { LinkButton, StatusChip } from "../components";
import type { ContinueTarget, KitChip } from "../home/homeModel";

/** Presentational Home screen. Data comes in through props so it can be rendered and tested without storage. */
/** `setup`: offer the first-run journey as the main action (fresh start: journey not done and no songs yet). */
export function HomeView(props: { target: ContinueTarget | null; kit: KitChip; setup?: boolean }) {
  const { target, kit, setup } = props;
  return (
    <div class="home">
      <header class="home-head">
        <Logo />
        <StatusChip label={kit.label} tone={kit.state === "connected" ? "on" : "off"} href="#/kit" />
      </header>
      <div class="home-body">
        <section class="home-hero" aria-label="Continue">
          <HeroArt />
          <div class="home-hero-text">
            {target === null && <p class="home-eyebrow">Loading</p>}
            {target?.kind === "empty" && setup && (
              <>
                <p class="home-eyebrow">Welcome</p>
                <h1 class="home-title">Let's get you playing</h1>
                <p class="home-sub">Five short steps: connect the kit, check it, learn the pads, calibrate, then a first groove.</p>
                <LinkButton kind="primary" href="#/start">Start setup</LinkButton>
              </>
            )}
            {target?.kind === "empty" && !setup && (
              <>
                <p class="home-eyebrow">Welcome</p>
                <h1 class="home-title">Let's get you playing</h1>
                <p class="home-sub">Add a song to start. Your songs stay on this device.</p>
                <LinkButton kind="primary" href="#/library">Add a song</LinkButton>
              </>
            )}
            {target?.kind === "song" && (
              <>
                <p class="home-eyebrow">{target.resumed ? "Continue" : "Newest song"}</p>
                <h1 class="home-title">{target.song.title}</h1>
                {target.song.artist && <p class="home-sub">{target.song.artist}</p>}
                <LinkButton kind="primary" href={`#/song/${encodeURIComponent(target.song.id)}`}>Play</LinkButton>
              </>
            )}
          </div>
        </section>
        <div class="home-side">
          <LinkButton href="#/lessons">Lessons</LinkButton>
          <LinkButton href="#/library">Songs</LinkButton>
          <LinkButton href="#/kit">Kit</LinkButton>
        </div>
      </div>
    </div>
  );
}
