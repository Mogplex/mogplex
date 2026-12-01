"use client"

import { memo, useId, useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"

/** Lines of command output shown before "Show all". */
export const COMMAND_PREVIEW_LINES = 12

/** `$ command`, its exit code, and the start of what it printed. Its props are primitives, so streamed chunks skip it. */
export const CommandBlock = memo(function CommandBlock({ command, exitCode, output, running = false }: {
  command: string
  exitCode?: number
  /** Output in reading order; callers put stderr first for failures. */
  output: string
  running?: boolean
}) {
  const outputId = useId()
  const [showAll, setShowAll] = useState(false)
  const lines = useMemo(() => (output ? output.split(/\r?\n/) : []), [output])
  const hidden = lines.length - COMMAND_PREVIEW_LINES
  const shown = useMemo(() => (showAll || hidden <= 0 ? lines : lines.slice(0, COMMAND_PREVIEW_LINES)).join("\n"), [lines, showAll, hidden])
  return <div className="mt-1.5 min-w-0 overflow-hidden rounded-md border border-border bg-[var(--terminal-background)] text-[var(--terminal-foreground)]" data-testid="command-block">
    <div className="flex min-w-0 items-start gap-2 px-3 py-2 font-mono text-xs">
      <span aria-hidden="true" className="text-ink-400 select-none">$</span>
      <code className="min-w-0 flex-1 whitespace-pre-wrap break-all">{command}</code>
      {exitCode !== undefined && <Badge variant={exitCode === 0 ? "live" : "error"} className="font-mono">exit {exitCode}</Badge>}
      {exitCode === undefined && running && <span className="text-ink-400 shrink-0 text-[11px]">Running</span>}
    </div>
    {lines.length > 0 && <>
      <pre id={outputId} className={`border-t border-border/60 px-3 py-2 font-mono text-[11px] leading-5 whitespace-pre-wrap break-words ${showAll ? "max-h-96 overflow-y-auto overscroll-contain" : ""}`}>{shown}</pre>
      {hidden > 0 && <button type="button" aria-expanded={showAll} aria-controls={outputId} onClick={() => setShowAll(value => !value)} className="text-ink-400 w-full border-t border-border/60 px-3 py-1.5 text-left text-[11px] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        {showAll ? "Show less" : `Show all ${lines.length} lines`}
      </button>}
    </>}
  </div>
})
