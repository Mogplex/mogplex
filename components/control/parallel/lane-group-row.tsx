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
        className="app-list-row app-list-row--tall control-session-row w-full"
      >
        <ViewColumns3 aria-hidden="true" className="text-[var(--text-3)]" strokeWidth={1.8} />
        <span className="app-list-row-main">
          <span className="app-list-row-title" title={title}>{title}</span>
          <span className="app-list-row-sub">
            {sessions.length} parallel sessions
          </span>
        </span>
        <NavArrowRight aria-hidden="true" className={`size-3 shrink-0 text-[var(--text-4)] transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />
      </button>
      {open ? <div className="control-group-list ml-3 border-l border-[var(--line)] pl-1">{sessions.map(renderSession)}</div> : null}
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
