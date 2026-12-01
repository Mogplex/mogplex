import { CheckCircle, Circle, WarningCircle, XmarkCircle } from "iconoir-react";
import type { ParallelLaneCheck } from "@/lib/control/parallel-summary";

type Presentation = { label: string; icon: typeof Circle; tone: string };

/** Check state as text plus icon; color is a third, redundant cue. */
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

/** A lane is still working when its queue state is queued or running. */
export function laneIsWorking(lane: { queue?: { status: string } }): boolean {
  return lane.queue?.status === "running" || lane.queue?.status === "queued";
}
