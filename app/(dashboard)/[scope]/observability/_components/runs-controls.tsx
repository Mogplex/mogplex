"use client"

import { Chip, Toolbar } from "@/components/kit/controls"
import type { JobsFilters } from "@/hooks/use-observability"
import { FilterSelect } from "./filter-select"

export function RunsControls({
  jobsLoading,
  jobFilters,
  isCurrentPendingView,
  onUpdateJobFilter,
}: {
  jobsLoading: boolean
  jobFilters: JobsFilters
  isCurrentPendingView: boolean
  onUpdateJobFilter: (key: keyof JobsFilters, value: JobsFilters[keyof JobsFilters]) => void
}) {
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
        <div>
          <p className="app-meta m-0">Inspect work, review its output, or open the workspace to continue.</p>
          {isCurrentPendingView ? (
            <p className="app-meta m-0 text-[var(--text-1)]">
              Current active work across all dates.
            </p>
          ) : null}
        </div>
        {jobsLoading && <span className="app-meta animate-pulse">Loading runs…</span>}
      </div>

      <Toolbar data-testid="observe-runs-toolbar">
        <FilterSelect
          label="Run status"
          value={jobFilters.status || ""}
          options={[
            { label: "All", value: "" },
            { label: "Pending", value: "pending" },
            { label: "Running", value: "running" },
            { label: "Needs input", value: "awaiting_input" },
            { label: "Success", value: "success" },
            { label: "Failed", value: "failed" },
            { label: "Cancelled", value: "cancelled" },
          ]}
          onChange={(value) => onUpdateJobFilter("status", value || undefined)}
        />
        <FilterSelect
          label="Source"
          value={jobFilters.sourceKind || ""}
          options={[
            { label: "All", value: "" },
            { label: "Flow", value: "flow" },
            { label: "Trigger", value: "trigger" },
            { label: "Assignment", value: "assignment" },
            { label: "Manual Retry", value: "manual_retry" },
            { label: "Agent Run", value: "agent_run" },
          ]}
          onChange={(value) => onUpdateJobFilter("sourceKind", value || undefined)}
        />
        <Chip
          pressed={Boolean(jobFilters.onlyRepairable)}
          onClick={() => onUpdateJobFilter("onlyRepairable", !jobFilters.onlyRepairable || undefined)}
        >
          Repairable only
        </Chip>
      </Toolbar>
    </>
  )
}
