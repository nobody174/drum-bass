import { render } from "preact";
import "@fontsource/bebas-neue/400.css";
import "@fontsource/oswald/500.css";
import "@fontsource/oswald/700.css";
import "@fontsource-variable/inter";
import "./styles/theme.css";
import "./styles/app.css";
import "./styles/components.css";
import "./styles/shell.css";
import { App } from "./app";
import { applyTheme } from "./tokens";
import { webMidi } from "./midi";

applyTheme(); // inject design tokens and set the theme class before the first paint
render(<App />, document.getElementById("app")!);

// Reconnect to MIDI after a relaunch if permission was already granted.
void webMidi.autoConnect();
