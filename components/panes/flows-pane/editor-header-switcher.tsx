"use client"

import Link from "next/link"
import { Copy, NavArrowDown, NavArrowLeft, Page, Plus, Settings, Trash } from "iconoir-react"
import { cn } from "@/lib/utils"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  automationLifecycle,
  splitAutomationName,
  type AutomationLifecycle,
} from "@/lib/flows/automation-list"
import type { Flow } from "@/lib/types"

const LIFECYCLE_DOT: Record<AutomationLifecycle, string> = {
  live: "bg-accent-green",
  paused: "bg-muted-foreground",
  draft: "border border-muted-foreground bg-transparent",
}

export type EditorSwitcherFlow = Pick<Flow, "id" | "name" | "status" | "published_version_id" | "draft_graph">

export type EditorSwitcherActions = {
  onConfigureTrigger: () => void
  onDuplicate: () => void
  onSaveAsTemplate: () => void
  onDelete: () => void
}

/**
 * "← Automations / ● Name ▾". The name stays editable in place; the chevron
 * opens the switcher with the other automations and this one's actions.
 */
export function EditorBreadcrumbSwitcher({
  backHref,
  flows,
  selectedFlow,
  name,
  onNameChange,
  onSelectFlow,
  newAutomationHref,
  actions,
  nameLocked = false,
  nameLockedTitle,
  triggerSetupLocked = false,
}: {
  backHref: string
  flows: EditorSwitcherFlow[]
  selectedFlow: EditorSwitcherFlow
  name: string
  onNameChange: (name: string) => void
  onSelectFlow: (flowId: string) => void
  newAutomationHref: string
  actions: EditorSwitcherActions
  /** Read-only during a replay or a version diff; the draft must not change behind them. */
  nameLocked?: boolean
  nameLockedTitle?: string
  /** Trigger setup selects the trigger node, which waits for the replay or diff too. */
  triggerSetupLocked?: boolean
}) {
  const lifecycle = automationLifecycle(selectedFlow)
  const { base, suffix } = splitAutomationName(name)
  return (
    <nav aria-label="Breadcrumb" className="flex shrink items-center gap-1.5">
      <Link
        href={backHref}
        data-testid="flow-editor-back"
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <NavArrowLeft aria-hidden="true" className="size-4" />
        <span className="sr-only @6xl/flows:not-sr-only">Automations</span>
      </Link>
      <span aria-hidden="true" className="hidden text-border @6xl/flows:inline">/</span>
      <div className="flex h-8 min-w-[120px] shrink items-center rounded-md border border-border bg-secondary pl-2.5 focus-within:border-ring">
        <span
          aria-hidden="true"
          className={cn("mr-2 size-[7px] shrink-0 rounded-full", LIFECYCLE_DOT[lifecycle])}
        />
        {/*
          The overlay sizes the switcher to the name's real width, and the
          minmax(0, max-content) track gives it no minimum, so the row never
          spills over its neighbours. At rest it shows the name split at " · "
          so the suffix truncates first and the name stays whole; focus shows
          the input, which sits on top of it.
        */}
        <span className="relative grid h-full min-w-0 max-w-[280px] shrink grid-cols-[minmax(0,max-content)] items-center">
          <input
            aria-label="Automation name"
            data-testid="flow-name-input"
            value={name}
            readOnly={nameLocked}
            title={nameLocked ? nameLockedTitle : undefined}
            onChange={(event) => { if (!nameLocked) onNameChange(event.target.value) }}
            className="peer absolute inset-0 h-full w-full min-w-0 border-0 bg-transparent p-0 text-[13px] font-semibold text-foreground opacity-0 shadow-none outline-none focus:opacity-100"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none flex min-w-0 whitespace-nowrap text-[13px] font-semibold text-foreground peer-focus:invisible"
          >
            <span className="min-w-0 truncate">{base}</span>
            {suffix ? (
              <span className="min-w-0 shrink-[1000] truncate">{`\u00a0·\u00a0${suffix}`}</span>
            ) : null}
          </span>
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Switch automation"
            data-testid="flow-switcher"
            className="grid h-full w-7 shrink-0 place-items-center rounded-r-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <NavArrowDown aria-hidden="true" className="size-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-72" data-testid="flow-switcher-menu">
            <DropdownMenuLabel className="text-xs text-muted-foreground">Automations</DropdownMenuLabel>
            <div className="max-h-64 overflow-y-auto">
              {flows.map((flow) => (
                <DropdownMenuItem
                  key={flow.id}
                  onSelect={() => onSelectFlow(flow.id)}
                  aria-current={flow.id === selectedFlow.id ? "page" : undefined}
                  className={cn("text-[13px]", flow.id === selectedFlow.id && "bg-accent/60 font-medium")}
                >
                  <span
                    aria-hidden="true"
                    className={cn("size-[7px] shrink-0 rounded-full", LIFECYCLE_DOT[automationLifecycle(flow)])}
                  />
                  <span className="truncate">{flow.name}</span>
                  <span className="sr-only">, {automationLifecycle(flow)}</span>
                </DropdownMenuItem>
              ))}
            </div>
            <DropdownMenuItem asChild className="text-[13px]">
              <Link href={newAutomationHref}>
                <Plus aria-hidden="true" />
                New automation
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">This automation</DropdownMenuLabel>
            <DropdownMenuItem
              data-testid="flow-trigger-setup-button"
              disabled={triggerSetupLocked}
              onSelect={actions.onConfigureTrigger}
              className="text-[13px]"
            >
              <Settings aria-hidden="true" />
              Trigger setup
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={actions.onDuplicate} className="text-[13px]">
              <Copy aria-hidden="true" />
              Duplicate automation
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={actions.onSaveAsTemplate} className="text-[13px]">
              <Page aria-hidden="true" />
              Save as template
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={actions.onDelete} className="text-[13px]">
              <Trash aria-hidden="true" />
              Delete automation
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  )
}
