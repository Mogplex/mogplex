"use client"

import { useState } from "react"
import { PatchViewer } from "@/components/diffs/patch-viewer"

/**
 * A patch behind "View patch": open for the latest request, deferred for
 * earlier ones. The viewer loads on first open and stays loaded after.
 */
export function TimelinePatch({ patch, defer }: { patch: string; defer: boolean }) {
  const [open, setOpen] = useState(!defer)
  const [mounted, setMounted] = useState(!defer)
  return <details open={open} onToggle={event => {
    setOpen(event.currentTarget.open)
    if (event.currentTarget.open) setMounted(true)
  }} className="text-xs text-muted-foreground">
    <summary className="cursor-pointer py-1 hover:text-foreground">View patch</summary>
    {mounted && <PatchViewer patch={patch} />}
  </details>
}
