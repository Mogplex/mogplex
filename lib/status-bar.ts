import type { SandboxUiState } from "@/lib/sandbox/ui-state-types";

/**
 * Presentation for the app status bar: operational state only (selected
 * repository and branch, sandbox lifecycle, running sessions, work waiting on
 * the operator, realtime updates). Setup hints appear only when no repository
 * is available yet.
 */

export type RealtimeState = "connecting" | "connected" | "disconnected";

export type SandboxRuntimeState =
  | "running"
  | "starting"
  | "paused"
  | "stopped"
  | "error"
  | "none";

export type StatusTone = "neutral" | "ok" | "warn" | "error" | "muted";

export type StatusSegmentId =
  | "context"
  | "sandbox"
  | "sessions"
  | "attention"
  | "realtime"
  | "hint";

export type StatusSegment = {
  id: StatusSegmentId;
  label: string;
  tone: StatusTone;
};

export type StatusBarInput = {
  /** Command Center (or its repository workspace) owns the current route. */
  onControl: boolean;
  repoFullName: string | null;
  branch: string | null;
  /** Lifecycle of the sandbox the selected session uses. */
  taskSandbox: SandboxRuntimeState | null;
  /** Sandbox records known to the client, by lifecycle. */
  sandboxCounts: { running: number; paused: number };
  /** True when this route loads the sandbox list, so zero is real. */
  sandboxCountsLoaded: boolean;
  /**
   * Sessions streaming in this browser tab (client state, not the server's
   * count); null when Command Center is not mounted.
   */
  runningSessions: number | null;
  /** Command Center's realtime subscription; null when not mounted. */
  realtime: RealtimeState | null;
  /** Pending approvals; null while unknown (loading or failed). */
  attention: { count: number; hasMore: boolean } | null;
  setupHint: string | null;
};

const SANDBOX_TONES: Record<SandboxRuntimeState, StatusTone> = {
  running: "ok",
  starting: "neutral",
  paused: "muted",
  stopped: "muted",
  error: "error",
  none: "muted",
};

const REALTIME_SEGMENTS: Record<RealtimeState, Omit<StatusSegment, "id">> = {
  connected: { label: "updates: live", tone: "ok" },
  connecting: { label: "updates: connecting", tone: "muted" },
  disconnected: { label: "updates: offline", tone: "warn" },
};

function sandboxSegment(input: StatusBarInput): StatusSegment | null {
  if (input.onControl && input.repoFullName) {
    const state = input.taskSandbox ?? "none";
    return {
      id: "sandbox",
      label: `sandbox: ${state}`,
      tone: SANDBOX_TONES[state],
    };
  }
  const { running, paused } = input.sandboxCounts;
  const parts: string[] = [];
  if (running > 0) parts.push(`${running} running`);
  if (paused > 0) parts.push(`${paused} paused`);
  if (parts.length > 0) {
    return {
      id: "sandbox",
      label: `sandboxes: ${parts.join(" · ")}`,
      tone: running > 0 ? "ok" : "muted",
    };
  }
  // Routes that do not load the sandbox list omit the count instead of
  // claiming that none are running.
  if (!input.sandboxCountsLoaded) return null;
  return { id: "sandbox", label: "sandboxes: none running", tone: "muted" };
}

/** Builds the ordered status bar segments for the current route state. */
export function buildStatusSegments(input: StatusBarInput): StatusSegment[] {
  const segments: StatusSegment[] = [];
  if (input.onControl && input.repoFullName) {
    segments.push({
      id: "context",
      label: input.branch
        ? `${input.repoFullName} · ${input.branch}`
        : input.repoFullName,
      tone: "neutral",
    });
  }
  const sandbox = sandboxSegment(input);
  if (sandbox) segments.push(sandbox);
  if (input.runningSessions !== null) {
    segments.push({
      id: "sessions",
      label:
        input.runningSessions > 0
          ? `sessions: ${input.runningSessions} running in this tab`
          : "sessions: none running in this tab",
      tone: input.runningSessions > 0 ? "ok" : "muted",
    });
  }
  if (input.attention) {
    const { count, hasMore } = input.attention;
    segments.push({
      id: "attention",
      label: `needs attention: ${count}${hasMore ? "+" : ""}`,
      tone: count > 0 ? "warn" : "muted",
    });
  }
  if (input.realtime) {
    segments.push({ id: "realtime", ...REALTIME_SEGMENTS[input.realtime] });
  }
  if (input.setupHint) {
    segments.push({
      id: "hint",
      label: `next: ${input.setupHint}`,
      tone: "neutral",
    });
  }
  return segments;
}

/**
 * The only next-step hint the status bar keeps: connecting GitHub or syncing
 * repositories while none are available. Returns null while repositories load.
 */
export function resolveSetupHint({
  reposLoading,
  repoCount,
  githubActionLabel,
}: {
  reposLoading: boolean;
  repoCount: number;
  githubActionLabel: string | null;
}): string | null {
  if (reposLoading || repoCount > 0) return null;
  return githubActionLabel ?? "Sync repositories";
}

/**
 * Lifecycle for a sandbox that may still be launching. A failed launch reads
 * as error and an in-flight launch as starting, even before a record exists;
 * otherwise the record's own state applies (null when there is none).
 */
export function resolveLaunchAwareSandbox({
  record,
  creating,
  launchFailed,
}: {
  record: SandboxRuntimeState | null;
  creating: boolean;
  launchFailed: boolean;
}): SandboxRuntimeState | null {
  if (launchFailed) return "error";
  if (creating) return "starting";
  return record;
}

/**
 * Collapses the sandbox UI state machine into the lifecycle words shown. A
 * booting record that is pausing reads as paused, matching the operator's
 * last action.
 */
export function sandboxRuntimeFromUiState(
  state: SandboxUiState
): SandboxRuntimeState {
  switch (state.kind) {
    case "live":
    case "degraded":
      return "running";
    case "booting":
      return state.runtimeStatus === "pausing" ? "paused" : "starting";
    case "starting":
      return "starting";
    case "paused":
      return "paused";
    case "stopped":
      return "stopped";
    case "errored":
      return "error";
    case "no_sandbox":
    case "no_session":
      return "none";
  }
}
