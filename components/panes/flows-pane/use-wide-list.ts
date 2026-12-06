"use client";

import { useEffect, useState } from "react";
import type { Flow } from "@/lib/types";
import {
  automationsInTableOrder,
  type AutomationRowSelection,
} from "./automations-list-table";

/** The automations-list board shows its detail card from 1280px. */
const WIDE_QUERY = "(min-width: 1280px)";

/** True while the window is wide enough for the list's detail card. */
export function useWideList() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(WIDE_QUERY);
    const onChange = () => setWide(query.matches);
    onChange();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return wide;
}

/**
 * The automation the wide list shows in its detail card: the one the viewer
 * picked, or the first row the table draws when nothing (still visible) is
 * picked. Null below 1280px, where rows open the editor directly.
 */
export function useAutomationSelection(
  visibleFlows: readonly Flow[],
  open: (flow: Flow) => void
): {
  selectedFlow: Flow | null;
  selection: AutomationRowSelection | undefined;
} {
  const wide = useWideList();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  if (!wide) return { selectedFlow: null, selection: undefined };
  const selectedFlow =
    visibleFlows.find((flow) => flow.id === selectedId) ??
    automationsInTableOrder(visibleFlows)[0] ??
    null;
  if (!selectedFlow) return { selectedFlow: null, selection: undefined };
  return {
    selectedFlow,
    selection: {
      selectedId: selectedFlow.id,
      onSelect: (flow) => setSelectedId(flow.id),
      onOpen: open,
    },
  };
}
