import type { ComponentChildren, JSX } from "preact";

/**
 * Base components of the redesign (phase 2). Every colour, size and duration comes from the design tokens
 * through src/styles/components.css (classes prefixed "ds-"); nothing here holds a literal value.
 * Each component renders all its states (default, pressed, focus-visible, disabled, selected) in CSS.
 */

export type ButtonKind = "primary" | "secondary" | "ghost" | "danger" | "play";

export function Button(props: {
  kind?: ButtonKind;
  children: ComponentChildren;
  onClick?: () => void;
  disabled?: boolean;
  /** Forces the visual state for the gallery; real screens never set this. */
  forceState?: "pressed" | "focus";
  type?: "button" | "submit";
}) {
  const kind = props.kind ?? "secondary";
  return (
    <button
      type={props.type ?? "button"}
      class={`ds-btn ds-btn-${kind}${props.forceState ? ` is-${props.forceState}` : ""}`}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

export function IconButton(props: { label: string; children: ComponentChildren; onClick?: () => void; disabled?: boolean; forceState?: "pressed" | "focus" }) {
  return (
    <button
      type="button"
      class={`ds-icon-btn${props.forceState ? ` is-${props.forceState}` : ""}`}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

export function Chip(props: { children: ComponentChildren; selected?: boolean; onClick?: () => void; disabled?: boolean }) {
  return (
    <button type="button" class="ds-chip" aria-pressed={props.selected ?? false} disabled={props.disabled} onClick={props.onClick}>
      {props.children}
    </button>
  );
}

export function Segmented<T extends string | number>(props: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div class="ds-seg" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={props.value === o.value}
          disabled={props.disabled}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch(props: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label class="ds-switch-row">
      <span class="ds-switch-text">
        <span class="ds-label">{props.label}</span>
        {props.hint && <span class="ds-hint">{props.hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        class="ds-switch"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(e) => props.onChange((e.currentTarget as HTMLInputElement).checked)}
      />
    </label>
  );
}

export function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** Shown value (default: the raw value plus `unit`), e.g. a sign or fixed decimals. */
  format?: (v: number) => string;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  const shown = props.format ? props.format(props.value) : `${props.value}${props.unit ?? ""}`;
  return (
    <label class="ds-slider-row">
      <span class="ds-slider-head">
        <span class="ds-label">{props.label}</span>
        <span class="ds-value" aria-hidden="true">{shown}</span>
      </span>
      <input
        type="range"
        class="ds-slider"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        aria-label={props.label}
        aria-valuetext={shown}
        disabled={props.disabled}
        onInput={(e) => props.onChange(Number((e.currentTarget as HTMLInputElement).value))}
      />
    </label>
  );
}

export function Card(props: { children: ComponentChildren; tone?: "default" | "hero"; title?: string }) {
  return (
    <section class={`ds-card${props.tone === "hero" ? " ds-card-hero" : ""}`}>
      {props.title && <h3 class="ds-card-title">{props.title}</h3>}
      {props.children}
    </section>
  );
}

export function Stat(props: { label: string; value: string | number; hint?: string }) {
  return (
    <div class="ds-stat">
      <span class="ds-stat-value">{props.value}</span>
      <span class="ds-stat-label">{props.label}</span>
      {props.hint && <span class="ds-hint">{props.hint}</span>}
    </div>
  );
}

export function ListRow(props: { title: string; subtitle?: string; trailing?: ComponentChildren; onClick?: () => void; selected?: boolean; disabled?: boolean }) {
  const body = (
    <>
      <span class="ds-row-text">
        <span class="ds-label">{props.title}</span>
        {props.subtitle && <span class="ds-hint">{props.subtitle}</span>}
      </span>
      {props.trailing && <span class="ds-row-trailing">{props.trailing}</span>}
    </>
  );
  return props.onClick ? (
    <button type="button" class="ds-row" aria-current={props.selected ? "true" : undefined} disabled={props.disabled} onClick={props.onClick}>
      {body}
    </button>
  ) : (
    <div class="ds-row ds-row-static">{body}</div>
  );
}

export type BadgeTone = "neutral" | "good" | "info" | "reward";
/** Status is carried by the text (and the glyph), never by colour alone. */
export function Badge(props: { children: ComponentChildren; tone?: BadgeTone }) {
  return <span class={`ds-badge ds-badge-${props.tone ?? "neutral"}`}>{props.children}</span>;
}

export function ProgressBar(props: { label: string; value: number }) {
  const v = Math.max(0, Math.min(1, props.value));
  return (
    <div class="ds-progress" role="progressbar" aria-label={props.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
      <span class="ds-progress-fill" style={{ transform: `scaleX(${v})` }} />
    </div>
  );
}

export function Toast(props: { children: ComponentChildren; action?: { label: string; onClick: () => void } }) {
  return (
    <div class="ds-toast" role="status">
      <span>{props.children}</span>
      {props.action && <Button kind="ghost" onClick={props.action.onClick}>{props.action.label}</Button>}
    </div>
  );
}

export function Dialog(props: { title: string; children: ComponentChildren; actions: JSX.Element; inline?: boolean }) {
  return (
    <div class={`ds-dialog-scrim${props.inline ? " ds-dialog-inline" : ""}`}>
      <div class="ds-dialog" role="dialog" aria-modal="true" aria-label={props.title}>
        <h3 class="ds-card-title">{props.title}</h3>
        <div class="ds-dialog-body">{props.children}</div>
        <div class="ds-dialog-actions">{props.actions}</div>
      </div>
    </div>
  );
}

/** A link that looks like a Button (navigation, not an action). */
export function LinkButton(props: { href: string; kind?: ButtonKind; children: ComponentChildren }) {
  return (
    <a class={`ds-btn ds-btn-${props.kind ?? "secondary"} ds-link`} href={props.href}>
      {props.children}
    </a>
  );
}

export type StatusTone = "on" | "off";
/** Status chip (kit connected or not). The words carry the meaning; the dot only supports them. */
export function StatusChip(props: { label: string; tone: StatusTone; href?: string }) {
  const body = (
    <>
      <span class="ds-dot" aria-hidden="true" />
      {props.label}
    </>
  );
  return props.href ? (
    <a class={`ds-status ds-status-${props.tone}`} href={props.href}>{body}</a>
  ) : (
    <span class={`ds-status ds-status-${props.tone}`}>{body}</span>
  );
}
