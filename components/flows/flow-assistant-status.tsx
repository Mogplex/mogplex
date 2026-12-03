"use client"

import { WarningCircle } from "iconoir-react"
import { MogplexFace } from "@/components/brand/mogplex-face"
import { Button } from "@/components/ui/button"

const GENERIC_ASSISTANT_ERROR = "The assistant request failed."

/** The route's `{ error }` body when the transport hands back raw JSON. */
function routeErrorMessage(message: string): string {
  if (!message.startsWith("{")) return message
  try {
    const parsed: unknown = JSON.parse(message)
    if (typeof parsed === "object" && parsed !== null && "error" in parsed && typeof parsed.error === "string") {
      return parsed.error
    }
  } catch {
    return message
  }
  return GENERIC_ASSISTANT_ERROR
}

/** Avoid surfacing raw network/provider/internal strings from the AI SDK. */
export function friendlyAssistantError(message: string | undefined): string {
  if (!message) return GENERIC_ASSISTANT_ERROR
  const trimmed = routeErrorMessage(message.trim()).trim()
  if (!trimmed || trimmed.length > 240) return GENERIC_ASSISTANT_ERROR
  if (/^https?:\/\//i.test(trimmed)) return GENERIC_ASSISTANT_ERROR
  return trimmed
}

const ROW_CLASS = "flex min-h-7 items-center gap-2 text-[13px] leading-5"

/** One status treatment for the composer: what it is doing, or what failed. */
export function FlowAssistantStatus({
  busy,
  pending,
  error,
  onRetry,
}: {
  busy: boolean
  pending: boolean
  error: string | null
  onRetry?: () => void
}) {
  if (busy) {
    return (
      <div data-testid="flow-assistant-working" role="status" className={`${ROW_CLASS} text-muted-foreground`}>
        <MogplexFace mood="thinking" className="size-4 shrink-0 text-primary" />
        <span>{pending ? "Refining the patch…" : "Drafting a patch…"}</span>
      </div>
    )
  }
  if (!error) return null
  return (
    <div role="alert" data-testid="flow-assistant-error" className={`${ROW_CLASS} text-destructive`}>
      <WarningCircle aria-hidden className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">{error}</span>
      {onRetry ? (
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-[13px] text-foreground" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  )
}
