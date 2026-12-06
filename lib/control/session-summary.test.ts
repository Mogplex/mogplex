import { describe, expect, it } from "vitest";
import { summarizeSessionList } from "./session-summary";
import type { ControlSessionQueue, SessionQueueStatus } from "./session-types";

function session(
  id: string,
  project: string | null,
  status: SessionQueueStatus | null = null
) {
  const queue: ControlSessionQueue | undefined = status
    ? {
        status,
        displayTitle: id,
        repo: "acme/widgets",
        branch: null,
        pullRequest: null,
        costCents: null,
        startedAt: null,
      }
    : undefined;
  return {
    id,
    project,
    repo_id: project ? `repo-${project}` : null,
    updated_at: "2026-12-01T12:00:00Z",
    queue,
  };
}

describe("summarizeSessionList", () => {
  it("should count sessions across their project groups", () => {
    const summary = summarizeSessionList(
      [session("a", "widgets"), session("b", "widgets"), session("c", "docs")],
      new Set()
    );
    expect(summary.label).toBe("3 sessions in 2 projects");
  });

  it("should count unlinked sessions as the rail's Unlinked group", () => {
    expect(
      summarizeSessionList(
        [session("a", null), session("b", null), session("c", "widgets")],
        new Set()
      ).label
    ).toBe("3 sessions in 2 projects");
  });

  it("should use the singular for one session in one project", () => {
    expect(
      summarizeSessionList([session("a", "widgets")], new Set()).label
    ).toBe("1 session in 1 project");
  });

  it("should count sessions that need input or failed as needing attention", () => {
    const summary = summarizeSessionList(
      [
        session("a", "widgets", "needs_input"),
        session("b", "widgets", "failed"),
        session("c", "docs", "running"),
        session("d", "docs", "done"),
      ],
      new Set()
    );
    expect(summary.attention).toBe(2);
    expect(summary.attentionLabel).toBe("2 need attention");
  });

  it("should use the singular for one session that needs attention", () => {
    expect(
      summarizeSessionList([session("a", "widgets", "failed")], new Set())
        .attentionLabel
    ).toBe("1 needs attention");
  });

  it("should not claim there are no sessions while the list loads or failed", () => {
    expect(
      summarizeSessionList([], new Set(), { loaded: false, error: null }).label
    ).toBe("Loading sessions");
    expect(
      summarizeSessionList([], new Set(), { loaded: true, error: "boom" }).label
    ).toBe("Sessions did not load");
  });

  it("should say there are no sessions yet when the list is empty", () => {
    expect(summarizeSessionList([], new Set())).toEqual({
      label: "No sessions yet",
      attention: 0,
      attentionLabel: null,
    });
  });
});
