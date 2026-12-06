import { useState } from "preact/hooks";
import { Logo } from "../components/Logo";
import { Badge, Button, LinkButton, StatusChip, Card, Chip, Dialog, IconButton, ListRow, ProgressBar, Segmented, Slider, Stat, Switch, Toast } from "../components";
import { THEME_COLORS, THEME_DRUMS, TYPE_SCALE, JUDGE_TOKENS, THEME_NAMES, getTheme, setTheme, type ThemeName } from "../tokens";

const ICON = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;

/** Hidden developer screen at #/dev/components: every base component in every state, plus the tokens. */
export default function Gallery() {
  const [theme, setT] = useState<ThemeName>(getTheme());
  const [seg, setSeg] = useState("a");
  const [on, setOn] = useState(true);
  const [vol, setVol] = useState(60);
  const [chip, setChip] = useState(true);
  const colors = THEME_COLORS[theme];
  return (
    <div class="ds-gallery" data-testid="gallery">
      <h1>Components</h1>
      <p class="ds-gallery-note">Developer screen. Tokens, base components and all their states.</p>

      <Card title="Theme">
        <Segmented
          label="Theme"
          value={theme}
          options={THEME_NAMES.map((t) => ({ value: t, label: t }))}
          onChange={(t) => { setTheme(t); setT(t); }}
        />
      </Card>

      <Card title="Buttons">
        <div class="ds-gallery-grid">
          <Button kind="primary">Primary</Button>
          <Button kind="primary" forceState="pressed">Pressed</Button>
          <Button kind="primary" forceState="focus">Focus</Button>
          <Button kind="primary" disabled>Disabled</Button>
        </div>
        <div class="ds-gallery-grid">
          <Button>Secondary</Button>
          <Button forceState="pressed">Pressed</Button>
          <Button forceState="focus">Focus</Button>
          <Button disabled>Disabled</Button>
        </div>
        <div class="ds-gallery-grid">
          <Button kind="play">Play (Play screen)</Button>
          <Button kind="ghost">Ghost</Button>
          <Button kind="ghost" disabled>Disabled</Button>
          <Button kind="danger">Delete</Button>
          <Button kind="danger" disabled>Delete</Button>
        </div>
        <div class="ds-gallery-grid">
          <IconButton label="Add">{ICON}</IconButton>
          <IconButton label="Add pressed" forceState="pressed">{ICON}</IconButton>
          <IconButton label="Add focus" forceState="focus">{ICON}</IconButton>
          <IconButton label="Add disabled" disabled>{ICON}</IconButton>
        </div>
      </Card>

      <Card title="Links, status, logo">
        <div class="ds-gallery-grid">
          <LinkButton kind="primary" href="#/dev/components">Link button</LinkButton>
          <StatusChip label="Kit: connected" tone="on" />
          <StatusChip label="Kit: not connected" tone="off" href="#/kit" />
        </div>
        <Logo size="lg" />
      </Card>

      <Card title="Chips and segmented">
        <div class="ds-gallery-grid">
          <Chip selected={chip} onClick={() => setChip(!chip)}>Selected</Chip>
          <Chip selected={!chip} onClick={() => setChip(!chip)}>Not selected</Chip>
          <Chip disabled>Disabled</Chip>
        </div>
        <Segmented label="Choice" value={seg} options={[{ value: "a", label: "Slow" }, { value: "b", label: "Normal" }, { value: "c", label: "Fast" }]} onChange={setSeg} />
        <Segmented label="Choice disabled" value="a" disabled options={[{ value: "a", label: "One" }, { value: "b", label: "Two" }]} onChange={() => {}} />
      </Card>

      <Card title="Switch and slider">
        <Switch label="Metronome" hint="Click on every beat" checked={on} onChange={setOn} />
        <Switch label="Off state" checked={false} onChange={() => {}} />
        <Switch label="Disabled" checked disabled onChange={() => {}} />
        <Slider label="Volume" value={vol} min={0} max={100} unit="%" onChange={setVol} />
        <Slider label="Disabled" value={30} min={0} max={100} disabled onChange={() => {}} />
      </Card>

      <Card title="Cards, stats, rows">
        <Card tone="hero" title="Hero card"><Stat label="Streak" value={7} hint="days in a row" /></Card>
        <ListRow title="Static row" subtitle="Subtitle" trailing="120 BPM" />
        <ListRow title="Tappable row" subtitle="Subtitle" trailing="120 BPM" onClick={() => {}} />
        <ListRow title="Selected row" onClick={() => {}} selected />
        <ListRow title="Disabled row" onClick={() => {}} disabled />
      </Card>

      <Card title="Badges, progress, toast, dialog">
        <div class="ds-gallery-grid">
          <Badge>New</Badge><Badge tone="good">Done</Badge><Badge tone="info">Wait mode</Badge><Badge tone="reward">3 stars</Badge>
        </div>
        <ProgressBar label="Lesson" value={0.6} />
        <Toast action={{ label: "Undo", onClick: () => {} }}>Song removed</Toast>
        <Dialog inline title="Delete song?" actions={<><Button kind="ghost">Cancel</Button><Button kind="danger">Delete</Button></>}>
          This removes the song from this device.
        </Dialog>
      </Card>

      <Card title={`Type scale (${theme})`}>
        {Object.entries(TYPE_SCALE).map(([k, px]) => (
          <p key={k} class="ds-type-sample" style={{ fontSize: `${px}px` }}>{k} {px}px</p>
        ))}
      </Card>

      <Card title="Colours">
        <div class="ds-swatches">
          {Object.entries(colors).map(([k, v]) => (<span key={k} class="ds-swatch"><i style={{ background: v }} />{k}</span>))}
        </div>
        <div class="ds-swatches">
          {Object.entries(THEME_DRUMS[theme]).map(([k, v]) => (<span key={k} class="ds-swatch"><i style={{ background: v }} />{k}</span>))}
          {Object.entries(JUDGE_TOKENS).map(([k, v]) => (<span key={k} class="ds-swatch"><i style={{ background: v }} />{k}</span>))}
        </div>
      </Card>
    </div>
  );
}
