import { describe, expect, it } from "vitest";
import {
  presentSessionQueue,
  toolPullRequest,
  type SessionQueueFacts,
} from "./session-queue";
import type { DeliverySnapshot } from "@/lib/run-delivery/types";

function facts(overrides: Partial<SessionQueueFacts> = {}): SessionQueueFacts {
  return {
    sessionId: "session-1",
    title: "Fix header",
    repoFullName: "acme/widgets",
    request: null,
    callStatus: null,
    callStartedAt: null,
    runStatus: null,
    runCreatedAt: null,
    runUpdatedAt: null,
    runBranch: null,
    runHasSandbox: false,
    runDelivery: null,
    worktreeBranch: null,
    pendingApprovals: 0,
    costUsd: null,
    pullRequestTool: null,
    pullRequestOutput: null,
    ...overrides,
  };
}

function delivery(overrides: Partial<DeliverySnapshot> = {}): DeliverySnapshot {
  return {
    observedAt: "2026-12-01T10:00:00.000Z",
    repairRevision: "r1",
    pullRequest: {
      number: 741,
      url: "https://github.com/acme/widgets/pull/741",
      state: "open",
      headSha: "abc",
      draft: false,
      mergeSha: null,
    },
    checks: {
      state: "success",
      failed: [],
      pending: 0,
      total: 3,
      incomplete: false,
    },
    review: { state: "none", unresolved: 0, incomplete: false },
    deployment: { state: "not_reported", environment: null, url: null },
    ...overrides,
  };
}

describe("presentSessionQueue", () => {
  it("should need input when an approval is pending even while the turn streams", () => {
    const queue = presentSessionQueue(
      facts({ callStatus: "streaming", pendingApprovals: 1 })
    );
    expect(queue.status).toBe("needs_input");
  });

  it("should need input when the external run waits on the operator", () => {
    expect(
      presentSessionQueue(
        facts({
          runStatus: "awaiting_input",
          runUpdatedAt: "2026-12-01T10:00:00Z",
        })
      ).status
    ).toBe("needs_input");
  });

  it("should report queued and running turns with when they started", () => {
    const queued = presentSessionQueue(
      facts({ callStatus: "pending", callStartedAt: "2026-12-01T10:00:00Z" })
    );
    expect(queued).toMatchObject({
      status: "queued",
      startedAt: "2026-12-01T10:00:00Z",
    });
    const running = presentSessionQueue(
      facts({ callStatus: "streaming", callStartedAt: "2026-12-01T10:00:00Z" })
    );
    expect(running).toMatchObject({
      status: "running",
      startedAt: "2026-12-01T10:00:00Z",
    });
  });

  it("should report a failed latest turn and drop the start time", () => {
    expect(
      presentSessionQueue(
        facts({ callStatus: "failed", callStartedAt: "2026-12-01T10:00:00Z" })
      )
    ).toMatchObject({ status: "failed", startedAt: null });
  });

  it("should let a later Control turn supersede the external run state", () => {
    const queue = presentSessionQueue(
      facts({
        runStatus: "failed",
        runCreatedAt: "2026-12-01T09:00:00Z",
        runUpdatedAt: "2026-12-01T09:30:00Z",
        callStatus: "streaming",
        callStartedAt: "2026-12-01T10:00:00Z",
      })
    );
    expect(queue).toMatchObject({
      status: "running",
      startedAt: "2026-12-01T10:00:00Z",
    });
  });

  it("should time a running external run from its creation", () => {
    expect(
      presentSessionQueue(
        facts({
          runStatus: "streaming",
          runCreatedAt: "2026-12-01T09:00:00Z",
          runUpdatedAt: "2026-12-01T09:30:00Z",
        })
      ).startedAt
    ).toBe("2026-12-01T09:00:00Z");
  });

  it("should map delivery progress to ready, open, and merged states", () => {
    const done = { runStatus: "success", runUpdatedAt: "2026-12-01T10:00:00Z" };
    expect(
      presentSessionQueue(facts({ ...done, runDelivery: delivery() }))
    ).toMatchObject({
      status: "ready_for_review",
      pullRequest: {
        number: 741,
        state: "open",
        checks: "success",
        ready: true,
      },
    });
    expect(
      presentSessionQueue(
        facts({
          ...done,
          runDelivery: delivery({
            checks: {
              state: "failure",
              failed: ["lint"],
              pending: 0,
              total: 3,
              incomplete: false,
            },
          }),
        })
      )
    ).toMatchObject({
      status: "pr_open",
      pullRequest: { checks: "failure", ready: false },
    });
    const merged = delivery();
    if (merged.pullRequest) merged.pullRequest.state = "merged";
    expect(
      presentSessionQueue(facts({ ...done, runDelivery: merged })).status
    ).toBe("merged");
  });

  it("should fall back to the Control pull request tool result", () => {
    const queue = presentSessionQueue(
      facts({
        callStatus: "success",
        pullRequestTool: "github_create_pull_request",
        pullRequestOutput: { ok: true, created: true, pullRequestNumber: 12 },
      })
    );
    expect(queue).toMatchObject({
      status: "pr_open",
      pullRequest: { number: 12, state: "open", checks: null },
    });
  });

  it("should be done when finished work has no open pull request", () => {
    expect(presentSessionQueue(facts({ callStatus: "success" })).status).toBe(
      "done"
    );
    expect(presentSessionQueue(facts()).status).toBe("done");
  });

  it("should show the branch only when a sandbox or worktree holds it", () => {
    expect(
      presentSessionQueue(
        facts({ runBranch: "fix/header", runHasSandbox: false })
      ).branch
    ).toBeNull();
    expect(
      presentSessionQueue(
        facts({ runBranch: "fix/header", runHasSandbox: true })
      ).branch
    ).toBe("fix/header");
    expect(
      presentSessionQueue(
        facts({
          worktreeBranch: "mission/a",
          runBranch: "fix/header",
          runHasSandbox: true,
        })
      ).branch
    ).toBe("mission/a");
  });

  it("should round recorded cost to cents and leave unknown cost empty", () => {
    expect(presentSessionQueue(facts({ costUsd: "0.4251" })).costCents).toBe(
      43
    );
    expect(presentSessionQueue(facts({ costUsd: 1.2 })).costCents).toBe(120);
    expect(presentSessionQueue(facts({ costUsd: null })).costCents).toBeNull();
  });

  it("should derive the display title from the first request", () => {
    const request = "Repository: acme/widgets\n\nFix the checkout rounding bug";
    expect(
      presentSessionQueue(facts({ title: request.slice(0, 30), request }))
        .displayTitle
    ).toBe("Fix the checkout rounding bug");
  });
});

describe("toolPullRequest", () => {
  it("should ignore failed or unrelated tool results", () => {
    expect(
      toolPullRequest("github_create_pull_request", { error: "nope" })
    ).toBeNull();
    expect(
      toolPullRequest(null, { ok: true, pullRequestNumber: 3 })
    ).toBeNull();
    expect(
      toolPullRequest("github_create_pull_request", {
        ok: true,
        pullRequestNumber: 0,
      })
    ).toBeNull();
  });

  it("should read merge results", () => {
    expect(
      toolPullRequest("github_merge_pull_request", {
        ok: true,
        pullRequestNumber: 4,
        merged: true,
      })
    ).toMatchObject({ state: "merged" });
    expect(
      toolPullRequest("github_merge_pull_request", {
        ok: true,
        pullRequestNumber: 4,
        merged: false,
        queued: true,
      })
    ).toMatchObject({ state: "open" });
  });

  it("should read status results and judge review readiness", () => {
    const status = {
      ok: true,
      pullRequestNumber: 9,
      state: "open",
      draft: false,
      checkRollupState: "success",
      reviewDecision: null,
      unresolvedReviewThreadCount: 0,
    };
    expect(toolPullRequest("github_pull_request_status", status)).toEqual({
      number: 9,
      state: "open",
      draft: false,
      checks: "success",
      ready: true,
    });
    expect(
      toolPullRequest("github_pull_request_status", {
        ...status,
        unresolvedReviewThreadCount: 2,
      })?.ready
    ).toBe(false);
    expect(
      toolPullRequest("github_pull_request_status", {
        ...status,
        checkRollupState: "error",
      })
    ).toMatchObject({ checks: "failure", ready: false });
    expect(
      toolPullRequest("github_pull_request_status", { ...status, draft: true })
        ?.ready
    ).toBe(false);
  });
});
