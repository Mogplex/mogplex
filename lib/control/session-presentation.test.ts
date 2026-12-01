import { describe, expect, it } from "vitest";
import {
  formatElapsed,
  matchesSessionFilter,
  pullRequestBadge,
  sessionDisplayTitle,
  sessionMetaParts,
  sessionState,
  sortByAttention,
} from "./session-presentation";
import type { ControlSessionQueue, SessionQueueStatus } from "./session-types";

const NOW = Date.parse("2026-12-01T12:00:00Z");

function queue(
  overrides: Partial<ControlSessionQueue> = {}
): ControlSessionQueue {
  return {
    status: "done",
    displayTitle: "Fix header",
    repo: "acme/widgets",
    branch: null,
    pullRequest: null,
    costCents: null,
    startedAt: null,
    ...overrides,
  };
}

const withStatus = (status: SessionQueueStatus) => ({
  queue: queue({ status }),
});

describe("sessionState", () => {
  it("should label every state with text, not color alone", () => {
    expect(sessionState(withStatus("needs_input"))).toMatchObject({
      label: "Needs input",
      tone: "attention",
    });
    expect(sessionState(withStatus("ready_for_review"))?.label).toBe(
      "Ready to review"
    );
    expect(sessionState(withStatus("pr_open"))?.label).toBe("PR open");
    expect(sessionState(withStatus("failed"))?.label).toBe("Failed");
  });

  it("should show a chat streaming in this tab as running", () => {
    expect(sessionState(withStatus("done"), true)?.status).toBe("running");
    expect(sessionState({}, true)?.status).toBe("running");
  });

  it("should keep needs input ahead of local streaming", () => {
    expect(sessionState(withStatus("needs_input"), true)?.status).toBe(
      "needs_input"
    );
  });

  it("should be unknown without queue data or local activity", () => {
    expect(sessionState({})).toBeNull();
  });
});

describe("filters and ordering", () => {
  it("should group states into the filter chips", () => {
    const matches = (
      status: SessionQueueStatus,
      filter: Parameters<typeof matchesSessionFilter>[1]
    ) => matchesSessionFilter(sessionState(withStatus(status)), filter);
    expect(matches("needs_input", "attention")).toBe(true);
    expect(matches("failed", "attention")).toBe(true);
    expect(matches("running", "attention")).toBe(false);
    expect(matches("queued", "running")).toBe(true);
    expect(matches("running", "running")).toBe(true);
    expect(matches("ready_for_review", "review")).toBe(true);
    expect(matches("pr_open", "review")).toBe(true);
    expect(matches("merged", "review")).toBe(false);
    expect(matchesSessionFilter(null, "all")).toBe(true);
    expect(matchesSessionFilter(null, "running")).toBe(false);
  });

  it("should lift sessions that need input and keep the rest in order", () => {
    const items = [
      { id: "a", status: "done" as const },
      { id: "b", status: "needs_input" as const },
      { id: "c", status: "running" as const },
      { id: "d", status: "needs_input" as const },
    ];
    expect(
      sortByAttention(items, (item) =>
        sessionState(withStatus(item.status))
      ).map((item) => item.id)
    ).toEqual(["b", "d", "a", "c"]);
  });
});

describe("sessionMetaParts", () => {
  it("should show repo, branch, PR, cost, and elapsed time for live work", () => {
    const parts = sessionMetaParts(
      {
        updated_at: "2026-12-01T11:00:00Z",
        queue: queue({
          status: "running",
          branch: "fix/header",
          pullRequest: {
            number: 123,
            state: "open",
            draft: false,
            checks: "pending",
            ready: false,
          },
          costCents: 42,
          startedAt: "2026-12-01T11:55:00Z",
        }),
      },
      { showRepo: true, repoFallback: null, live: true, now: NOW }
    );
    expect(parts.map((part) => part.text)).toEqual([
      "acme/widgets",
      "fix/header",
      "#123 ●",
      "$0.42",
      "5m",
    ]);
    expect(parts.find((part) => part.key === "pr")?.label).toBe(
      "pull request #123, open, checks running"
    );
  });

  it("should omit repo when grouped by project and show age when idle", () => {
    const parts = sessionMetaParts(
      { updated_at: "2026-12-01T09:00:00Z", queue: queue({ costCents: 0 }) },
      { showRepo: false, repoFallback: "acme/widgets", live: false, now: NOW }
    );
    expect(parts.map((part) => part.text)).toEqual(["3h ago"]);
  });

  it("should fall back to the stored project without queue data", () => {
    const parts = sessionMetaParts(
      { updated_at: "2026-12-01T11:59:30Z" },
      { showRepo: true, repoFallback: "Unlinked", live: false, now: NOW }
    );
    expect(parts.map((part) => part.text)).toEqual(["Unlinked", "just now"]);
  });
});

describe("formatting", () => {
  it("should format elapsed time compactly", () => {
    expect(formatElapsed("2026-12-01T11:59:40Z", NOW)).toBe("<1m");
    expect(formatElapsed("2026-12-01T10:55:00Z", NOW)).toBe("1h 5m");
    expect(formatElapsed("2026-12-01T10:00:00Z", NOW)).toBe("2h");
    expect(formatElapsed("2026-11-29T09:00:00Z", NOW)).toBe("2d 3h");
  });

  it("should mark PR checks with a symbol and spell them out for screen readers", () => {
    expect(
      pullRequestBadge({
        number: 7,
        state: "merged",
        draft: false,
        checks: "success",
        ready: false,
      })
    ).toEqual({
      text: "#7 ✓",
      label: "pull request #7, merged, checks passed",
    });
    expect(
      pullRequestBadge({
        number: 7,
        state: "open",
        draft: true,
        checks: "failure",
        ready: false,
      })
    ).toEqual({
      text: "#7 ✗",
      label: "pull request #7, draft, checks failing",
    });
    expect(
      pullRequestBadge({
        number: 7,
        state: "open",
        draft: false,
        checks: null,
        ready: false,
      }).text
    ).toBe("#7");
  });

  it("should prefer the server display title and derive one otherwise", () => {
    expect(
      sessionDisplayTitle({
        title: "Repository: a/b\nShip it",
        queue: queue({ displayTitle: "Server" }),
      })
    ).toBe("Server");
    expect(sessionDisplayTitle({ title: "Repository: a/b\nShip it" })).toBe(
      "Ship it"
    );
  });
});
