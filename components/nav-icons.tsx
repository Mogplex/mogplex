import type { ComponentProps, ReactNode } from "react";

import type { AppNavItemId } from "@/lib/app-navigation";

/**
 * Primary navigation glyphs drawn for the design boards: 16px, 1.5px round
 * strokes in `currentColor`. Iconoir has no fork-nodes, robot-head or
 * chip-with-pins shapes, so the shell keeps its own set.
 */
const PATHS: Record<AppNavItemId, ReactNode> = {
  control: <path d="M3 4.5l3.5 3.5L3 11.5M8.5 12h4.5" />,
  automations: (
    <>
      <circle cx="4" cy="4" r="1.75" />
      <circle cx="12" cy="4" r="1.75" />
      <circle cx="8" cy="12" r="1.75" />
      <path d="M4 5.75v1a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-1M8 8.75v1.5" />
    </>
  ),
  sandboxes: (
    <path d="M8 1.75l5.5 3v6.5L8 14.25l-5.5-3v-6.5zM2.5 4.75L8 7.75l5.5-3M8 7.75v6.5" />
  ),
  delivery: (
    <path d="M2.75 9.5v2.75a1.25 1.25 0 0 0 1.25 1.25h8a1.25 1.25 0 0 0 1.25-1.25V9.5M8 10V2.5M5 5.25L8 2.25l3 3" />
  ),
  observe: <path d="M1.75 8.25h2.5l1.75-4.5 3.5 8.5 1.75-4h3" />,
  agents: (
    <>
      <rect x="3" y="5" width="10" height="8" rx="2" />
      <path d="M8 2.5V5M6.25 9h.01M9.75 9h.01" />
    </>
  ),
  models: (
    <>
      <rect x="4" y="4" width="8" height="8" rx="1.5" />
      <path d="M6.5 1.75V4M9.5 1.75V4M6.5 12v2.25M9.5 12v2.25M1.75 6.5H4M1.75 9.5H4M12 6.5h2.25M12 9.5h2.25" />
    </>
  ),
  connections: (
    <path d="M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1a2.5 2.5 0 0 1-3.5-3.5l1-1" />
  ),
  settings: (
    <>
      <circle cx="8" cy="8" r="2" />
      <path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M3.6 12.4l1.05-1.05M11.35 4.65l1.05-1.05" />
    </>
  ),
};

/** The board glyph for a primary navigation item. Decorative: the link carries the name. */
export function NavIcon({
  id,
  ...props
}: Omit<ComponentProps<"svg">, "children"> & { id: AppNavItemId }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-nav-icon={id}
      {...props}
    >
      {PATHS[id]}
    </svg>
  );
}
