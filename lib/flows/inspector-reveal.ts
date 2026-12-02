/**
 * What needs the docked inspector on screen: it holds the change list and the
 * way out of a version diff and a pending patch, and the run of a replay.
 */
export type InspectorRevealReason = "version-diff" | "patch" | "replay";

/** A collapse or expand made while a reason holds; it lasts only that stretch. */
export type InspectorRevealOverride = {
  reason: InspectorRevealReason;
  collapsed: boolean;
};

/** Why the inspector has to show now, if anything needs it. */
export function inspectorRevealReason(state: {
  overlayKind: "patch" | "version" | null;
  replaying: boolean;
}): InspectorRevealReason | null {
  // A replay drops any patch or diff, so it is the one that counts.
  if (state.replaying) return "replay";
  if (state.overlayKind === "version") return "version-diff";
  if (state.overlayKind === "patch") return "patch";
  return null;
}

/**
 * Whether the docked inspector is collapsed. The saved preference holds
 * unless something on screen needs the inspector: then it shows, unless the
 * person collapsed it again during that same stretch. When the reason ends,
 * the preference is back, untouched.
 */
export function resolveInspectorCollapsed(state: {
  preference: boolean;
  reason: InspectorRevealReason | null;
  override: InspectorRevealOverride | null;
}): boolean {
  if (!state.reason) return state.preference;
  return state.override?.reason === state.reason
    ? state.override.collapsed
    : false;
}
