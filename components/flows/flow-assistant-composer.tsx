"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowUp, Sparks, User, Xmark } from "iconoir-react"
import { MogplexFace } from "@/components/brand/mogplex-face"
import { MessageContent } from "@/components/message-content"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { PatchConnectionCheck } from "@/lib/flows/graph-patch-review"
import type { FlowGraph } from "@/lib/types"
import type { FlowPatchProposal } from "@/components/panes/flows-pane/use-flow-graph-overlay"
import { ASSISTANT_COMPOSER_CLASS } from "@/components/panes/flows-pane/use-flow-graph-overlay-actions"
import { useClearOfMinimap } from "./use-clear-of-minimap"
import { useFlowAssistantChat } from "./use-flow-assistant-chat"

const GENERIC_ASSISTANT_ERROR = "The assistant request failed."

/** Avoid surfacing raw network/provider/internal strings from the AI SDK. */
function friendlyAssistantError(message: string | undefined): string {
  if (!message) return GENERIC_ASSISTANT_ERROR
  const trimmed = message.trim()
  if (!trimmed || trimmed.length > 200) return GENERIC_ASSISTANT_ERROR
  if (/^https?:\/\//i.test(trimmed)) return GENERIC_ASSISTANT_ERROR
  return trimmed
}

const CHIP_CLASS =
  "inline-flex h-6 items-center gap-1.5 rounded-[3px] border border-border bg-secondary px-2 text-[11.5px] font-medium text-foreground"

/** What the composer says about the patch on the canvas. */
export type FlowAssistantPatchReview = {
  summary: string | null
  valid: boolean
  errors: string[] | null
  chips: string[]
  costDelta: string
  connections: PatchConnectionCheck[]
}

export interface FlowAssistantComposerProps {
  flowId: string
  /** What the assistant edits: the pending proposal, else the draft. */
  graph: FlowGraph
  /** Set while a patch from this conversation is on the canvas. */
  review: FlowAssistantPatchReview | null
  onPropose: (proposal: FlowPatchProposal) => void
  onAccept: () => void
  onDiscard: () => void
  onClose: () => void
}

function ConnectionChip({ check }: { check: PatchConnectionCheck }) {
  return (
    <span
      data-testid={`flow-assistant-connection-${check.provider}`}
      data-ok={check.ok ? "true" : "false"}
      title={check.ok ? `${check.label} is connected` : `Connect ${check.label} before this patch can run`}
      className={CHIP_CLASS}
    >
      {check.ok ? `needs ${check.label} connection` : `${check.label} not connected`}
      <span aria-hidden="true" className={cn("size-[7px] rounded-full", check.ok ? "bg-accent-green" : "bg-accent-red")} />
    </span>
  )
}

/**
 * The assistant, docked at the foot of the canvas. A request comes back as a
 * patch drawn on the canvas itself; this composer carries what it will cost,
 * which connections it needs, and Accept / Discard / Refine.
 */
export function FlowAssistantComposer({ flowId, graph, review, onPropose, onAccept, onDiscard, onClose }: FlowAssistantComposerProps) {
  const { busy, requests, reply, error, stop, send, reset } = useFlowAssistantChat({ flowId, graph, onPropose })
  const [input, setInput] = useState("")
  const pending = review !== null
  const rootRef = useRef<HTMLDivElement>(null)
  useClearOfMinimap(rootRef)

  // A patch that leaves the canvas by any route ends its conversation too.
  const wasPendingRef = useRef(pending)
  useEffect(() => {
    if (wasPendingRef.current && !pending) reset()
    wasPendingRef.current = pending
  }, [pending, reset])

  const submit = () => {
    if (send(input, { fresh: !pending })) setInput("")
  }

  return (
    <div
      ref={rootRef}
      data-testid="flow-assistant-composer"
      data-state={busy ? "busy" : pending ? "pending" : "idle"}
      onPointerDownCapture={(event) => event.stopPropagation()}
      className={cn(
        ASSISTANT_COMPOSER_CLASS,
        // Clears the zoom controls and minimap in the corners while there is
        // room; useClearOfMinimap sets the shift that keeps the gutter.
        "nodrag nopan absolute bottom-5 left-1/2 z-20 ml-[var(--composer-shift,0px)] flex w-[640px] max-w-[max(min(480px,calc(100%-32px)),calc(100%-400px))] -translate-x-1/2 flex-col rounded-[10px] border border-border bg-card font-sans shadow-[0_12px_32px_rgba(0,0,0,0.28)]",
      )}
    >
      {requests.length > 0 ? (
        <div className="flex items-start gap-2.5 border-b border-border px-3.5 py-3">
          <span aria-hidden="true" className="grid size-[26px] shrink-0 place-items-center rounded-md border border-border bg-secondary text-muted-foreground">
            <User className="size-3.5" />
          </span>
          <div data-testid="flow-assistant-request" className="min-w-0 flex-1 text-[13px] leading-[1.45] text-foreground">
            {requests[0]}
            {requests.slice(1).map((refinement, index) => (
              <div key={`${index}-${refinement}`} className="mt-1 text-[12px] text-muted-foreground">Refine: {refinement}</div>
            ))}
          </div>
          <button type="button" aria-label="Close assistant" onClick={onClose} className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
            <Xmark className="size-3.5" />
          </button>
        </div>
      ) : null}

      <div className="flex flex-col gap-2.5 px-3.5 py-3">
        {busy ? (
          <div data-testid="flow-assistant-working" className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
            <MogplexFace mood="thinking" className="size-4 text-primary" />
            <span>{pending ? "Refining the patch…" : "Drafting a patch…"}</span>
            <Button type="button" size="sm" variant="ghost" className="ml-auto h-7 text-[12px]" onClick={() => stop()}>Stop</Button>
          </div>
        ) : null}

        {review && !busy ? (
          <>
            <div className="flex items-center gap-2 text-[12.5px] text-foreground">
              <Sparks aria-hidden="true" className="size-4 text-primary" />
              <span>Proposed patch shown on the canvas in orange.</span>
            </div>
            <div data-testid="flow-assistant-patch-chips" className="flex flex-wrap gap-1.5">
              {review.chips.map((chip) => <span key={chip} className={CHIP_CLASS}>{chip}</span>)}
              {review.connections.map((check) => <ConnectionChip key={check.provider} check={check} />)}
              <span data-testid="flow-assistant-cost-delta" className={cn(CHIP_CLASS, "font-mono")}>{review.costDelta}</span>
            </div>
            {review.summary ? <p data-testid="flow-assistant-summary" className="text-[12px] leading-normal text-muted-foreground">{review.summary}</p> : null}
            {!review.valid && review.errors?.length ? (
              <ul data-testid="flow-assistant-errors" className="space-y-0.5 text-[11.5px] text-accent-red">
                {review.errors.slice(0, 4).map((message, index) => <li key={`${index}-${message}`}>{message}</li>)}
              </ul>
            ) : null}
          </>
        ) : null}

        {reply && !review ? (
          <div data-testid="flow-assistant-reply" className="max-h-40 overflow-y-auto text-[12.5px] leading-5 text-foreground">
            <MessageContent message={reply} />
          </div>
        ) : null}
        {error ? <div role="alert" className="text-[12px] text-accent-red">{friendlyAssistantError(error.message)}</div> : null}

        <div className="flex items-center gap-2">
          <input
            data-testid={pending ? "flow-assistant-refine" : "flow-assistant-input"}
            aria-label={pending ? "Refine the patch" : "Ask the assistant to change this automation"}
            autoFocus
            value={input}
            disabled={busy}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault()
                submit()
              }
              if (event.key !== "Escape") return
              // Escape clears a half-typed request first; on an empty field it
              // closes the composer (discarding a pending patch, as × does).
              if (input) setInput("")
              else onClose()
            }}
            placeholder={pending ? "Refine: “only on build errors, not timeouts”…" : "Describe a change: “post to #ops when the review fails”…"}
            className="h-8 min-w-0 flex-1 rounded-[4px] border border-border bg-background px-2.5 text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground/80 focus:border-ring disabled:opacity-60"
          />
          {pending ? (
            <>
              <Button type="button" variant="ghost" size="sm" data-testid="flow-assistant-discard" className="h-8 text-[13px]" disabled={busy}
                onClick={onDiscard}>
                Discard
              </Button>
              <Button type="button" size="sm" data-testid="flow-assistant-accept" className="h-8 text-[13px] font-semibold shadow-none"
                disabled={busy || !review.valid} title={review.valid ? undefined : "Fix the errors above before accepting"}
                onClick={onAccept}>
                Accept patch
              </Button>
            </>
          ) : (
            <>
              {requests.length === 0 ? (
                <button type="button" aria-label="Close assistant" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
                  <Xmark className="size-4" />
                </button>
              ) : null}
              <Button type="button" size="sm" data-testid="flow-assistant-send" className="h-8 gap-1 text-[13px] shadow-none" disabled={busy || !input.trim()} onClick={submit}>
                <ArrowUp className="size-3.5" />
                Send
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** ⌘I / Ctrl+I toggles the assistant from anywhere in the editor. */
/** ⌘I belongs to a field being typed in, unless it is the composer's own. */
function typingOutsideComposer(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  const editable = target.isContentEditable || target.closest("input, textarea, select") !== null
  return editable && target.closest(`.${ASSISTANT_COMPOSER_CLASS}`) === null
}

export function useAssistantShortcut(toggle: () => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "i" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return
      if (event.repeat || typingOutsideComposer(event.target)) return
      event.preventDefault()
      toggle()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [enabled, toggle])
}
