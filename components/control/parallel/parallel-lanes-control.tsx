"use client";

import { Minus, Plus, ViewColumns3 } from "iconoir-react";
import { resizeLaneModels } from "@/lib/control/parallel-runs";
import { ModelChip } from "../model-chip";

const STEP_CLASS = "control-icon-btn";

/**
 * "Parallel" control for the new-session composer: how many sibling sessions
 * (lanes) to start from one request, and the model each added lane uses.
 * Lane 1 always uses the composer's model chip; added lanes default to it.
 *
 * There is deliberately no maximum: AGENTS.md forbids user-facing limits
 * without explicit approval. The cost is stated instead: every lane is its own
 * agent run, and the note below says so before Start.
 */
export function ParallelLanesControl({
  laneModels,
  onChange,
  modelId,
  modelIds,
  modelsLoading,
  disabled,
}: {
  laneModels: Array<string | null>;
  onChange: (laneModels: Array<string | null>) => void;
  /** The composer's model, which lane 1 and unset lanes follow. */
  modelId: string | null;
  modelIds: string[];
  modelsLoading: boolean;
  disabled: boolean;
}) {
  const count = Math.max(1, laneModels.length);
  const setCount = (next: number) =>
    onChange(resizeLaneModels(laneModels, next));
  const label = count === 1 ? "1 session" : `${count} sessions`;

  return (
    <div className="contents">
      <div
        role="group"
        aria-label="Parallel sessions"
        className="control-stepper"
      >
        <span className="inline-flex items-center">
          <ViewColumns3
            className="mr-1.5 size-3.5 text-[var(--text-3)]"
            strokeWidth={1.6}
            aria-hidden="true"
          />
          Parallel
        </span>
        <button
          type="button"
          className={STEP_CLASS}
          aria-label="Remove a parallel session"
          disabled={disabled || count <= 1}
          onClick={() => setCount(count - 1)}
        >
          <Minus className="size-3.5" strokeWidth={1.8} />
        </button>
        <output
          aria-live="polite"
          data-testid="parallel-lane-count"
          className="min-w-[4.5rem] text-center text-sm font-medium tabular-nums text-[var(--text-1)]"
        >
          {label}
        </output>
        <button
          type="button"
          className={STEP_CLASS}
          aria-label="Add a parallel session"
          aria-describedby={count > 1 ? "parallel-lanes-cost" : undefined}
          disabled={disabled}
          onClick={() => setCount(count + 1)}
        >
          <Plus className="size-3.5" strokeWidth={1.8} />
        </button>
      </div>
      {count > 1 ? (
        <p
          id="parallel-lanes-cost"
          data-testid="parallel-lanes-cost"
          className="app-meta w-full"
        >
          {count} agent runs will start now, each billed separately.
        </p>
      ) : null}
      {laneModels.slice(1).map((laneModel, offset) => {
        const lane = offset + 2;
        return (
          <div
            key={lane}
            role="group"
            aria-label={`Lane ${lane} model`}
            className="flex items-center gap-1"
          >
            <span className="app-meta">Lane {lane}</span>
            <ModelChip
              modelId={laneModel ?? modelId}
              modelIds={modelIds}
              onSelect={(next) =>
                onChange(
                  laneModels.map((current, index) =>
                    index === lane - 1 ? next : current
                  )
                )
              }
              disabled={disabled}
              loading={modelsLoading}
            />
          </div>
        );
      })}
    </div>
  );
}
