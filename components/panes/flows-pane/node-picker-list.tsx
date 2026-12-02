"use client"

import { useEffect, useRef, type KeyboardEvent } from "react"
import type { FlowActionOperation } from "@/lib/types"
import type { FlowInsertableNodeType } from "@/lib/flows/editor-append"
import { FLOW_EDGE_INSERTION_OPTIONS } from "./constants"

export interface NodePickerListProps {
  /** Prefix for each option's test id, e.g. `flow-context-edge-add`. */
  testIdPrefix: string
  heading?: string
  /** Move focus to the first option, for pickers opened from the keyboard. */
  autoFocus?: boolean
  onPick: (type: FlowInsertableNodeType, operation?: FlowActionOperation) => void
}

/**
 * The node types that can be spliced into a path. Shared by the edge "+"
 * picker, Tab after a node, and Add error handler. Arrow keys move between
 * options; Enter picks one.
 */
export function NodePickerList({ testIdPrefix, heading, autoFocus = false, onPick }: NodePickerListProps) {
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!autoFocus) return
    listRef.current?.querySelector<HTMLButtonElement>("button")?.focus()
  }, [autoFocus])

  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    const buttons = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])
    if (buttons.length === 0) return
    event.preventDefault()
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const step = event.key === "ArrowDown" ? 1 : -1
    const next = current === -1 ? 0 : (current + step + buttons.length) % buttons.length
    buttons[next]?.focus()
  }

  return (
    <div ref={listRef} role="menu" aria-label={heading ?? "Insert node"} className="space-y-1" onKeyDown={moveFocus}>
      {heading ? (
        <div className="px-2 pt-1 pb-0.5 text-[11px] font-medium text-muted-foreground">{heading}</div>
      ) : null}
      {FLOW_EDGE_INSERTION_OPTIONS.map((option) => (
        <button
          key={`${option.type}-${option.operation ?? "default"}`}
          role="menuitem"
          data-testid={`${testIdPrefix}-${option.type}${option.operation ? `-${option.operation}` : ""}`}
          type="button"
          onClick={() => onPick(option.type, option.operation)}
          className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-sm text-foreground outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent"
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
