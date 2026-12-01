"use client";

import { useId } from "react";
import { Hammer, Notes } from "iconoir-react";
import {
  controlModeLabel,
  formatModeChipLabel,
  planProgress,
  type ControlSessionMode,
  type SessionPlan,
} from "@/lib/control/session-plan";

const MODE_HELP: Record<ControlSessionMode, string> = {
  plan: "Plan mode: the agent reads the repository and saves a plan. It cannot change files until you approve the plan.",
  run: "Build mode: the agent edits files and runs commands.",
};

/**
 * The composer's Plan/Build switch. It shows the plan's progress once a plan
 * exists, so the operator sees "Build · 3/7" while the agent works.
 */
export function ModeChip({
  mode,
  plan,
  status = "ready",
  onRetry,
  disabled = false,
  onChange,
  className = "",
}: {
  mode: ControlSessionMode;
  plan: SessionPlan | null;
  /** Until the saved mode loads, the chip claims neither Plan nor Build. */
  status?: "loading" | "ready" | "error";
  onRetry?: () => void;
  disabled?: boolean;
  onChange: (mode: ControlSessionMode) => void;
  className?: string;
}) {
  const descriptionId = useId();
  if (status !== "ready") {
    return (
      <button
        type="button"
        data-testid="control-mode-chip"
        data-mode="unknown"
        disabled={status === "loading"}
        onClick={onRetry}
        title={
          status === "loading"
            ? "Loading this session's mode."
            : "Could not load this session's mode. Select to try again."
        }
        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] text-ink-400 transition-colors hover:bg-ink-800 disabled:cursor-wait ${className}`}
      >
        <Notes className="size-3.5" strokeWidth={1.6} aria-hidden="true" />
        {status === "loading" ? "Loading mode" : "Mode unavailable"}
      </button>
    );
  }
  const next: ControlSessionMode = mode === "plan" ? "run" : "plan";
  const progress = plan && plan.steps.length > 0 ? planProgress(plan) : null;
  const Icon = mode === "plan" ? Notes : Hammer;
  return (
    <>
      <button
        type="button"
        data-testid="control-mode-chip"
        data-mode={mode}
        disabled={disabled}
        onClick={() => onChange(next)}
        title={`${MODE_HELP[mode]} Select to switch to ${controlModeLabel(next)}.`}
        aria-describedby={descriptionId}
        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
          mode === "plan"
            ? "bg-accent-blue/10 text-accent-blue hover:bg-accent-blue/20"
            : "text-ink-300 hover:bg-ink-800"
        } ${className}`}
      >
        <Icon className="size-3.5" strokeWidth={1.6} aria-hidden="true" />
        {formatModeChipLabel(mode, plan)}
      </button>
      <span id={descriptionId} className="sr-only">
        {MODE_HELP[mode]}
        {progress
          ? ` ${progress.finished} of ${progress.total} plan steps finished.`
          : ""}{" "}
        Select to switch to {controlModeLabel(next)}.
      </span>
    </>
  );
}
