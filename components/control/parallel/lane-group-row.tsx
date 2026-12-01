"use client";

import { useState, type ReactNode } from "react";
import { NavArrowRight, ViewColumns3 } from "iconoir-react";
import {
  groupParallelLanes,
  type SessionListItem,
} from "@/lib/control/parallel-runs";
import { sessionDisplayTitle } from "@/lib/control/session-presentation";
import type { ControlSessionSummary } from "@/lib/control/session-types";

/**
 * One parent row for sibling lanes started from the same request. It opens
 * on its own while one of its lanes is selected.
 */
function LaneGroupRow({
  sessions,
  selectedId,
  renderSession,
}: {
  sessions: ControlSessionSummary[];
  selectedId: string | null;
  renderSession: (session: ControlSessionSummary) => ReactNode;
}) {
  const [toggled, setToggled] = useState<boolean | null>(null);
  const holdsSelection = sessions.some((session) => session.id === selectedId);
  const open = toggled ?? holdsSelection;
  const title = sessionDisplayTitle(sessions[0]);
  return (
    <div data-testid="parallel-lane-group">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setToggled(!open)}
        className="flex w-full min-w-0 items-start gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-ink-300 transition-colors hover:bg-ink-800"
      >
        <ViewColumns3 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-ink-400" strokeWidth={1.8} />
        <span className="min-w-0 flex-1">
          <span className="block truncate" title={title}>{title}</span>
          <span className="block text-xs text-ink-400">
            {sessions.length} parallel sessions
          </span>
        </span>
        <NavArrowRight aria-hidden="true" className={`mt-0.5 size-3 shrink-0 text-ink-400 transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />
      </button>
      {open ? <div className="ml-3 space-y-px border-l border-ink-800 pl-2">{sessions.map(renderSession)}</div> : null}
    </div>
  );
}

/** Session rows with sibling lanes folded under one parent row. */
export function SessionItems({
  sessions,
  selectedId,
  renderSession,
  limit,
}: {
  sessions: ControlSessionSummary[];
  selectedId: string | null;
  renderSession: (session: ControlSessionSummary) => ReactNode;
  /** Top-level rows to show; a lane group counts as one. */
  limit?: number;
}) {
  const items: SessionListItem<ControlSessionSummary>[] =
    groupParallelLanes(sessions);
  return (limit === undefined ? items : items.slice(0, limit)).map((item) =>
    item.kind === "session" ? (
      renderSession(item.session)
    ) : (
      <LaneGroupRow
        key={item.groupId}
        sessions={item.sessions}
        selectedId={selectedId}
        renderSession={renderSession}
      />
    )
  );
}

/** How many top-level rows a list shows once lanes are folded. */
export function sessionItemCount(sessions: ControlSessionSummary[]): number {
  return groupParallelLanes(sessions).length;
}
