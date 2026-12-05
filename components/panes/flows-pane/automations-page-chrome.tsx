"use client"

import type { ComponentProps } from "react"
import Link from "next/link"
import { Plus, RefreshDouble } from "iconoir-react"
import { Button } from "@/components/ui/button"
import { Chip, ChipRow, SearchField, Toolbar } from "@/components/kit/controls"
import {
  AUTOMATION_LIST_FILTERS,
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
      <Button asChild data-testid={testId}>
        <Link href={connectionsHref}>Connect GitHub</Link>
      </Button>
    )
  }

  return (
    <Button
      type="button"
      data-testid={testId}
      disabled={createState === "loading"}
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

/** Search over the list and the one filter chip row with its counts. */
export function AutomationsFilterBar({
  counts,
  search,
  onSearchChange,
  filter,
  onFilterChange,
}: {
  counts: Record<AutomationListFilter, number>
  search: string
  onSearchChange: (value: string) => void
  filter: AutomationListFilter
  onFilterChange: (filter: AutomationListFilter) => void
}) {
  return (
    <>
      <Toolbar className="pt-4">
        <SearchField
          label="Search automations"
          value={search}
          onChange={onSearchChange}
          className="w-60"
          testId="automations-search"
        />
      </Toolbar>
      <ChipRow role="group" aria-label="Filter automations" data-testid="automations-filter">
        {AUTOMATION_LIST_FILTERS.map((option) => (
          <Chip
            key={option.value}
            pressed={filter === option.value}
            count={counts[option.value]}
            data-testid={`automations-filter-${option.value}`}
            onClick={() => onFilterChange(option.value)}
          >
            {option.label}
          </Chip>
        ))}
      </ChipRow>
    </>
  )
}
