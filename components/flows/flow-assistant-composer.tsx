"use client"

import { useEffect, useRef, useState } from "react"
import type { FlowAssistantResultData } from "@/lib/flows/assistant-chat-payload"
import { FlowAssistantDiff } from "./flow-assistant-diff"
import type { FlowGraphPatch } from "@/lib/flows/graph-patch"
import { ArrowUp, Plus, Sparks, Square, Xmark } from "iconoir-react"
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
import { useFlowAssistantChat, messageText, type CanvasSnapshot, type DraftOutcome, type FlowChatMessage } from "./use-flow-assistant-chat"

const CHIP_CLASS =
  "inline-flex h-6 items-center gap-1.5 rounded-[3px] border border-border bg-secondary px-2 text-[12px] font-medium text-foreground"

const ICON_BUTTON_CLASS = "size-7 text-muted-foreground hover:text-foreground"

/** What the composer says about the patch on the canvas. */
export type FlowAssistantPatchReview = {
  summary: string | null
  valid: boolean
  errors: string[] | null
  patch: FlowGraphPatch
  base: FlowGraph
  next: FlowGraph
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
  onApply: (result: FlowAssistantResultData, snapshot: CanvasSnapshot) => DraftOutcome
  onAccept: () => void
  onDiscard: () => void
  onClose: () => void
  /**
   * pinned: the "Automation chat" block at the foot of the desktop inspector,
   * always there outside a replay; ⌘I and the header's Assistant focus it.
   * sheet: the same place in the phone inspector sheet, as one pill row.
   * Neither takes focus on mount.
   */
  variant?: "pinned" | "sheet"
  /** The focus shortcut as the platform writes it, "⌘I" or "Ctrl+I". */
  shortcutLabel?: string
  /** Why a request cannot be sent right now (a version comparison is open); the field keeps its text. */
  sendBlockedReason?: string | null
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

function Conversation({ messages, onClose, pinned, shortcutLabel }: { messages: FlowChatMessage[]; onClose: () => void; pinned: boolean; shortcutLabel: string }) {
  return (
    <>
      {pinned ? (
        <header className="mx-1 mb-2 flex items-center justify-between text-xs text-[var(--text-3)]">
          <h2 className="m-0 text-xs font-normal">Automation chat</h2>
          <kbd data-testid="flow-assistant-shortcut" className="font-sans text-[11px] text-[var(--text-4)]">{shortcutLabel}</kbd>
        </header>
      ) : (
        <header className="flex items-center gap-2 border-b border-border px-3.5 py-2">
          <Sparks aria-hidden="true" className="size-4 text-[var(--text-3)]" />
          <h2 className="flex-1 text-sm font-medium">Automation chat</h2>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Close assistant" onClick={onClose} className={ICON_BUTTON_CLASS}>
            <Xmark className="size-3.5" />
          </Button>
        </header>
      )}
      {messages.length > 0 && (
        <div data-testid="flow-assistant-request" role="log" aria-label="Conversation" className={cn("flex max-h-[min(40vh,24rem)] min-h-0 flex-col-reverse overflow-y-auto overscroll-contain", pinned ? "px-1 pb-3" : "px-3.5 py-3")}>
          <div className="space-y-3">
            {messages.map(message => {
              const text = messageText(message)
              if (message.role === "assistant") {
                if (!text) return null
                const diff = message.metadata?.draftDiff
                return (
                  <div key={message.id} aria-label="Assistant" className="mr-4 space-y-1.5">
                    <div data-testid="flow-assistant-reply" className="break-words text-[13px] leading-5"><MessageContent message={{ ...message, parts: message.parts.filter(part => part.type === "text") }} /></div>
                    {diff && <details><summary className="cursor-pointer text-xs text-muted-foreground">View applied changes</summary><FlowAssistantDiff {...diff} label="Applied changes" /></details>}
                  </div>
                )
              }
              if (message.role !== "user") return null
              const files = message.parts.filter(part => part.type === "file")
              return (
                <div key={message.id} aria-label="You" className="ml-auto w-fit max-w-[90%] space-y-1.5 rounded-lg bg-secondary px-3 py-2 text-[13px] leading-5">
                  <div className="whitespace-pre-wrap break-words">{text}</div>
                  {files.length > 0 && <FlowAssistantAttachmentList files={files.map((file, index) => ({ ...file, id: `${message.id}-${index}` }))} />}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </>
  )
}

function PatchReview({ review }: { review: FlowAssistantPatchReview }) {
  return (
    <>
      <div className="flex items-center gap-2 text-[13px] text-foreground">
        <Sparks aria-hidden="true" className="size-4 text-[var(--text-3)]" />
        <span>Proposed changes</span>
      </div>
      <FlowAssistantDiff patch={review.patch} base={review.base} next={review.next} />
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

/** The chat stays open while users discuss, preview, and apply draft edits. */
export function FlowAssistantComposer({ flowId, graph, review, onPropose, onApply, onAccept, onDiscard, onClose, variant = "pinned", shortcutLabel = "⌘I", sendBlockedReason = null }: FlowAssistantComposerProps) {
  const sheet = variant === "sheet"
  const pinned = variant === "pinned"
  const model = useFlowAssistantModel()
  const { busy, messages, error, stop, send, recordOutcome } = useFlowAssistantChat({ flowId, graph, pending: review !== null, onPropose, onApply, modelId: model.modelId })
  const attachments = useFlowAssistantAttachments(busy)
  const [input, setInput] = useState("")
  const pending = review !== null
  const fileInputRef = useRef<HTMLInputElement>(null)

  const canSend = !sendBlockedReason && !busy && !model.loading && model.modelId !== null && (input.trim().length > 0 || attachments.files.length > 0)
  const submit = () => {
    if (!canSend) return
    const files = attachments.files.map(({ id: _id, ...file }) => file)
    if (!send(input, files)) return
    setInput("")
    attachments.clear()
  }

  const statusError = error
    ? friendlyAssistantError(error.message)
    : (attachments.error ?? (model.failed ? "We could not load models. Try again." : null))

  return (
    <div
      data-testid="flow-assistant-composer"
      data-state={busy ? "busy" : pending ? "pending" : "idle"}
      data-variant={variant}
      onPointerDownCapture={(event) => event.stopPropagation()}
      {...attachments.dropZoneProps}
      className={cn(
        "overflow-y-auto overscroll-contain",
        ASSISTANT_COMPOSER_CLASS,
        "flex flex-col font-sans text-[13px]",
        sheet && "max-h-[50vh]",
      )}
    >
      <Conversation messages={messages} onClose={onClose} pinned={pinned} shortcutLabel={shortcutLabel} />

      <div className={cn("flex flex-col gap-2.5", pinned ? "p-0" : "p-3")}>
        <FlowAssistantStatus busy={busy} error={statusError} onRetry={!error && !attachments.error && model.failed ? model.retry : undefined} />

        {review && !busy ? <PatchReview review={{ ...review, summary: review.summary === messageText(messages.at(-1)) ? null : review.summary }} /> : null}
        {!busy && !error && messages.at(-1)?.role === "assistant" && !messageText(messages.at(-1)) && !review ? (
          <p role="status" className="text-xs text-muted-foreground">The assistant returned no explanation or changes.</p>
        ) : null}

        <div
          data-testid="flow-assistant-input-box"
          data-dragging={attachments.isDraggingFiles ? "true" : undefined}
          className={cn(
            "relative flex flex-col transition-[border-color,box-shadow]",
            pinned
              ? "rounded-[10px] bg-[var(--app-sidebar)] shadow-[0_0_0_1px_var(--line)] focus-within:shadow-[0_0_0_1px_var(--text-4)]"
              : "rounded-md border border-input bg-secondary focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
            attachments.isDraggingFiles && "shadow-[0_0_0_1px_var(--text-3)]",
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
            aria-label={pending ? "Ask about or refine the patch" : "Ask about this automation or request a change"}
            autoFocus={false}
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
              // Escape clears a half-typed request first. On an empty field it
              // leaves the pinned composer; in the phone sheet it closes the
              // conversation (discarding a pending patch, as × does).
              if (input || attachments.files.length > 0) {
                setInput("")
                attachments.clear()
              } else if (pinned) event.currentTarget.blur()
              else onClose()
            }}
            placeholder={sendBlockedReason ?? (pending ? "Discuss these changes or tell me to apply them…" : "Ask a question or tell me what to change…")}
            className="max-h-40 min-h-9 resize-none rounded-none border-0 bg-transparent px-3 pt-2.5 pb-1 text-[13px] leading-5 shadow-none focus-visible:ring-0 disabled:opacity-60 md:text-[13px] dark:bg-transparent"
          />
          <div className="flex items-center gap-1 px-1.5 pb-1.5">
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Attach files" title="Attach files or images" data-testid="flow-assistant-attach"
              disabled={busy} onClick={() => fileInputRef.current?.click()} className={ICON_BUTTON_CLASS}>
              <Plus className="size-4" />
            </Button>
            <input ref={fileInputRef} type="file" multiple className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="flow-assistant-file-input"
              onChange={(event) => void attachments.addFiles(consumeControlFileInput(event.currentTarget))} />
            <FlowAssistantModelControl models={model.models} modelId={model.modelId} loading={model.loading} disabled={busy} onChange={model.setModelId} />
            <div className="ml-auto flex items-center gap-1.5">
              {pending ? (
                <>
                  <Button type="button" variant="ghost" size="sm" data-testid="flow-assistant-discard" className="h-7 px-2.5 text-[13px]" disabled={busy}
                    onClick={() => { onDiscard(); recordOutcome({ text: "Proposal discarded." }) }}>
                    Discard
                  </Button>
                  <Button type="button" size="sm" data-testid="flow-assistant-accept" className="h-7 px-2.5 text-[13px] font-semibold shadow-none"
                    disabled={busy || !review.valid} title={review.valid ? undefined : "Fix the errors above before accepting"}
                    onClick={() => { onAccept(); recordOutcome({ text: "Applied to draft.", diff: { patch: review.patch, base: review.base, next: review.next } }) }}>
                    Apply to draft
                  </Button>
                </>
              ) : null}
              {busy ? (
                <Button type="button" variant="outline" size="sm" data-testid="flow-assistant-stop" aria-label="Stop" onClick={() => stop()}
                  className="h-7 gap-1.5 px-2.5 text-[13px] shadow-none">
                  <Square aria-hidden className="size-2.5 fill-current" />
                  Stop
                </Button>
              ) : (
                <Button type="button" size="icon-sm" data-testid="flow-assistant-send" aria-label={pending ? "Send refinement" : "Send"} title={sendBlockedReason ?? "Send (Enter)"}
                  disabled={!canSend} onClick={submit}
                  className="size-7 rounded-full shadow-none disabled:bg-[var(--wash)] disabled:text-[var(--text-4)] disabled:opacity-100">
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

/** ⌘I belongs to a field being typed in, unless it is the composer's own. */
function typingOutsideComposer(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  const editable = target.isContentEditable || target.closest("input, textarea, select") !== null
  return editable && target.closest(`.${ASSISTANT_COMPOSER_CLASS}`) === null
}

/**
 * ⌘I / Ctrl+I from anywhere in the editor brings the pinned automation chat
 * into view and focuses it. It never closes anything.
 */
export function useAssistantShortcut(focus: () => void, enabled: boolean) {
  // The latest callback, so a new closure each render does not re-add the listener.
  const focusRef = useRef(focus)
  useEffect(() => {
    focusRef.current = focus
  })
  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "i" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return
      if (event.repeat || typingOutsideComposer(event.target)) return
      event.preventDefault()
      focusRef.current()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [enabled])
}
