export interface NavItem {
  id: string;
  label: string;
  /** SVG path data, 24x24, stroke only. */
  icon: string;
}

/** Items of the main navigation. Pads and Monitor are tools under Kit, not items here. */
export const NAV_ITEMS: readonly NavItem[] = [
  { id: "home", label: "Home", icon: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" },
  { id: "library", label: "Songs", icon: "M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" },
  { id: "progress", label: "Progress", icon: "M4 20V10M10 20V4M16 20v-8M22 20H2" },
  { id: "kit", label: "Kit", icon: "M3 10h18M5 10v8h14v-8M8 10V6h8v4" },
  { id: "settings", label: "Settings", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 8.500 4 8l-1 3 2 1v2l-2 1 1 3 2-.5L7.500 19l-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.500-1.500 2 .5 1-3-2-1z" },
];

/** Icon rail (landscape, left) or bar (portrait, bottom). The CSS decides which; the markup is the same. */
export function NavRail(props: { current: string }) {
  return (
    <nav class="nav rail" aria-label="Main">
      {NAV_ITEMS.map((r) => (
        <a key={r.id} href={`#/${r.id}`} aria-current={props.current === r.id ? "page" : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={r.icon} />
          </svg>
          <span>{r.label}</span>
        </a>
      ))}
    </nav>
  );
}
