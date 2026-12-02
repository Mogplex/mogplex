/**
 * Project identity: the colour and icon that mark a project wherever it is
 * named (sessions sidebar, project picker, task header). Both are optional;
 * without them a project keeps its hashed palette dot.
 */

/** Palette keys; each maps to the theme-aware `--project-<key>` token. */
export const PROJECT_ACCENT_COLORS = [
  "blue",
  "amber",
  "green",
  "red",
  "teal",
  "purple",
  "pink",
] as const;

export type ProjectAccentColor = (typeof PROJECT_ACCENT_COLORS)[number];

const PALETTE = new Set<string>(PROJECT_ACCENT_COLORS);
const HEX_COLOR = /^#[\da-f]{6}$/;

export const ACCENT_COLOR_ERROR = "Choose a colour from the palette.";
export const ICON_URL_ERROR = "Icon URL must start with https://.";

export type RepoIdentityUpdates = {
  accent_color?: string | null;
  icon_url?: string | null;
  /** The operator removed the icon; never auto-resolve it again. */
  icon_cleared?: boolean;
};

export type RepoIdentityPatchResult =
  | { ok: true; updates: RepoIdentityUpdates }
  | { ok: false; error: string };

function blank(value: unknown) {
  return value == null || (typeof value === "string" && !value.trim());
}

/** A palette key or `#rrggbb` (lowercased); undefined when invalid. */
export function normalizeAccentColor(
  value: unknown
): string | null | undefined {
  if (blank(value)) return null;
  if (typeof value !== "string") return undefined;
  const color = value.trim().toLowerCase();
  return PALETTE.has(color) || HEX_COLOR.test(color) ? color : undefined;
}

/** An absolute https URL; undefined when invalid. */
export function normalizeIconUrl(value: unknown): string | null | undefined {
  if (blank(value)) return null;
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Validates the identity fields of a repo PATCH body, when present. */
export function normalizeRepoIdentityPatch(
  input: Record<string, unknown>
): RepoIdentityPatchResult {
  const updates: RepoIdentityUpdates = {};
  if ("accent_color" in input) {
    const color = normalizeAccentColor(input.accent_color);
    if (color === undefined) return { ok: false, error: ACCENT_COLOR_ERROR };
    updates.accent_color = color;
  }
  if ("icon_url" in input) {
    const icon = normalizeIconUrl(input.icon_url);
    if (icon === undefined) return { ok: false, error: ICON_URL_ERROR };
    updates.icon_url = icon;
  }
  // A clear is only ever lifted by saving an icon. An explicit false with no
  // icon is ignored, so a save from a stale cache cannot undo a clear and let
  // the favicon resolve again.
  if (input.icon_cleared === true) updates.icon_cleared = true;
  if (updates.icon_url) updates.icon_cleared = false;
  return { ok: true, updates };
}

/** CSS colour for a stored accent, or null to use the hashed default. */
export function accentColorCss(value: string | null | undefined) {
  const color = normalizeAccentColor(value);
  if (!color) return null;
  return PALETTE.has(color) ? `var(--project-${color})` : color;
}
