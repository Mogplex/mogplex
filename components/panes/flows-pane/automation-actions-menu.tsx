"use client"

import Link from "next/link"
import { MoreHoriz } from "iconoir-react"
import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { Flow } from "@/lib/types"

export type AutomationRowActions = {
  editorHref: (flowId: string, tab?: "runs") => string
  onDuplicate: (flow: Flow) => void
  onDelete: (flow: Flow) => void
}

/** An automation's actions behind a "…" button: open, view runs, duplicate, delete. */
export function AutomationActionsMenu({ flow, actions }: { flow: Flow; actions: AutomationRowActions }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Actions for ${flow.name}`}
        className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "rounded-md")}
      >
        <MoreHoriz className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem asChild>
          <Link href={actions.editorHref(flow.id)}>Open editor</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={actions.editorHref(flow.id, "runs")}>View runs</Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => actions.onDuplicate(flow)}>Duplicate</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => actions.onDelete(flow)}>
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
