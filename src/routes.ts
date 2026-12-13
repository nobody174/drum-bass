/** Pure routing helpers (hash head -> route id, nav highlight). Kept free of UI imports so they can be tested. */
export const NAV_IDS = ["home", "library", "progress", "kit", "settings"] as const;

/** Every route that can be shown. "pads" and "monitor" stay reachable by hash for the tools in the Kit screen. */
export const ROUTE_IDS = ["home", "library", "progress", "kit", "settings", "pads", "monitor", "dev", "start", "groove", "lessons"] as const;
export const DEFAULT_ROUTE = "home";

/** Which nav item is highlighted for a route (tools belong to Kit, song screens to Songs). */
export function navIdFor(id: string): string {
  if (id === "song" || id === "play" || id === "groove" || id === "lessons") return "library";
  if (id === "pads" || id === "monitor") return "kit";
  if (id === "dev") return "settings";
  if (id === "start") return "home";
  return id;
}
/** Hash head to route id; anything unknown (including an empty hash) goes to Home, never to a developer screen. */
export function routeIdFor(head: string): (typeof ROUTE_IDS)[number] {
  return (ROUTE_IDS as readonly string[]).includes(head) ? (head as (typeof ROUTE_IDS)[number]) : DEFAULT_ROUTE;
}
