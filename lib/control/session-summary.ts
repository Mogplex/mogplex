import type { ControlSessionSummary } from "./session-types";
import {
  groupSessionsByProject,
  type SessionGroupInput,
} from "./session-groups";
import { matchesSessionFilter, sessionState } from "./session-presentation";
import { resolveSessionListState } from "./session-list-state";

export type SessionListSummary = {
  /** "8 sessions in 3 projects" */
  label: string;
  /** How many sessions wait on the operator; 0 hides the attention note. */
  attention: number;
  /** "1 needs attention", "3 need attention"; null when none do. */
  attentionLabel: string | null;
};

/** Whether the list has loaded; an empty list only means "none" once it has. */
export type SessionListLoad = { loaded: boolean; error: string | null };

const count = (value: number, noun: string) =>
  `${value} ${noun}${value === 1 ? "" : "s"}`;

/**
 * The phone's Sessions row: how many sessions there are, across how many
 * project groups, and how many need attention (the rail's attention filter).
 * The groups are the rail's, which the row opens on, so Unlinked and Linked
 * repository count as groups too.
 */
export function summarizeSessionList(
  sessions: Array<SessionGroupInput & Pick<ControlSessionSummary, "queue">>,
  workingIds: ReadonlySet<string>,
  load?: SessionListLoad
): SessionListSummary {
  const attention = sessions.filter((session) =>
    matchesSessionFilter(
      sessionState(session, workingIds.has(session.id)),
      "attention"
    )
  ).length;
  const attentionLabel =
    attention > 0
      ? `${attention} ${attention === 1 ? "needs" : "need"} attention`
      : null;
  const state = resolveSessionListState({
    loaded: load?.loaded ?? true,
    error: load?.error ?? null,
    count: sessions.length,
  });
  if (state === "error")
    return { label: "Sessions did not load", attention, attentionLabel };
  if (state === "loading")
    return { label: "Loading sessions", attention, attentionLabel };
  if (state === "empty")
    return { label: "No sessions yet", attention, attentionLabel };
  const projects = groupSessionsByProject(sessions).length;
  return {
    label: `${count(sessions.length, "session")} in ${count(projects, "project")}`,
    attention,
    attentionLabel,
  };
}
