"use client"

import type { ReactNode } from "react"
import { AlignHorizontalCenters, AlignVerticalCenters, ArrowSeparateVertical, Sparks } from "iconoir-react"
import type { FlowLayoutMode } from "@/lib/flows/auto-layout"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"

const LAYOUT_OPTIONS: Array<{
  mode: FlowLayoutMode
  label: string
  description: string
  icon: ReactNode
}> = [
  // Top to bottom first: new flows are laid out that way, as the board draws them.
  {
    mode: "vertical",
    label: "Vertical",
    description: "Top to bottom",
    icon: <AlignVerticalCenters />,
  },
  {
    mode: "horizontal",
    label: "Horizontal",
    description: "Left to right",
    icon: <AlignHorizontalCenters />,
  },
  {
    mode: "tidy",
    label: "Tidy graph",
    description: "Snap to layers, keep order",
    icon: <Sparks />,
  },
]

function LayoutItemBody({ icon, label, description }: { icon: ReactNode; label: string; description: string }) {
  return (
    <>
      <span className="mt-0.5 text-muted-foreground [&_svg]:size-4" aria-hidden>{icon}</span>
      <span className="min-w-0">
        <span className="block text-[13px] text-foreground">{label}</span>
        <span className="block text-xs text-muted-foreground">{description}</span>
      </span>
    </>
  )
}

/**
 * The editor header's Layout menu: lay the graph out from its edges
 * horizontally, vertically or tidied in place, and straighten the selection.
 */
export function FlowLayoutMenuItems({
  onLayout,
  onStraighten,
}: {
  onLayout: (mode: FlowLayoutMode) => void
  onStraighten: () => void
}) {
  return (
    <>
      {LAYOUT_OPTIONS.map((option) => (
        <DropdownMenuItem
          key={option.mode}
          data-testid={`flow-layout-${option.mode}`}
          onSelect={() => onLayout(option.mode)}
          className="items-start gap-2.5 py-2"
        >
          <LayoutItemBody icon={option.icon} label={option.label} description={option.description} />
        </DropdownMenuItem>
      ))}
      <DropdownMenuItem
        data-testid="flow-layout-straighten"
        onSelect={onStraighten}
        className="items-start gap-2.5 py-2"
      >
        <LayoutItemBody icon={<ArrowSeparateVertical />} label="Straighten selection" description="Line up the selected nodes" />
      </DropdownMenuItem>
    </>
  )
}
