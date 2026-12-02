"use client"

import { useEffect } from "react"
import { Handle, Position, useUpdateNodeInternals } from "@xyflow/react"
import { ListSelect } from "iconoir-react"
import { cn } from "@/lib/utils"
import {
  classifyBranchRows,
  classifyKindLabel,
} from "@/lib/flows/classify-branches"
import { formatRunMetrics } from "@/lib/flows/node-presentation"
import type { FlowClassifyNodeData } from "@/lib/types"
import { readNodeDisplay } from "./node-display"

const ROW_HEIGHT_PX = 20
// Matches the rows block's bottom padding, so a handle lines up with its row.
const ROWS_PADDING_BOTTOM_PX = 10
// React Flow centres a side handle with translate(50%, -50%), so a handle
// placed by `bottom` sits one handle-height above that offset.
const HANDLE_SIZE_PX = 8

/**
 * Classify keeps one labelled port per answer, so it lays its ports out as
 * rows instead of in the shared footer, but follows the same anatomy.
 */
export function ClassifyNodeCard(props: {
  id: string
  data: FlowClassifyNodeData
  selected?: boolean
}) {
  const rows = classifyBranchRows(props.data)
  const display = readNodeDisplay(props.data)
  const updateNodeInternals = useUpdateNodeInternals()
  const handleKey = rows.map((row) => row.handleId ?? "default").join("|")
  const vertical = display.direction === "vertical"
  // Handles are added and removed as options change, and move when the graph
  // turns vertical; React Flow caches their positions and must measure again.
  useEffect(() => {
    updateNodeInternals(props.id)
  }, [handleKey, props.id, updateNodeInternals, vertical])
  const metrics = display.lastRun
    ? formatRunMetrics(display.lastRun.durationMs, display.lastRun.costUsd)
    : ""

  return (
    <div
      data-variant={display.variant}
      data-selected={props.selected ? "true" : undefined}
      className={cn("flows-node-card", `flows-node-variant-${display.variant}`)}
    >
      <Handle
        type="target"
        position={vertical ? Position.Top : Position.Left}
        className="flows-node-handle flows-node-handle-target"
      />
      {rows.map((row, index) => (
        <Handle
          key={row.handleId ?? "default"}
          id={row.handleId ?? undefined}
          type="source"
          position={vertical ? Position.Bottom : Position.Right}
          aria-label={`${row.label} port`}
          style={
            vertical
              ? // Spread along the bottom edge, in row order.
                { left: `${((index + 1) / (rows.length + 1)) * 100}%` }
              : {
                  top: "auto",
                  bottom:
                    ROWS_PADDING_BOTTOM_PX +
                    (rows.length - 1 - index) * ROW_HEIGHT_PX +
                    ROW_HEIGHT_PX / 2 -
                    HANDLE_SIZE_PX,
                }
          }
          className={cn(
            "flows-node-handle flows-node-handle-source",
            row.tone === "error" && "flows-node-handle-error",
          )}
        />
      ))}
      <div className="flows-node-head">
        <span className="flows-node-icon" aria-hidden>
          <ListSelect />
        </span>
        <div className="min-w-0">
          <div className="flows-node-kicker">Classify · {classifyKindLabel(props.data.output)}</div>
          <div className="flows-node-title">{props.data.label || "Classify"}</div>
        </div>
      </div>
      <div className="flows-node-contract line-clamp-2">
        {props.data.question || "Add a question"}
      </div>
      <div className="flows-node-footer">
        <span>{display.lastRun ? metrics || display.lastRun.status : "not run yet"}</span>
      </div>
      <div className="border-t border-[var(--flows-node-border)] px-[14px] pt-1" style={{ paddingBottom: ROWS_PADDING_BOTTOM_PX }}>
        {rows.map((row) => (
          <div
            key={row.handleId ?? "default"}
            style={{ height: ROW_HEIGHT_PX }}
            className={cn(
              "flows-node-ports flex items-center justify-end truncate",
              row.tone === "error" && "flows-node-port-error",
            )}
          >
            → {row.label}
          </div>
        ))}
      </div>
    </div>
  )
}
