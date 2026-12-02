"use client"

import type { ComponentProps } from "react"
import Link from "next/link"
import { Plus, RefreshDouble, Search } from "iconoir-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  AUTOMATION_LIST_FILTERS,
  formatRunCostUsd,
  type AutomationListFilter,
} from "@/lib/flows/automation-list"

export type AutomationCreateState = "loading" | "ready" | "needs-connection"

/**
 * "New automation", or the step that has to come first: connecting GitHub.
 * Passes its props through so a popover trigger can anchor on it.
 */
export function AutomationPrimaryAction({
  createState,
  connectionsHref,
  testId,
  ...buttonProps
}: {
  createState: AutomationCreateState
  connectionsHref: string
  testId: string
} & ComponentProps<"button">) {
  if (createState === "needs-connection") {
    return (
      <Button asChild size="sm" data-testid={testId} className="h-8 text-[13px] font-semibold">
        <Link href={connectionsHref}>Connect GitHub</Link>
      </Button>
    )
  }

  return (
    <Button
      type="button"
      size="sm"
      data-testid={testId}
      disabled={createState === "loading"}
      className="h-8 text-[13px] font-semibold"
      {...buttonProps}
    >
      {createState === "loading" ? (
        <RefreshDouble aria-hidden="true" className="size-3.5 animate-spin" />
      ) : (
        <Plus aria-hidden="true" className="size-3.5" />
      )}
      {createState === "loading" ? "Loading GitHub" : "New automation"}
    </Button>
  )
}

/**
 * The list page's title row: counts and spend, search, the one segmented
 * filter, and the page's single primary action.
 */
export function AutomationsPageHeader({
  counts,
  costLast7dUsd,
  search,
  onSearchChange,
  filter,
  onFilterChange,
  primaryAction,
}: {
  counts: Record<AutomationListFilter, number>
  costLast7dUsd: number
  search: string
  onSearchChange: (value: string) => void
  filter: AutomationListFilter
  onFilterChange: (filter: AutomationListFilter) => void
  primaryAction: React.ReactNode
}) {
  return (
    <header
      data-testid="automations-page-header"
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex min-w-0 items-baseline gap-3.5">
        <h1 className="text-xl font-semibold tracking-[-0.01em] text-foreground">Automations</h1>
        <p data-testid="automations-summary" className="text-[12.5px] text-muted-foreground">
          {counts.live} live · {counts.draft} draft{counts.draft === 1 ? "" : "s"} ·{" "}
          <span className="font-mono">{formatRunCostUsd(costLast7dUsd)}</span> last 7 days
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex h-8 w-60 items-center gap-2 rounded-md border border-border bg-secondary px-2.5 text-muted-foreground focus-within:border-ring focus-within:text-foreground">
          <Search aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="sr-only">Search automations</span>
          <input
            type="search"
            data-testid="automations-search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search automations"
            className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[13px] text-foreground shadow-none outline-none placeholder:text-muted-foreground"
          />
        </label>
        <div
          role="group"
          aria-label="Filter automations"
          data-testid="automations-filter"
          className="inline-flex h-8 overflow-hidden rounded-md border border-border bg-secondary"
        >
          {AUTOMATION_LIST_FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filter === option.value}
              data-testid={`automations-filter-${option.value}`}
              onClick={() => onFilterChange(option.value)}
              className={cn(
                "inline-flex items-center px-3 text-[13px] font-medium transition-colors",
                filter === option.value ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
              {option.value === "attention" && counts.attention > 0 ? (
                <span className="ml-1.5 font-mono text-accent-amber">{counts.attention}</span>
              ) : null}
            </button>
          ))}
        </div>
        {primaryAction}
      </div>
    </header>
  )
}
