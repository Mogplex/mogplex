"use client";

import {
  UNLINKED_GROUP_NAME,
  UNLINKED_SESSION_DESCRIPTION,
} from "@/lib/control/session-groups";
import {
  sessionDisplayTitle,
  sessionMetaParts,
  type SessionStatePresentation,
} from "@/lib/control/session-presentation";
import type { ControlSessionSummary } from "@/lib/control/session-types";
import { SessionRowActions } from "./session-list-actions";
import { SessionStateMark } from "./session-state-mark";

/** Shape carries the state; colour only reinforces it. */
export function SessionStateGlyph({
  state,
}: {
  state: SessionStatePresentation | null;
}) {
  if (!state) return <span aria-hidden="true" className="size-3.5 shrink-0" />;
  return <SessionStateMark status={state.status} />;
}

export function SessionRow({
  session,
  state,
  selected,
  onSelect,
  onDelete,
  showProject = false,
}: {
  session: ControlSessionSummary;
  state: SessionStatePresentation | null;
  selected: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => Promise<boolean>;
  showProject?: boolean;
}) {
  const displayTitle = sessionDisplayTitle(session);
  const live = state?.status === "running" || state?.status === "queued";
  const parts = sessionMetaParts(session, {
    showRepo: showProject,
    repoFallback: session.repo_id ? session.project : UNLINKED_GROUP_NAME,
    live,
  });
  return (
    <SessionRowActions session={session} onDelete={onDelete}>
      <button
        type="button"
        aria-current={selected ? "true" : undefined}
        data-control-session-id={session.id}
        onClick={() => onSelect(session.id)}
        className="app-list-row app-list-row--tall control-session-row flex-1"
      >
        <SessionStateGlyph state={state} />
        <span className="app-list-row-main">
          <span className="app-list-row-title" title={displayTitle}>
            {displayTitle}
          </span>
          <span
            title={session.repo_id ? undefined : UNLINKED_SESSION_DESCRIPTION}
            className="app-list-row-sub"
          >
            {state ? <span>{state.label}</span> : null}
            {parts.map((part, index) => (
              <span key={part.key}>
                {state || index > 0 ? (
                  <span aria-hidden="true"> · </span>
                ) : null}
                {part.label ? (
                  <>
                    <span aria-hidden="true">{part.text}</span>
                    <span className="sr-only">{` ${part.label}`}</span>
                  </>
                ) : (
                  <span className={part.key === "time" ? "tabular-nums" : undefined}>
                    {state || index > 0 ? ` ${part.text}` : part.text}
                  </span>
                )}
              </span>
            ))}
          </span>
        </span>
      </button>
    </SessionRowActions>
  );
}
