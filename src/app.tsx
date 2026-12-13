import { useEffect, useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { OnScreenPads } from "./ui/OnScreenPads";
import MidiMonitor from "./ui/MidiMonitor";
import Home from "./ui/Home";
import Library from "./ui/Library";
import PrePlay from "./ui/PrePlay";
import Play from "./ui/Play";
import KitEditor from "./ui/KitEditor";
import Settings from "./ui/Settings";
import Gallery from "./ui/Gallery";
import ResultsPreview from "./ui/ResultsPreview";
import FirstRun from "./ui/FirstRun";
import Progress from "./ui/Progress";
import GrooveEditor from "./ui/GrooveEditor";
import Lessons from "./ui/Lessons";
import { startSoundEngine } from "./audio";
import { NavRail } from "./components/NavRail";
import { ROUTE_IDS, navIdFor, routeIdFor } from "./routes";

type RouteId = (typeof ROUTE_IDS)[number];

interface Route {
  id: RouteId | "song" | "play";
  /** Song id for #/song/<id> (pre-play), #/play/<id>?d=..&m=..&c=.. and #/groove/<id> (edit a groove); sub-page for #/dev/<page>. */
  param?: string;
  query: URLSearchParams;
}

function currentRoute(): Route {
  const [path = "", qs = ""] = location.hash.replace(/^#\/?/, "").split("?");
  const [head = "", rest] = path.split("/");
  const query = new URLSearchParams(qs);
  if ((head === "song" || head === "play") && rest) return { id: head, param: decodeURIComponent(rest), query };
  if (head === "dev" && rest) return { id: "dev", param: rest, query };
  if (head === "groove" && rest) return { id: "groove", param: decodeURIComponent(rest), query };
  return { id: routeIdFor(head), query };
}

function useHashRoute(): Route {
  const [route, setRoute] = useState(currentRoute);
  useEffect(() => {
    const on = () => setRoute(currentRoute());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

function Screen({ route }: { route: Route }): ComponentChildren {
  switch (route.id) {
    case "home":
      return <Home />;
    case "library":
      return <Library />;
    case "progress":
      return <Progress />;
    case "song":
      return <PrePlay key={route.param} songId={route.param!} />;
    case "play":
      return <Play key={route.param} songId={route.param!} query={route.query} />;
    case "kit":
      return <KitEditor />;
    case "pads":
      return <OnScreenPads />;
    case "monitor":
      return <MidiMonitor />;
    case "dev":
      return route.param === "results" ? <ResultsPreview query={route.query} /> : <Gallery />;
    case "settings":
      return <Settings />;
    case "groove":
      return <GrooveEditor key={route.param ?? "new"} songId={route.param} />;
    case "lessons":
      return <Lessons />;
    case "start":
      return <FirstRun key={route.query.get("step") ?? ""} query={route.query} />;
  }
}

export function App() {
  const route = useHashRoute();
  const playing = route.id === "play";
  // Play, the first-run journey and the groove editor are full screen: no nav rail (Close always leads out of the journey).
  const full = playing || route.id === "start" || route.id === "groove";
  const navId = navIdFor(route.id);
  useEffect(() => {
    startSoundEngine();
  }, []);
  return (
    <div class="shell">
      <main class={`shell-main${route.id === "pads" || route.id === "kit" || route.id === "groove" || playing ? " no-scroll" : ""}${playing ? " bleed" : ""}`}>
        <Screen route={route} />
      </main>
      {!full && <NavRail current={navId} />}
    </div>
  );
}
