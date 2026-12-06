"use client"

import { useParams } from "next/navigation"
import { OpenNewWindow, Refresh } from "iconoir-react"
import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"
import {
  getRunActionDescriptors,
  getRunActionEmptyState,
  getRunInvocation,
  type FlowRunAction,
} from "@/lib/flows/run-presentation"
import type { FlowRunDetail, FlowRunRecord } from "@/lib/types"
import type { ActiveRunActions } from "../run-action-buttons"
import { RUN_DETAILS_ORDER } from "@/lib/flows/run-details-order"
import { DetailsSection, SectionLabel } from "./primitives"

const PILL_CLASS =
  "inline-flex h-7 max-lg:h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-40"
const SECONDARY_CLASS = `${PILL_CLASS} bg-[var(--btn-secondary-bg)] text-[var(--text-1)] shadow-[inset_0_0_0_1px_var(--btn-secondary-ring)] hover:bg-[var(--wash)]`
const GHOST_CLASS = `${PILL_CLASS} text-[var(--text-2)] hover:bg-[var(--wash)] hover:text-[var(--text-1)]`

/**
 * The run's actions as the board's pills: the presenter's run controls
 * (Retry, Repair, Cancel), then where its work can be read: the transcript and
 * the sandbox.
 */
export function RunDetailsActions({
  runDetail,
  actionRun,
  activeRunActions,
  onRunAction,
}: {
  runDetail: FlowRunDetail
  actionRun: FlowRunRecord | FlowRunDetail | null
  activeRunActions: ActiveRunActions
  onRunAction: (jobId: string, action: FlowRunAction) => void | Promise<void>
}) {
  const { scope } = useParams<{ scope?: string }>()
  const invocation = getRunInvocation(runDetail, scope)
  const descriptors = actionRun ? getRunActionDescriptors(actionRun) : []
  const activeAction = actionRun ? activeRunActions[actionRun.id] : undefined
  const hasLinks = Boolean(invocation.workspaceHref || invocation.sandboxHref)

  return (
    <DetailsSection order={RUN_DETAILS_ORDER.actions} testId="run-details-actions">
      <SectionLabel>Actions</SectionLabel>
      <div className="flex flex-wrap items-center gap-1.5">
        {actionRun
          ? descriptors.map((descriptor) => (
              <button
                key={descriptor.action}
                type="button"
                disabled={activeAction !== undefined}
                onClick={() => {
                  void Promise.resolve()
                    .then(() => onRunAction(actionRun.id, descriptor.action))
                    .catch((error: unknown) => {
                      console.error("[flows] run action failed", {
                        jobId: actionRun.id,
                        action: descriptor.action,
                        error: error instanceof Error ? error.message : "Unknown error",
                      })
                    })
                }}
                className={cn(SECONDARY_CLASS, descriptor.emphasis === "destructive" && "text-[var(--bad)]")}
              >
                {activeAction === descriptor.action ? (
                  <Spinner className="size-3.5" />
                ) : descriptor.action === "requeue" ? (
                  <Refresh aria-hidden className="size-3.5" />
                ) : null}
                {descriptor.action === "requeue" ? "Retry run" : descriptor.label}
              </button>
            ))
          : null}
        {invocation.workspaceHref ? (
          <a href={invocation.workspaceHref} className={GHOST_CLASS}>
            Open transcript
          </a>
        ) : null}
        {invocation.sandboxHref ? (
          <a href={invocation.sandboxHref} className={GHOST_CLASS}>
            Open sandbox
            <OpenNewWindow aria-hidden className="size-3.5" />
          </a>
        ) : null}
      </div>
      {actionRun && descriptors.length === 0 ? (
        <p className={cn("m-0 px-0.5 text-[var(--text-3)]", hasLinks ? "mt-1.5 text-xs" : "text-[13px]")}>
          {getRunActionEmptyState(actionRun)}
        </p>
      ) : null}
    </DetailsSection>
  )
}
