"use client"

import { Fragment, useEffect, useMemo, useRef, useState } from "react"
import { Filter, Search, Xmark } from "iconoir-react"
import {
  DataCell,
  DataTable,
  DataTableHead,
  DataTableHeadCell,
  DataTableRow,
} from "@/components/kit/data-table"
import { EmptyState } from "@/components/kit/empty-state"
import { Toolbar } from "@/components/kit/controls"
import type { ActivityFilters } from "@/hooks/use-observability-activity"
import { resolveRunRepository } from "@/lib/observability/run-repository"
import { repoShortName } from "@/lib/observability/formatters"
import { formatDollars, formatElapsed, timeAgoShort } from "@/lib/observability/observe-format"
import type { AiCall } from "@/lib/types"
import { cn } from "@/lib/utils"
import { CallExpandedRow } from "./call-expanded-row"
import { CallIo, CallPr, CallStatusIcon, CallWho } from "./call-cells"
import { FilterSelect } from "./filter-select"
import { PaginationControls } from "./pagination-controls"

/** Status, who, where, PR, IO, cost, duration, when. */
const COLUMNS = "14px minmax(0,1fr) 92px 96px 132px 56px 60px 52px"

function ActivitySearchInput({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const [draft, setDraft] = useState(value)
  // Hold the latest onChange in a ref so parent re-renders (SWR revalidation,
  // realtime row arrivals, isLoading flips) don't reset the debounce timer.
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })

  useEffect(() => {
    setDraft(value)
  }, [value])

  useEffect(() => {
    if (draft === value) return
    const handle = window.setTimeout(() => onChangeRef.current(draft), 250)
    return () => window.clearTimeout(handle)
  }, [draft, value])

  return (
    <label className="app-search observe-call-search">
      <Search aria-hidden />
      <input
        type="search"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Search model, repo, PR#…"
        aria-label="Search activity"
      />
      {draft && (
        <button
          type="button"
          onClick={() => setDraft("")}
          aria-label="Clear search"
          className="grid size-4 place-items-center rounded text-[var(--text-3)] hover:text-[var(--text-1)]"
        >
          <Xmark className="size-3" />
        </button>
      )}
    </label>
  )
}

/** The Where cell: the repo's short name, with the full name kept for the hover. */
function callWhere(call: AiCall, reposById: Map<string, { full_name: string }>) {
  if (call.type === "agent") {
    const repository = resolveRunRepository(call, reposById)
    return repository ? { text: repoShortName(repository), full: repository } : { text: "Not recorded" }
  }
  if (!call.repo_id) return { text: "—" }
  const repo = reposById.get(call.repo_id)
  return repo ? { text: repoShortName(repo.full_name), full: repo.full_name } : { text: call.repo_id.slice(0, 8) }
}

/**
 * AI calls in the selected range: 44px rows on desktop, cards below 1024
 * (glyph, model and type, tokens, time). A row expands in place into its
 * detail; the search keeps its own row width and the result filter folds
 * behind a Filters button on a phone.
 */
export function ActivitySection({
  calls,
  isLoading,
  total,
  pages,
  filters,
  reposById,
  expandedCallRowIds,
  onUpdateFilter,
  onExpandedRowToggle,
  onOpenSandboxHealth,
  canOpenSandboxHealth,
}: {
  calls: AiCall[]
  isLoading: boolean
  total: number
  pages: number
  filters: ActivityFilters
  reposById: Map<string, { full_name: string }>
  expandedCallRowIds: string[]
  onUpdateFilter: (key: keyof ActivityFilters, value: ActivityFilters[keyof ActivityFilters]) => void
  onExpandedRowToggle: (call: AiCall, expanded: boolean) => void
  onOpenSandboxHealth: (call: AiCall) => void
  canOpenSandboxHealth: (call: AiCall) => boolean
}) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const expanded = useMemo(() => new Set(expandedCallRowIds), [expandedCallRowIds])

  return (
    <section data-testid="observe-usage-calls" aria-busy={isLoading || undefined}>
      <Toolbar>
        <div className={cn("observe-call-filter", filtersOpen ? "flex" : "hidden lg:flex")} id="observe-call-filters">
          <FilterSelect
            label="Call status"
            allLabel="All results"
            value={filters.status || ""}
            options={[
              { label: "All", value: "" },
              { label: "Success", value: "success" },
              { label: "Failed", value: "failed" },
              { label: "Live", value: "streaming" },
              { label: "Pending", value: "pending" },
              { label: "Cancelled", value: "cancelled" },
            ]}
            onChange={(value) => onUpdateFilter("status", value || undefined)}
          />
        </div>
        <ActivitySearchInput
          value={filters.q ?? ""}
          onChange={(value) => onUpdateFilter("q", value || undefined)}
        />
        <button
          type="button"
          className="observe-filters-toggle lg:hidden"
          aria-expanded={filtersOpen}
          aria-controls="observe-call-filters"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          <Filter aria-hidden="true" />
          Filters
          {filters.status ? <span className="app-count">1</span> : null}
        </button>
      </Toolbar>

      <DataTable columns={COLUMNS} data-testid="observe-calls-table">
        <DataTableHead>
          <DataTableHeadCell><span className="sr-only">Result</span></DataTableHeadCell>
          <DataTableHeadCell>Who</DataTableHeadCell>
          <DataTableHeadCell>Where</DataTableHeadCell>
          <DataTableHeadCell>PR</DataTableHeadCell>
          <DataTableHeadCell>IO</DataTableHeadCell>
          <DataTableHeadCell align="end">Cost</DataTableHeadCell>
          <DataTableHeadCell align="end">Duration</DataTableHeadCell>
          <DataTableHeadCell align="end">When</DataTableHeadCell>
        </DataTableHead>
        {isLoading && calls.length === 0 ? (
          <div role="status" aria-label="Loading AI calls" className="space-y-1">
            {[0, 1, 2].map((row) => <div key={row} className="h-11 animate-pulse rounded-lg bg-[var(--wash)]" />)}
          </div>
        ) : calls.length === 0 ? (
          <EmptyState title="No AI calls match this view" text="Change the date range, the result filter or the search." />
        ) : calls.map((call) => {
          const isExpanded = expanded.has(call.id)
          const repository = resolveRunRepository(call, reposById)
          const toggle = () => onExpandedRowToggle(call, !isExpanded)
          const where = callWhere(call, reposById)
          return (
            <Fragment key={call.id}>
              <DataTableRow
                selected={isExpanded}
                data-testid={`observe-call-${call.id}`}
                className="cursor-pointer"
                onClick={toggle}
              >
                <DataCell variant="lead"><CallStatusIcon call={call} /></DataCell>
                <DataCell variant="main" className="!block">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    id={`observe-call-toggle-${call.id}`}
                    aria-controls={`observe-call-detail-${call.id}`}
                    className="block w-full min-w-0 text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                    onClick={(event) => { event.stopPropagation(); toggle() }}
                  >
                    <CallWho call={call} />
                  </button>
                </DataCell>
                <DataCell deskOnly data-testid={call.type === "agent" ? "run-repository-location" : undefined} title={where.full} translate="no">{where.text}</DataCell>
                <DataCell deskOnly onClick={(event) => event.stopPropagation()}><CallPr call={call} repository={repository} /></DataCell>
                <DataCell><CallIo call={call} /></DataCell>
                <DataCell variant="end" deskOnly>{call.status === "streaming" ? "Live" : formatDollars(call.cost_usd)}</DataCell>
                <DataCell variant="end" deskOnly>{formatElapsed(call.duration_ms)}</DataCell>
                <DataCell variant="end"><time dateTime={call.started_at} title={new Date(call.started_at).toLocaleString()}>{timeAgoShort(call.started_at)}</time></DataCell>
              </DataTableRow>
              {isExpanded && (
                // A row of its own, so table navigation reaches the detail.
                <div role="row" id={`observe-call-detail-${call.id}`} className="observe-call-detail" data-testid="observe-call-detail">
                  <div role="cell" aria-colspan={8}>
                    <CallExpandedRow
                      call={call}
                      repository={repository}
                      canOpenSandboxHealth={canOpenSandboxHealth(call)}
                      onOpenSandboxHealth={onOpenSandboxHealth}
                      onCollapse={() => {
                        toggle()
                        // The detail and its Collapse button unmount; keep the reader on the row.
                        document.getElementById(`observe-call-toggle-${call.id}`)?.focus()
                      }}
                    />
                  </div>
                </div>
              )}
            </Fragment>
          )
        })}
      </DataTable>

      <PaginationControls
        page={filters.page}
        totalPages={pages}
        total={total}
        limit={filters.limit}
        onChange={(page) => onUpdateFilter("page", page)}
      />
    </section>
  )
}
