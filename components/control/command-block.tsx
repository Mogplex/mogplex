"use client"

import { memo, useId, useMemo, useState } from "react"
import { Terminal } from "iconoir-react"

/** Lines of command output shown before "Show all". */
export const COMMAND_PREVIEW_LINES = 12

/** The command, its exit code, and the start of what it printed, as one flush card. Its props are primitives, so streamed chunks skip it. */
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
  return <div className="app-panel app-panel--flush mt-1.5 min-w-0 overflow-hidden" data-testid="command-block">
    <div className="control-cmd-head">
      <Terminal aria-hidden="true" className="size-3.5 shrink-0 text-[var(--text-3)]" strokeWidth={1.8} />
      <code>{command}</code>
      {exitCode !== undefined && <span className="control-cmd-exit" data-failed={exitCode !== 0}>exit {exitCode}</span>}
      {exitCode === undefined && running && <span className="control-cmd-exit">Running</span>}
    </div>
    {lines.length > 0 && <>
      <pre id={outputId} className={`control-cmd-out ${showAll ? "max-h-96 overflow-y-auto overscroll-contain" : ""}`}>{shown}</pre>
      {hidden > 0 && <button type="button" aria-expanded={showAll} aria-controls={outputId} onClick={() => setShowAll(value => !value)} className="control-cmd-more focus-visible:outline-2 focus-visible:outline-ring">
        {showAll ? "Show less" : `Show all ${lines.length} lines`}
      </button>}
    </>}
  </div>
})
