import type { ControlSessionSummary } from "./session-types";
import {
  groupSessionsByProject,
  type SessionGroupInput,
} from "./session-groups";
import { matchesSessionFilter, sessionState } from "./session-presentation";

export type SessionListSummary = {
  /** "8 sessions in 3 projects" */
  label: string;
  /** How many sessions wait on the operator; 0 hides the attention note. */
  attention: number;
};

const count = (value: number, noun: string) =>
  `${value} ${noun}${value === 1 ? "" : "s"}`;

/**
 * The phone's Sessions row: how many sessions there are, across how many
 * project groups, and how many need attention (the rail's attention filter).
 */
export function summarizeSessionList(
  sessions: Array<SessionGroupInput & Pick<ControlSessionSummary, "queue">>,
  workingIds: ReadonlySet<string>
): SessionListSummary {
  const attention = sessions.filter((session) =>
    matchesSessionFilter(
      sessionState(session, workingIds.has(session.id)),
      "attention"
    )
  ).length;
  if (sessions.length === 0) return { label: "No sessions yet", attention };
  const projects = groupSessionsByProject(sessions).length;
  return {
    label: `${count(sessions.length, "session")} in ${count(projects, "project")}`,
    attention,
  };
}
