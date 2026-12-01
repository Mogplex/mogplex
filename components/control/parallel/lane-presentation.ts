import {
  CheckCircle,
  Circle,
  Pause,
  RefreshDouble,
  WarningCircle,
  XmarkCircle,
} from "iconoir-react";
import type {
  ParallelLaneCheck,
  ParallelLaneStatus,
} from "@/lib/control/parallel-runs";

type Presentation = { label: string; icon: typeof Circle; tone: string };

/** Lane state as text plus icon; color is a third, redundant cue. */
export const LANE_STATUS: Record<ParallelLaneStatus, Presentation> = {
  running: { label: "Running", icon: RefreshDouble, tone: "text-accent-blue" },
  succeeded: { label: "Finished", icon: CheckCircle, tone: "text-addg" },
  failed: { label: "Failed", icon: XmarkCircle, tone: "text-delr" },
  stopped: { label: "Stopped", icon: Pause, tone: "text-accent-amber" },
  not_started: { label: "Not started", icon: Circle, tone: "text-ink-400" },
};

export const CHECK_STATUS: Record<ParallelLaneCheck["status"], Presentation> = {
  passed: { label: "passed", icon: CheckCircle, tone: "text-addg" },
  failed: { label: "failed", icon: XmarkCircle, tone: "text-delr" },
  blocked: {
    label: "unconfirmed",
    icon: WarningCircle,
    tone: "text-accent-amber",
  },
  not_run: { label: "not run", icon: Circle, tone: "text-ink-400" },
  skipped: { label: "skipped", icon: Circle, tone: "text-ink-400" },
};

export const CHECK_LABEL: Record<ParallelLaneCheck["kind"], string> = {
  typecheck: "Typecheck",
  lint: "Lint",
  build: "Build",
  test: "Tests",
};

export function shortModelName(modelId: string | null): string {
  if (!modelId) return "Default model";
  return modelId.split("/").pop() ?? modelId;
}
