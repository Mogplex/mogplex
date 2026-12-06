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
  /** Short phrase for the phone summary row, set only when it needs a look. */
  summary?: string;
};

/** Board status glyphs used by the bar (a subset of the kit `StatusIcon`). */
export type StatusGlyph = "done" | "warn" | "fail" | "run" | "queued";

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
  disconnected: {
    label: "updates: offline",
    tone: "warn",
    summary: "updates offline",
  },
};

/** Task sandbox states worth a word on the phone summary row. */
const SUMMARIZED_TASK_STATES = new Set<SandboxRuntimeState>([
  "running",
  "starting",
  "error",
]);

function sandboxSegment(input: StatusBarInput): StatusSegment | null {
  if (input.onControl && input.repoFullName) {
    const state = input.taskSandbox ?? "none";
    return {
      id: "sandbox",
      label: `sandbox: ${state}`,
      tone: SANDBOX_TONES[state],
      ...(SUMMARIZED_TASK_STATES.has(state)
        ? { summary: `sandbox ${state}` }
        : {}),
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
      ...(running > 0 ? { summary: `${running} running` } : {}),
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
    const shown = `${count}${hasMore ? "+" : ""}`;
    segments.push({
      id: "attention",
      label: `needs attention: ${shown}`,
      tone: count > 0 ? "warn" : "muted",
      ...(count > 0
        ? {
            summary: `${shown} ${count === 1 && !hasMore ? "needs" : "need"} attention`,
          }
        : {}),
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
 * The 12px glyph beside a segment. Running work (sandboxes, sessions) reads as
 * the blue half circle, live updates as a check, idle state as a dashed ring;
 * the repository context and setup hint carry no status glyph.
 */
export function statusGlyphFor(segment: StatusSegment): StatusGlyph | null {
  if (segment.id === "context" || segment.id === "hint") return null;
  switch (segment.tone) {
    case "ok":
      return segment.id === "realtime" ? "done" : "run";
    case "warn":
      return "warn";
    case "error":
      return "fail";
    case "neutral":
      return segment.id === "sandbox" ? "run" : null;
    case "muted":
      return "queued";
  }
}

const GLYPH_WEIGHT: Record<StatusGlyph, number> = {
  fail: 4,
  warn: 3,
  run: 2,
  done: 1,
  queued: 0,
};

/**
 * The phone's one-line summary: the phrases that need a look ("2 running ·
 * 3 need attention") behind the most severe glyph, or the first segment when
 * nothing does.
 */
export function summarizeStatus(segments: StatusSegment[]): {
  label: string;
  glyph: StatusGlyph | null;
} {
  let glyph: StatusGlyph | null = null;
  const phrases: string[] = [];
  for (const segment of segments) {
    if (segment.summary) phrases.push(segment.summary);
    const candidate = statusGlyphFor(segment);
    if (
      candidate &&
      (!glyph || GLYPH_WEIGHT[candidate] > GLYPH_WEIGHT[glyph])
    ) {
      glyph = candidate;
    }
  }
  if (phrases.length > 0) return { label: phrases.join(" · "), glyph };
  const first = segments[0];
  if (!first) return { label: "Status", glyph: null };
  return { label: first.label, glyph: statusGlyphFor(first) };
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
