import { settingsStore } from "../../settings/store";
import { PALETTE_PREVIEW } from "../../settings/palette";
import { Choice, Toggle } from "./controls";
import { useEffect, useState } from "preact/hooks";
import { getTheme, setTheme, type ThemeName } from "../../tokens";
import { useAppSettings } from "./PlaySection";
import { loadPlayLook, savePlayLook, subscribePlayLook, type LanesStyle } from "../../settings/playLook";

export default function AppearanceSection() {
  const s = useAppSettings();
  const cb = s.colorblindPalette;
  const [theme, setT] = useState<ThemeName>(getTheme());
  const [look, setLook] = useState(loadPlayLook);
  useEffect(() => subscribePlayLook(setLook), []);
  return (
    <div>
      <Choice
        label="Theme"
        hint="Stage is the new look. Classic is the previous Rock look."
        value={theme}
        options={[{ value: "classic", label: "Classic" }, { value: "stage", label: "Stage" }]}
        onChange={(t) => { setTheme(t); setT(t); }}
      />
      <Choice<LanesStyle>
        label="Lanes"
        hint="Highway leans the lanes back like a stage. Flat keeps every lane straight; rhythm spacing is the same in both."
        value={look.lanes}
        options={[{ value: "highway", label: "Highway" }, { value: "flat", label: "Flat" }]}
        onChange={(v) => savePlayLook({ lanes: v })}
      />
      <Toggle
        label="Reduced effects"
        hint="No glow and no sparks while playing. Try it if the notes ever stutter."
        checked={look.reducedEffects}
        onChange={(v) => savePlayLook({ reducedEffects: v })}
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
        Motion (moving judgement words, pulsing lanes) is reduced automatically when your device has "reduce motion" turned on.
      </p>
    </div>
  );
}
