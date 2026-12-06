import { settingsStore } from "../../settings/store";
import { PALETTE_PREVIEW } from "../../settings/palette";
import { Choice, Toggle } from "./controls";
import { useState } from "preact/hooks";
import { getTheme, setTheme, type ThemeName } from "../../tokens";
import { useAppSettings } from "./PlaySection";

export default function AppearanceSection() {
  const s = useAppSettings();
  const cb = s.colorblindPalette;
  const [theme, setT] = useState<ThemeName>(getTheme());
  return (
    <div>
      <Choice
        label="Theme"
        hint="Classic is the current look. Stage is the redesign in progress."
        value={theme}
        options={[{ value: "classic", label: "Classic" }, { value: "stage", label: "Stage" }]}
        onChange={(t) => { setTheme(t); setT(t); }}
      />
      <Toggle
        label="Colorblind-friendly colors"
        hint="Okabe-Ito palette for the drum pieces; cymbals turn white/grey."
        checked={cb}
        onChange={(v) => settingsStore.set({ colorblindPalette: v })}
      />
      <div class="set-preview" role="img" aria-label="Piece color preview">
        {PALETTE_PREVIEW.map((p) => (
          <span key={p.id} class="set-chip">
            <span class="set-dot" style={{ background: cb ? p.color : p.normal }} />
            {p.label}
          </span>
        ))}
      </div>
      <p class="set-hint set-note">
        Animations (hit flashes, shakes) switch off automatically when your device has "reduce motion" turned on. There is no separate setting for that.
      </p>
    </div>
  );
}
