import { useCallback, useState } from "react";
import {
  resolveInspectorCollapsed,
  type InspectorRevealOverride,
  type InspectorRevealReason,
} from "@/lib/flows/inspector-reveal";

/**
 * The docked inspector's collapsed state as drawn. A version diff, pending
 * patch or replay expands it without touching the saved preference; while
 * one is open, the minimize and expand controls change only that stretch.
 */
export function useInspectorReveal({
  preference,
  setPreference,
  reason,
}: {
  preference: boolean;
  setPreference: (collapsed: boolean) => void;
  reason: InspectorRevealReason | null;
}) {
  const [override, setOverride] = useState<InspectorRevealOverride | null>(
    null
  );
  // A stretch ends with its reason, so the next one starts expanded again.
  if (override && override.reason !== reason) setOverride(null);
  const collapsed = resolveInspectorCollapsed({ preference, reason, override });
  const setCollapsed = useCallback(
    (next: boolean) => {
      if (reason) setOverride({ reason, collapsed: next });
      else setPreference(next);
    },
    [reason, setPreference]
  );
  return { collapsed, setCollapsed };
}
