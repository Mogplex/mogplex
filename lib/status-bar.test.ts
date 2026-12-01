import { describe, expect, it } from "vitest";
import {
  buildStatusSegments,
  resolveSetupHint,
  sandboxRuntimeFromUiState,
  type StatusBarInput,
} from "./status-bar";

function input(overrides: Partial<StatusBarInput> = {}): StatusBarInput {
  return {
    onControl: false,
    repoFullName: null,
    branch: null,
    taskSandbox: null,
    sandboxCounts: { running: 0, paused: 0 },
    sandboxCountsLoaded: false,
    runningSessions: null,
    realtime: null,
    attention: null,
    setupHint: null,
    ...overrides,
  };
}

const labels = (value: StatusBarInput) =>
  buildStatusSegments(value).map((segment) => segment.label);

describe("buildStatusSegments", () => {
  it("should show the selected session's repository, branch, and sandbox on Control", () => {
    expect(
      labels(
        input({
          onControl: true,
          repoFullName: "acme/widgets",
          branch: "work/one",
          taskSandbox: "paused",
          sandboxCounts: { running: 3, paused: 1 },
          sandboxCountsLoaded: true,
          runningSessions: 2,
          realtime: "connected",
          attention: { count: 1, hasMore: false },
        })
      )
    ).toEqual([
      "acme/widgets · work/one",
      "sandbox: paused",
      "sessions: 2 running",
      "needs attention: 1",
      "updates: live",
    ]);
  });

  it("should report a missing task sandbox when a repository is selected", () => {
    const segments = buildStatusSegments(
      input({ onControl: true, repoFullName: "acme/widgets" })
    );
    expect(segments[0]).toEqual({
      id: "context",
      label: "acme/widgets",
      tone: "neutral",
    });
    expect(segments[1]).toEqual({
      id: "sandbox",
      label: "sandbox: none",
      tone: "muted",
    });
  });

  it("should summarize known sandboxes when no repository is selected", () => {
    expect(labels(input({ sandboxCounts: { running: 2, paused: 1 } }))).toEqual(
      ["sandboxes: 2 running · 1 paused"]
    );
    expect(labels(input({ sandboxCounts: { running: 0, paused: 0 } }))).toEqual(
      []
    );
    expect(
      labels(
        input({
          sandboxCounts: { running: 0, paused: 0 },
          sandboxCountsLoaded: true,
        })
      )
    ).toEqual(["sandboxes: none running"]);
  });

  it("should mark waiting work and offline updates as needing attention", () => {
    const segments = buildStatusSegments(
      input({
        attention: { count: 25, hasMore: true },
        realtime: "disconnected",
      })
    );
    expect(segments).toEqual([
      { id: "attention", label: "needs attention: 25+", tone: "warn" },
      { id: "realtime", label: "updates: offline", tone: "warn" },
    ]);
    expect(
      buildStatusSegments(input({ attention: { count: 0, hasMore: false } }))
    ).toEqual([
      { id: "attention", label: "needs attention: 0", tone: "muted" },
    ]);
  });

  it("should omit session and realtime state when Control is not mounted", () => {
    expect(labels(input({ onControl: true }))).toEqual([]);
    expect(labels(input({ runningSessions: 0 }))).toEqual([
      "sessions: none running",
    ]);
  });

  it("should append the setup hint last", () => {
    expect(
      labels(
        input({
          setupHint: "Install GitHub App",
          attention: { count: 0, hasMore: false },
        })
      )
    ).toEqual(["needs attention: 0", "next: Install GitHub App"]);
  });
});

describe("resolveSetupHint", () => {
  it("should hint only after repositories load empty", () => {
    expect(
      resolveSetupHint({
        reposLoading: true,
        repoCount: 0,
        githubActionLabel: null,
      })
    ).toBeNull();
    expect(
      resolveSetupHint({
        reposLoading: false,
        repoCount: 3,
        githubActionLabel: "Connect GitHub",
      })
    ).toBeNull();
    expect(
      resolveSetupHint({
        reposLoading: false,
        repoCount: 0,
        githubActionLabel: "Connect GitHub",
      })
    ).toBe("Connect GitHub");
    expect(
      resolveSetupHint({
        reposLoading: false,
        repoCount: 0,
        githubActionLabel: null,
      })
    ).toBe("Sync repositories");
  });
});

describe("sandboxRuntimeFromUiState", () => {
  it("should map every UI state to a lifecycle word", () => {
    expect(sandboxRuntimeFromUiState("live")).toBe("running");
    expect(sandboxRuntimeFromUiState("degraded")).toBe("running");
    expect(sandboxRuntimeFromUiState("booting")).toBe("starting");
    expect(sandboxRuntimeFromUiState("starting")).toBe("starting");
    expect(sandboxRuntimeFromUiState("paused")).toBe("paused");
    expect(sandboxRuntimeFromUiState("stopped")).toBe("stopped");
    expect(sandboxRuntimeFromUiState("errored")).toBe("error");
    expect(sandboxRuntimeFromUiState("no_sandbox")).toBe("none");
    expect(sandboxRuntimeFromUiState("no_session")).toBe("none");
  });
});
