import type { ComponentProps, ReactNode } from "react";

/**
 * Board glyphs for command palette rows that are not app destinations (those
 * use `NavIcon`): 16px, 1.5px round strokes in `currentColor`, paths from the
 * design boards' icon set.
 */
export type PaletteIconName = "repo" | "refresh" | "sun" | "keyboard" | "external" | "stop";

const PATHS: Record<PaletteIconName, ReactNode> = {
  repo: (
    <path d="M3.5 3A1.5 1.5 0 0 1 5 1.5h7.5v10H5A1.5 1.5 0 0 0 3.5 13zM3.5 13A1.5 1.5 0 0 0 5 14.5h7.5v-3" />
  ),
  refresh: <path d="M13.25 8a5.25 5.25 0 1 1-1.55-3.7M13.25 2.5v2.75H10.5" />,
  sun: (
    <>
      <circle cx="8" cy="8" r="2.75" />
      <path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M3.6 12.4l1.05-1.05M11.35 4.65l1.05-1.05" />
    </>
  ),
  keyboard: (
    <>
      <rect x="1.75" y="4" width="12.5" height="8.5" rx="1.5" />
      <path d="M4.5 7h.01M7 7h.01M9.5 7h.01M12 7h.01M5.5 9.75h5" />
    </>
  ),
  external: (
    <path d="M9.5 2.5h4v4M13.5 2.5L7.5 8.5M11.5 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3" />
  ),
  stop: <rect x="3.5" y="3.5" width="9" height="9" rx="1.5" />,
};

/** A decorative 16px palette glyph; the row's text carries the name. */
export function PaletteIcon({
  name,
  ...props
}: Omit<ComponentProps<"svg">, "children"> & { name: PaletteIconName }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-palette-icon={name}
      {...props}
    >
      {PATHS[name]}
    </svg>
  );
}
