"use client"

import { useEffect, type ReactNode, type SVGProps } from "react"
import { Handle, Position, useUpdateNodeInternals } from "@xyflow/react"
import { Check, Plus, Xmark } from "iconoir-react"
import { cn } from "@/lib/utils"
import { FAILURE_HANDLE_ID } from "@/lib/flows/graph"
import { formatRunMetrics } from "@/lib/flows/node-presentation"
import type { FlowAgentHarness, FlowAgentNodeRole } from "@/lib/types"
import { FLOW_AGENT_HARNESS_OPTIONS } from "./constants"
import type { FlowNodeDisplay } from "./node-display"
import type { FlowNodeLibraryItem } from "./types"

export function getRoleTheme(role: FlowAgentNodeRole) {
  switch (role) {
    case "edit":
      return {
        shell: "flows-node-type-edit",
        badge: "flows-node-chip flows-node-chip-accent",
      }
    case "triage":
      return {
        shell: "flows-node-type-violet",
        badge: "flows-node-chip flows-node-chip-accent",
      }
    case "review":
    default:
      return {
        shell: "flows-node-type-review",
        badge: "flows-node-chip flows-node-chip-accent",
      }
  }
}

export function FlowHarnessIcon({
  harness,
  ...props
}: SVGProps<SVGSVGElement> & { harness: FlowAgentHarness }) {
  const option =
    FLOW_AGENT_HARNESS_OPTIONS.find((candidate) => candidate.value === harness)
    ?? FLOW_AGENT_HARNESS_OPTIONS[0]
  const Icon = option.icon
  return <Icon {...props} />
}

/** A source port on the node's trailing edge, with the label its footer prints. */
export type FlowNodePort = {
  id: string | null
  label: string
}

/**
 * Port placement. The main output sits level with the input so a straight
 * chain draws straight; a second output (else, on error) sits on the footer
 * row beside its label.
 */
function portStyle(index: number, vertical: boolean) {
  if (vertical) return index === 0 ? { left: "50%" } : { left: "auto", right: 24 }
  return index === 0 ? { top: "50%" } : { top: "auto", bottom: 6 }
}

/** Proposed and diffed nodes say what would happen to them, not how they ran. */
const PATCH_STATE: Partial<Record<FlowNodeDisplay["variant"], { prefix: string; footer: string }>> = {
  ghost: { prefix: "+", footer: "new" },
  changed: { prefix: "~", footer: "changed" },
  removed: { prefix: "−", footer: "removed" },
}

function LastRunState({ display }: { display: FlowNodeDisplay }) {
  const patchState = PATCH_STATE[display.variant]
  if (patchState) return <span>{patchState.footer}</span>
  const run = display.lastRun
  if (!run) return <span>not run yet</span>
  const metrics = formatRunMetrics(run.durationMs, run.costUsd)
  if (run.status === "success") {
    return (
      <span className="flows-node-run flows-node-run-ok">
        <Check aria-hidden />
        {metrics || "last run ok"}
      </span>
    )
  }
  if (run.status === "failed") {
    return (
      <span className="flows-node-run flows-node-run-error">
        <Xmark aria-hidden />
        {metrics ? `failed · ${metrics}` : "failed"}
      </span>
    )
  }
  return <span>{metrics ? `${run.status} · ${metrics}` : run.status}</span>
}

export type FlowNodeShellProps = {
  nodeId: string
  selected: boolean
  display: FlowNodeDisplay
  kicker: string
  title: string
  icon: ReactNode
  /** Agents carry the accent on their icon so they stand out from plumbing. */
  accentIcon?: boolean
  contract?: ReactNode
  contractMono?: boolean
  target?: boolean
  outputs?: FlowNodePort[]
  errorPort?: boolean
  compact?: boolean
  footer?: boolean
}

/**
 * The one anatomy every canvas node shares: icon, kicker, title, a contract
 * line, and a footer with the last run and the labelled output ports.
 */
export function FlowNodeShell({
  nodeId,
  selected,
  display,
  kicker,
  title,
  icon,
  accentIcon = false,
  contract,
  contractMono = false,
  target = true,
  outputs = [],
  errorPort = false,
  compact = false,
  footer = true,
}: FlowNodeShellProps) {
  const vertical = display.direction === "vertical"
  const ports: FlowNodePort[] = errorPort
    ? [...outputs, { id: FAILURE_HANDLE_ID, label: "on error" }]
    : outputs
  const updateNodeInternals = useUpdateNodeInternals()
  // Handles move between the side and the bottom when the graph's direction
  // changes; React Flow caches handle positions until told to measure again.
  useEffect(() => {
    updateNodeInternals(nodeId)
  }, [display.direction, ports.length, nodeId, updateNodeInternals])

  // Replaying a run that failed here calls out the missing handler in place.
  const failedWithoutHandler = display.variant === "fail"
  const showErrorSlot =
    errorPort && !display.hasErrorHandler && display.onAddErrorHandler &&
    (display.variant === "default" || failedWithoutHandler)
  const patchState = PATCH_STATE[display.variant]

  return (
    <div
      data-variant={display.variant}
      data-selected={selected ? "true" : undefined}
      className={cn(
        "flows-node-card",
        `flows-node-variant-${display.variant}`,
        compact && "flows-node-compact",
      )}
    >
      {target ? (
        <Handle
          type="target"
          position={vertical ? Position.Top : Position.Left}
          className="flows-node-handle flows-node-handle-target"
        />
      ) : null}
      {ports.map((port, index) => (
        <Handle
          key={port.id ?? "default"}
          id={port.id ?? undefined}
          type="source"
          position={vertical ? Position.Bottom : Position.Right}
          style={portStyle(index, vertical)}
          aria-label={`${port.label} port`}
          className={cn(
            "flows-node-handle flows-node-handle-source",
            port.id === FAILURE_HANDLE_ID && "flows-node-handle-error",
          )}
        />
      ))}
      <div className="flows-node-head">
        <span className={cn("flows-node-icon", accentIcon && "flows-node-icon-accent")} aria-hidden>
          {icon}
        </span>
        <div className="min-w-0">
          <div className="flows-node-kicker">
            {patchState ? `${patchState.prefix} ${kicker}` : kicker}
          </div>
          <div className="flows-node-title" title={title}>{title}</div>
        </div>
      </div>
      {contract ? (
        <div className={cn("flows-node-contract", contractMono && "font-mono")}>{contract}</div>
      ) : (
        <div className="h-3" />
      )}
      {display.variant === "fail" && display.runNote ? (
        <div data-testid={`flow-node-run-note-${nodeId}`} className="flows-node-run-note" title={display.runNote}>
          {display.runNote}
        </div>
      ) : null}
      {footer ? (
        <div className="flows-node-footer">
          <LastRunState display={display} />
          {ports.length > 0 ? (
            <span className="flows-node-ports">
              {ports.map((port) => (
                <span
                  key={port.id ?? "default"}
                  className={cn(port.id === FAILURE_HANDLE_ID && "flows-node-port-error")}
                >
                  → {port.label}
                </span>
              ))}
            </span>
          ) : null}
        </div>
      ) : null}
      {showErrorSlot ? (
        <div
          data-testid={failedWithoutHandler ? `flow-replay-missing-handler-${nodeId}` : undefined}
          className={cn(
            "flows-node-error-slot nodrag nopan",
            vertical && "flows-node-error-slot-vertical",
            failedWithoutHandler && "flows-node-error-slot-callout",
          )}
        >
          <span aria-hidden className="flows-node-error-slot-line" />
          <button
            type="button"
            data-testid={`flow-add-error-handler-${nodeId}`}
            onClick={(event) => {
              event.stopPropagation()
              display.onAddErrorHandler?.(nodeId, event.clientX, event.clientY)
            }}
            className="flows-node-error-slot-button"
          >
            <Plus aria-hidden />
            {failedWithoutHandler ? "No error handler · add one" : "Add error handler"}
          </button>
        </div>
      ) : null}
    </div>
  )
}

export function FlowLibraryNodeButton({
  item,
  onAdd,
}: {
  item: FlowNodeLibraryItem
  onAdd: (
    type: FlowNodeLibraryItem["type"],
    position?: { x: number; y: number },
    operation?: import("@/lib/types").FlowActionOperation,
  ) => void
}) {
  const Icon = item.icon

  return (
    <button
      type="button"
      data-testid={`flow-library-add-${item.testId}`}
      onClick={() => onAdd(item.type, undefined, item.operation)}
      className="flows-library-item group"
    >
      <span className={cn("flows-library-icon", item.tone)} aria-hidden>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-medium text-foreground">
          {item.label}
        </span>
        <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
          {item.description}
        </span>
      </span>
      <Plus className="ml-auto size-3.5 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-foreground" />
    </button>
  )
}
