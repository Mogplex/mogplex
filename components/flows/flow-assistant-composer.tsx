"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowUp, Attachment, Sparks, Square, User, Xmark } from "iconoir-react"
import { MessageContent } from "@/components/message-content"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { consumeControlFileInput } from "@/components/control/control-attachments"
import { cn } from "@/lib/utils"
import type { PatchConnectionCheck } from "@/lib/flows/graph-patch-review"
import type { FlowGraph } from "@/lib/types"
import type { FlowPatchProposal } from "@/components/panes/flows-pane/use-flow-graph-overlay"
import { ASSISTANT_COMPOSER_CLASS } from "@/components/panes/flows-pane/use-flow-graph-overlay-actions"
import { FlowAssistantAttachmentList, useFlowAssistantAttachments } from "./flow-assistant-attachments"
import { FlowAssistantModelControl, useFlowAssistantModel } from "./flow-assistant-model-control"
import { FlowAssistantStatus, friendlyAssistantError } from "./flow-assistant-status"
import { useClearOfMinimap } from "./use-clear-of-minimap"
import { useFlowAssistantChat, type FlowAssistantRequest } from "./use-flow-assistant-chat"

const CHIP_CLASS =
  "inline-flex h-6 items-center gap-1.5 rounded-[3px] border border-border bg-secondary px-2 text-[12px] font-medium text-foreground"

const ICON_BUTTON_CLASS = "size-7 text-muted-foreground hover:text-foreground"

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

function RequestHeader({ requests, onClose }: { requests: FlowAssistantRequest[]; onClose: () => void }) {
  const [first, ...refinements] = requests
  return (
    <div className="flex items-start gap-2.5 border-b border-border px-3.5 py-3">
      <span aria-hidden="true" className="grid size-[26px] shrink-0 place-items-center rounded-md border border-border bg-secondary text-muted-foreground">
        <User className="size-3.5" />
      </span>
      <div data-testid="flow-assistant-request" className="min-w-0 flex-1 text-[13px] leading-5 text-foreground">
        {first?.text}
        {first && first.files.length > 0 ? (
          <div className="mt-1.5">
            <FlowAssistantAttachmentList files={first.files.map((file, index) => ({ ...file, id: `request-0-${index}` }))} />
          </div>
        ) : null}
        {refinements.map((refinement, index) => (
          <div key={`${index}-${refinement.text}`} className="mt-1 text-[12px] text-muted-foreground">
            Refine: {refinement.text}
            {refinement.files.length > 0 ? ` (${refinement.files.length} attached)` : null}
          </div>
        ))}
      </div>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Close assistant" onClick={onClose} className={ICON_BUTTON_CLASS}>
        <Xmark className="size-3.5" />
      </Button>
    </div>
  )
}

function PatchReview({ review }: { review: FlowAssistantPatchReview }) {
  return (
    <>
      <div className="flex items-center gap-2 text-[13px] text-foreground">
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
        <ul data-testid="flow-assistant-errors" className="space-y-0.5 text-[12px] text-destructive">
          {review.errors.slice(0, 4).map((message, index) => <li key={`${index}-${message}`}>{message}</li>)}
        </ul>
      ) : null}
    </>
  )
}

/**
 * The assistant, docked at the foot of the canvas. A request comes back as a
 * patch drawn on the canvas itself; this composer carries what it will cost,
 * which connections it needs, and Accept / Discard / Refine. Requests can
 * carry files (attached, dropped, or pasted) and run on the picked model.
 */
export function FlowAssistantComposer({ flowId, graph, review, onPropose, onAccept, onDiscard, onClose }: FlowAssistantComposerProps) {
  const model = useFlowAssistantModel()
  const { busy, requests, reply, error, stop, send, reset } = useFlowAssistantChat({ flowId, graph, onPropose, modelId: model.modelId })
  const attachments = useFlowAssistantAttachments(busy)
  const [input, setInput] = useState("")
  const pending = review !== null
  const rootRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  useClearOfMinimap(rootRef)

  // A patch that leaves the canvas by any route ends its conversation too.
  const wasPendingRef = useRef(pending)
  useEffect(() => {
    if (wasPendingRef.current && !pending) reset()
    wasPendingRef.current = pending
  }, [pending, reset])

  const canSend = !busy && !model.loading && model.modelId !== null && (input.trim().length > 0 || attachments.files.length > 0)
  const submit = () => {
    if (!canSend) return
    const files = attachments.files.map(({ id: _id, ...file }) => file)
    if (!send(input, { fresh: !pending, files })) return
    setInput("")
    attachments.clear()
  }

  const statusError = error
    ? friendlyAssistantError(error.message)
    : (attachments.error ?? (model.failed ? "We could not load models. Try again." : null))

  return (
    <div
      ref={rootRef}
      data-testid="flow-assistant-composer"
      data-state={busy ? "busy" : pending ? "pending" : "idle"}
      onPointerDownCapture={(event) => event.stopPropagation()}
      {...attachments.dropZoneProps}
      className={cn(
        ASSISTANT_COMPOSER_CLASS,
        // Clears the zoom controls and minimap in the corners while there is
        // room; useClearOfMinimap sets the shift that keeps the gutter.
        "nodrag nopan absolute bottom-5 left-1/2 z-20 ml-[var(--composer-shift,0px)] flex w-[640px] max-w-[max(min(480px,calc(100%-32px)),calc(100%-400px))] -translate-x-1/2 flex-col rounded-[10px] border border-border bg-card font-sans text-[13px] shadow-[var(--app-shadow-panel)]",
      )}
    >
      {requests.length > 0 ? <RequestHeader requests={requests} onClose={onClose} /> : null}

      <div className="flex flex-col gap-2.5 p-3">
        <FlowAssistantStatus busy={busy} pending={pending} error={statusError} onRetry={!error && !attachments.error && model.failed ? model.retry : undefined} />

        {review && !busy ? <PatchReview review={review} /> : null}

        {reply && !review ? (
          <div data-testid="flow-assistant-reply" className="max-h-40 overflow-y-auto text-[13px] leading-5 text-foreground">
            <MessageContent message={reply} />
          </div>
        ) : null}

        <div
          data-testid="flow-assistant-input-box"
          data-dragging={attachments.isDraggingFiles ? "true" : undefined}
          className={cn(
            "relative flex flex-col rounded-md border border-input bg-secondary transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
            attachments.isDraggingFiles && "border-ring ring-[3px] ring-ring/50",
          )}
        >
          {attachments.isDraggingFiles ? (
            <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-md bg-secondary/95 text-[13px] font-medium text-foreground">
              Drop files to attach
            </div>
          ) : null}
          {attachments.files.length > 0 ? (
            <div className="px-2 pt-2">
              <FlowAssistantAttachmentList files={attachments.files} onRemove={attachments.remove} />
            </div>
          ) : null}
          <Textarea
            data-testid={pending ? "flow-assistant-refine" : "flow-assistant-input"}
            aria-label={pending ? "Refine the patch" : "Ask the assistant to change this automation"}
            autoFocus
            rows={1}
            value={input}
            disabled={busy}
            onChange={(event) => setInput(event.target.value)}
            onPaste={attachments.onPaste}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                submit()
              }
              if (event.key !== "Escape") return
              // Escape clears a half-typed request first; on an empty field it
              // closes the composer (discarding a pending patch, as × does).
              if (input || attachments.files.length > 0) {
                setInput("")
                attachments.clear()
              } else onClose()
            }}
            placeholder={pending ? "Refine: “only on build errors, not timeouts”…" : "Describe a change: “post to #ops when the review fails”…"}
            className="max-h-40 min-h-9 resize-none rounded-none border-0 bg-transparent px-3 pt-2.5 pb-1 text-[13px] leading-5 shadow-none focus-visible:ring-0 disabled:opacity-60 md:text-[13px] dark:bg-transparent"
          />
          <div className="flex items-center gap-1 px-1.5 pb-1.5">
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Attach files" title="Attach files or images" data-testid="flow-assistant-attach"
              disabled={busy} onClick={() => fileInputRef.current?.click()} className={ICON_BUTTON_CLASS}>
              <Attachment className="size-4" />
            </Button>
            <input ref={fileInputRef} type="file" multiple className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="flow-assistant-file-input"
              onChange={(event) => void attachments.addFiles(consumeControlFileInput(event.currentTarget))} />
            <FlowAssistantModelControl models={model.models} modelId={model.modelId} loading={model.loading} disabled={busy} onChange={model.setModelId} />
            <div className="ml-auto flex items-center gap-1.5">
              {pending ? (
                <>
                  <Button type="button" variant="ghost" size="sm" data-testid="flow-assistant-discard" className="h-7 px-2.5 text-[13px]" disabled={busy}
                    onClick={onDiscard}>
                    Discard
                  </Button>
                  <Button type="button" size="sm" data-testid="flow-assistant-accept" className="h-7 px-2.5 text-[13px] font-semibold shadow-none"
                    disabled={busy || !review.valid} title={review.valid ? undefined : "Fix the errors above before accepting"}
                    onClick={onAccept}>
                    Accept patch
                  </Button>
                </>
              ) : requests.length === 0 ? (
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Close assistant" onClick={onClose} className={ICON_BUTTON_CLASS}>
                  <Xmark className="size-4" />
                </Button>
              ) : null}
              {busy ? (
                <Button type="button" variant="outline" size="sm" data-testid="flow-assistant-stop" aria-label="Stop" onClick={() => stop()}
                  className="h-7 gap-1.5 px-2.5 text-[13px] shadow-none">
                  <Square aria-hidden className="size-2.5 fill-current" />
                  Stop
                </Button>
              ) : (
                <Button type="button" size="icon-sm" data-testid="flow-assistant-send" aria-label={pending ? "Send refinement" : "Send"} title="Send (Enter)"
                  disabled={!canSend} onClick={submit}
                  className="size-7 shadow-none disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100">
                  <ArrowUp className="size-4" strokeWidth={2.2} />
                </Button>
              )}
            </div>
          </div>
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
