"use client"

import { useParams } from "next/navigation"
import { ArrowLeft, Xmark } from "iconoir-react"
import { DialogClose, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import {
  flowRunStatusLabel,
  formatJson,
  formatJobRunStartSource,
  formatRunSourceType,
  getRunCancellationState,
  getRunInvocation,
  getRunLatestReason,
  resolveReviewedTargetLink,
} from "@/lib/flows/run-presentation"
import { formatRunStamp } from "@/lib/flows/run-timestamps"
import type { FlowRunDetail, FlowRunRecord } from "@/lib/types"
import { RunStatusIcon, runStatusIconState } from "../flows-pane/run-status-icon"
import { RUN_DETAILS_ORDER } from "@/lib/flows/run-details-order"
import { DETAILS_PRE_CLASS, DetailsSection, Disclosure, Prop, PropList, SectionLabel } from "./primitives"

const ICON_BUTTON_CLASS =
  "grid size-8 max-lg:size-11 shrink-0 place-items-center rounded-full text-[var(--text-3)] transition-colors hover:bg-[var(--wash)] hover:text-[var(--text-1)]"


/**
 * One row: back (phone), Run details, the status and trigger chips, where and
 * when it started, and close (desktop).
 */
export function RunDetailsHeader({
  runDetail,
  runSummary,
}: {
  runDetail: FlowRunDetail | null
  runSummary: FlowRunRecord | null
}) {
  const run = runDetail ?? runSummary
  const statusLabel = run ? flowRunStatusLabel(run) : undefined

  return (
    <div data-testid="run-details-header" className="flex min-h-[52px] flex-none items-center gap-2 border-b border-[var(--line)] py-2 pr-3 pl-5 max-lg:pl-2">
      <DialogClose className={`${ICON_BUTTON_CLASS} lg:hidden`} aria-label="Back">
        <ArrowLeft className="size-4" />
      </DialogClose>
      <DialogTitle className="flex-none text-[15px] leading-6 font-medium text-[var(--text-1)]">Run details</DialogTitle>
      {run ? (
        <>
          <span data-testid="run-details-status" className="app-chip flex-none text-[var(--text-2)]">
            <RunStatusIcon state={runStatusIconState(statusLabel)} />
            {statusLabel}
          </span>
          <span className="app-chip flex-none max-lg:hidden">{formatRunSourceType(run.source_type)}</span>
        </>
      ) : null}
      <DialogDescription className="min-w-0 flex-1 truncate text-xs text-[var(--text-3)] max-lg:sr-only">
        {run
          ? `${run.repo?.full_name || "Flow run"} · started ${formatRunStamp(run.started_at || run.created_at, { year: true }) ?? "n/a"}`
          : "Inspect the dispatch timeline, node execution, AI calls, and metadata for this run."}
      </DialogDescription>
      <DialogClose className={`${ICON_BUTTON_CLASS} ml-auto max-lg:hidden`} aria-label="Close">
        <Xmark className="size-4" />
      </DialogClose>
    </div>
  )
}

function RunInvocationProps({ runDetail }: { runDetail: FlowRunDetail }) {
  const { scope } = useParams<{ scope?: string }>()
  const invocation = getRunInvocation(runDetail, scope)

  return (
    <>
      <Prop label={invocation.isDraftTest ? "Draft test snapshot" : "Automation version"}>
        {invocation.versionNumber === null ? "n/a" : `v${invocation.versionNumber}`}
      </Prop>
      {invocation.triggeredBy ? <Prop label="Triggered by">{invocation.triggeredBy}</Prop> : null}
      {invocation.workingBranch ? (
        <Prop label="Branch">
          <span className="font-mono text-xs break-all">{invocation.workingBranch}</span>
        </Prop>
      ) : null}
      {invocation.input !== null ? (
        <Prop label="Input">
          <pre className={`${DETAILS_PRE_CLASS} max-h-48`}>{invocation.input}</pre>
        </Prop>
      ) : null}
    </>
  )
}

/**
 * Overview, latest reason, cancellation, and the collapsed technical record
 * with the raw metadata in it. On a phone the reason scrolls above the overview.
 */
export function RunDetailsOverview({ runDetail }: { runDetail: FlowRunDetail }) {
  const reviewedTarget = resolveReviewedTargetLink(runDetail)
  const latestReason = getRunLatestReason(runDetail)
  const cancellationState = getRunCancellationState(runDetail)
  const metadata = formatJson(runDetail.metadata)
  const started = formatRunStamp(runDetail.started_at)
  const completed = formatRunStamp(runDetail.completed_at)

  return (
    <>
      <DetailsSection order={RUN_DETAILS_ORDER.overview} testId="run-details-overview">
        <SectionLabel>Overview</SectionLabel>
        <PropList>
          <Prop label="Repository">
            <span className="font-mono text-xs">{runDetail.repo?.full_name || "n/a"}</span>
          </Prop>
          {reviewedTarget ? (
            <Prop label="Reviewed target">
              <a
                href={reviewedTarget.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--text-1)] underline decoration-[var(--line)] underline-offset-[3px]"
              >
                {reviewedTarget.label}
              </a>
            </Prop>
          ) : null}
          <Prop label="Source">{formatRunSourceType(runDetail.source_type)}</Prop>
          {started ? <Prop label="Started">{started}</Prop> : null}
          {completed ? <Prop label="Completed">{completed}</Prop> : null}
          <RunInvocationProps runDetail={runDetail} />
        </PropList>
      </DetailsSection>

      {latestReason ? (
        <DetailsSection order={RUN_DETAILS_ORDER.reason} testId="run-details-reason">
          <SectionLabel>Latest reason</SectionLabel>
          <p className="m-0 px-0.5 text-[13px] leading-5 text-[var(--text-2)]">{latestReason}</p>
        </DetailsSection>
      ) : null}

      {cancellationState ? (
        <DetailsSection order={RUN_DETAILS_ORDER.cancellation}>
          <SectionLabel>Cancellation</SectionLabel>
          <div className="px-0.5 text-[13px] leading-5 text-[var(--text-3)]">
            <div className="text-[var(--text-1)]">{cancellationState.label}</div>
            <div className="mt-1">{cancellationState.detail}</div>
            {cancellationState.finalizedByReconciliation ? (
              <div className="mt-1 text-xs">Finalized by reconciliation after the original cancel request.</div>
            ) : null}
          </div>
        </DetailsSection>
      ) : null}

      <DetailsSection order={RUN_DETAILS_ORDER.technical} testId="run-details-technical">
        <Disclosure summary="Technical details">
          <PropList>
            <Prop label="Last start source">{runDetail.last_start_source ? formatJobRunStartSource(runDetail.last_start_source) : "n/a"}</Prop>
            <Prop label="Cancellation requested">{formatRunStamp(runDetail.cancel_requested_at) ?? "n/a"}</Prop>
            <Prop label="Cancelled at">{formatRunStamp(runDetail.cancelled_at) ?? "n/a"}</Prop>
            <Prop label="Cancel reason">
              <span className="font-mono text-xs break-all">{runDetail.cancel_reason || "n/a"}</span>
            </Prop>
          </PropList>
          {metadata ? (
            <>
              <div className="mt-3 mb-1.5 px-0.5 text-xs text-[var(--text-3)]">Raw metadata</div>
              <pre className={DETAILS_PRE_CLASS}>{metadata}</pre>
            </>
          ) : null}
        </Disclosure>
      </DetailsSection>
    </>
  )
}
