"use client";

import { useCallback, useRef, useState } from "react";
import {
  addPlanStep,
  movePlanStep,
  removePlanStep,
  updatePlanStepText,
  type SessionPlanStep,
} from "@/lib/control/session-plan";

function newStepId() {
  return globalThis.crypto?.randomUUID?.() ?? `step-${Date.now()}`;
}

/** Local copy of the steps while the operator edits, saved as one change. */
export function usePlanDraft() {
  const [draft, setDraft] = useState<SessionPlanStep[] | null>(null);
  const dragIndex = useRef<number | null>(null);

  const start = useCallback((steps: SessionPlanStep[]) => setDraft(steps), []);
  const cancel = useCallback(() => setDraft(null), []);
  const setText = useCallback(
    (id: string, text: string) =>
      setDraft((steps) => steps && updatePlanStepText(steps, id, text)),
    []
  );
  const move = useCallback(
    (index: number, delta: -1 | 1) =>
      setDraft((steps) => steps && movePlanStep(steps, index, delta)),
    []
  );
  const remove = useCallback(
    (id: string) => setDraft((steps) => steps && removePlanStep(steps, id)),
    []
  );
  const add = useCallback(
    () => setDraft((steps) => addPlanStep(steps ?? [], newStepId(), "")),
    []
  );

  const dragProps = useCallback(
    (index: number): React.LiHTMLAttributes<HTMLLIElement> => ({
      onDragStart: (event) => {
        dragIndex.current = index;
        event.dataTransfer.effectAllowed = "move";
      },
      onDragOver: (event) => event.preventDefault(),
      onDrop: (event) => {
        event.preventDefault();
        const from = dragIndex.current;
        dragIndex.current = null;
        if (from === null || from === index) return;
        setDraft((steps) => {
          if (!steps) return steps;
          const next = [...steps];
          const [moved] = next.splice(from, 1);
          if (moved) next.splice(index, 0, moved);
          return next;
        });
      },
    }),
    []
  );

  return { draft, start, cancel, setText, move, remove, add, dragProps };
}
