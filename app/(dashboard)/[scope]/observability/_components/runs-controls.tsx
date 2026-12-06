"use client"

import { useState, type ReactNode } from "react"
import { Filter, Wrench } from "iconoir-react"
import { Chip, Toolbar } from "@/components/kit/controls"
import { StatusIcon } from "@/components/kit/status-icon"
import type { JobsFilters, RealtimeConnection } from "@/hooks/use-observability"
import { cn } from "@/lib/utils"
import { FilterSelect } from "./filter-select"

const CONNECTION_LABEL: Record<RealtimeConnection, string> = {
  connecting: "Connecting…",
  connected: "Live",
  disconnected: "Updates paused",
}

/**
 * Status, source and repairable filters, with the list's live-update state at
 * the end. Below 1024 the filters fold behind one "Filters" button beside the
 * date range, which the page head hides at that width.
 */
export function RunsControls({
  jobFilters,
  isCurrentPendingView,
  connection,
  phoneRange,
  onUpdateJobFilter,
}: {
  jobFilters: JobsFilters
  isCurrentPendingView: boolean
  connection: RealtimeConnection
  phoneRange?: ReactNode
  onUpdateJobFilter: (key: keyof JobsFilters, value: JobsFilters[keyof JobsFilters]) => void
}) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const activeFilters = [jobFilters.status, jobFilters.sourceKind, jobFilters.onlyRepairable].filter(Boolean).length
  return (
    <Toolbar data-testid="observe-runs-toolbar">
      <button
        type="button"
        className="observe-filters-toggle lg:hidden"
        aria-expanded={filtersOpen}
        aria-controls="observe-run-filters"
        onClick={() => setFiltersOpen((open) => !open)}
      >
        <Filter aria-hidden="true" />
        Filters
        {activeFilters > 0 ? <span className="app-count">{activeFilters}</span> : null}
      </button>
      {phoneRange ? <div className="lg:hidden">{phoneRange}</div> : null}
      <div
        id="observe-run-filters"
        className={cn("observe-run-filters", filtersOpen ? "flex" : "hidden lg:flex")}
      >
        <FilterSelect
          label="Run status"
          allLabel="All statuses"
          value={jobFilters.status || ""}
          options={[
            { label: "All", value: "" },
            { label: "Pending", value: "pending" },
            { label: "Running", value: "running" },
            { label: "Needs your input", value: "awaiting_input" },
            { label: "Success", value: "success" },
            { label: "Failed", value: "failed" },
            { label: "Cancelled", value: "cancelled" },
          ]}
          onChange={(value) => onUpdateJobFilter("status", value || undefined)}
        />
        <FilterSelect
          label="Source"
          allLabel="All sources"
          value={jobFilters.sourceKind || ""}
          options={[
            { label: "All", value: "" },
            { label: "Flow", value: "flow" },
            { label: "Trigger", value: "trigger" },
            { label: "Assignment", value: "assignment" },
            { label: "Manual retry", value: "manual_retry" },
            { label: "Agent run", value: "agent_run" },
          ]}
          onChange={(value) => onUpdateJobFilter("sourceKind", value || undefined)}
        />
        <Chip
          pressed={Boolean(jobFilters.onlyRepairable)}
          onClick={() => onUpdateJobFilter("onlyRepairable", !jobFilters.onlyRepairable || undefined)}
        >
          <Wrench aria-hidden="true" className="size-3" />
          Repairable only
        </Chip>
      </div>
      {isCurrentPendingView ? <span className="app-meta hidden lg:inline">Current active work across all dates.</span> : null}
      <span className="observe-live hidden lg:inline-flex" role="status" data-testid="observe-runs-live">
        {connection === "connected" ? <StatusIcon state="done" className="size-3" /> : null}
        {CONNECTION_LABEL[connection]}
      </span>
    </Toolbar>
  )
}
