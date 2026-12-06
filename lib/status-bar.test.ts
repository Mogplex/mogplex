import { describe, expect, it } from "vitest";
import type { SandboxUiState } from "@/lib/sandbox/ui-state-types";
import {
  buildStatusSegments,
  resolveLaunchAwareSandbox,
  resolveSetupHint,
  sandboxRuntimeFromUiState,
  statusGlyphFor,
  summarizeStatus,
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
      "sessions: 2 running in this tab",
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

  it("should summarize a live or failed task sandbox for the phone row", () => {
    const summaryFor = (taskSandbox: StatusBarInput["taskSandbox"]) =>
      buildStatusSegments(
        input({ onControl: true, repoFullName: "acme/widgets", taskSandbox })
      )[1]?.summary;
    expect(summaryFor("running")).toBe("sandbox running");
    expect(summaryFor("error")).toBe("sandbox error");
    expect(summaryFor("paused")).toBeUndefined();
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
      {
        id: "attention",
        label: "needs attention: 25+",
        tone: "warn",
        summary: "25+ need attention",
      },
      {
        id: "realtime",
        label: "updates: offline",
        tone: "warn",
        summary: "updates offline",
      },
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
      "sessions: none running in this tab",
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
  const id = "sandbox-1";
  it("should map every UI state to a lifecycle word", () => {
    const cases: Array<[SandboxUiState, string]> = [
      [
        { kind: "live", sandboxId: id, previewUrl: "https://p", expiresAt: "" },
        "running",
      ],
      [
        {
          kind: "degraded",
          sandboxId: id,
          reason: "unreachable",
          previewUrl: null,
        },
        "running",
      ],
      [{ kind: "booting", sandboxId: id, phase: "creating" }, "starting"],
      [{ kind: "starting", sandboxId: id, previewUrl: null }, "starting"],
      [{ kind: "paused", sandboxId: id, snapshotId: null }, "paused"],
      [
        { kind: "stopped", sandboxId: id, reason: null, branch: "main" },
        "stopped",
      ],
      [{ kind: "errored", sandboxId: id, message: "boom" }, "error"],
      [{ kind: "no_sandbox", branch: null, lastSandboxId: null }, "none"],
      [{ kind: "no_session" }, "none"],
    ];
    for (const [state, expected] of cases)
      expect(sandboxRuntimeFromUiState(state)).toBe(expected);
  });

  it("should report a booting sandbox that is pausing as paused", () => {
    expect(
      sandboxRuntimeFromUiState({
        kind: "booting",
        sandboxId: id,
        phase: "installing",
        runtimeStatus: "pausing",
      })
    ).toBe("paused");
  });
});

describe("resolveLaunchAwareSandbox", () => {
  it("should prefer a failed launch, then an in-flight launch, over the record", () => {
    expect(
      resolveLaunchAwareSandbox({
        record: "running",
        creating: true,
        launchFailed: true,
      })
    ).toBe("error");
    expect(
      resolveLaunchAwareSandbox({
        record: null,
        creating: true,
        launchFailed: false,
      })
    ).toBe("starting");
    expect(
      resolveLaunchAwareSandbox({
        record: "paused",
        creating: false,
        launchFailed: false,
      })
    ).toBe("paused");
    expect(
      resolveLaunchAwareSandbox({
        record: null,
        creating: false,
        launchFailed: false,
      })
    ).toBeNull();
  });
});

describe("statusGlyphFor", () => {
  it("should draw running work as the run glyph and live updates as done", () => {
    const [sandbox, sessions, realtime] = buildStatusSegments(
      input({
        sandboxCounts: { running: 2, paused: 0 },
        runningSessions: 1,
        realtime: "connected",
      })
    );
    expect(sandbox && statusGlyphFor(sandbox)).toBe("run");
    expect(sessions && statusGlyphFor(sessions)).toBe("run");
    expect(realtime && statusGlyphFor(realtime)).toBe("done");
  });

  it("should map warnings, errors and idle state to warn, fail and queued", () => {
    const glyphs = buildStatusSegments(
      input({
        onControl: true,
        repoFullName: "acme/widgets",
        taskSandbox: "error",
        attention: { count: 3, hasMore: false },
        realtime: "connecting",
      })
    ).map(statusGlyphFor);
    expect(glyphs).toEqual([null, "fail", "warn", "queued"]);
  });

  it("should leave the setup hint and a starting task sandbox readable", () => {
    const [sandbox, hint] = buildStatusSegments(
      input({
        onControl: true,
        repoFullName: "acme/widgets",
        taskSandbox: "starting",
        setupHint: "Sync repositories",
      })
    ).slice(1);
    expect(sandbox && statusGlyphFor(sandbox)).toBe("run");
    expect(hint && statusGlyphFor(hint)).toBeNull();
  });
});

describe("summarizeStatus", () => {
  it("should join what needs a look behind the most severe glyph", () => {
    expect(
      summarizeStatus(
        buildStatusSegments(
          input({
            sandboxCounts: { running: 2, paused: 0 },
            attention: { count: 3, hasMore: false },
            realtime: "connected",
          })
        )
      )
    ).toEqual({ label: "2 running · 3 need attention", glyph: "warn" });
  });

  it("should use the singular for one waiting item", () => {
    expect(
      summarizeStatus(
        buildStatusSegments(input({ attention: { count: 1, hasMore: false } }))
      ).label
    ).toBe("1 needs attention");
  });

  it("should fall back to the first segment when nothing needs a look", () => {
    expect(
      summarizeStatus(
        buildStatusSegments(
          input({
            sandboxCountsLoaded: true,
            attention: { count: 0, hasMore: false },
          })
        )
      )
    ).toEqual({ label: "sandboxes: none running", glyph: "queued" });
    expect(summarizeStatus([])).toEqual({ label: "Status", glyph: null });
  });
});
