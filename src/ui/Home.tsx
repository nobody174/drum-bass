/** Phase 1 placeholder. The real Home (continue card, kit status, streak) arrives in phase 3. */
export default function Home() {
  return (
    <div class="stack">
      <h1>Drum Bass</h1>
      <section class="panel">
        <p>Pick a song or check your kit.</p>
        <p class="home-actions">
          <a class="btn accent" href="#/library">Songs</a>
          <a class="btn" href="#/kit">Kit</a>
        </p>
      </section>
    </div>
  );
}
