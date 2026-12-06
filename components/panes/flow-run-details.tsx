"use client"

import { Dialog, DialogContent } from "@/components/ui/dialog"
import type { FlowRunAction } from "@/lib/flows/run-presentation"
import type { FlowRunDetail, FlowRunRecord } from "@/lib/types"

import { RunDetailsActions } from "./flow-run-details/actions"
import { RunDetailsHeader, RunDetailsOverview } from "./flow-run-details/header-overview"
import {
  RunDetailsSummary,
  RunEditDiffsSection,
  RunReviewFindingsSection,
  RunWaitsSection,
} from "./flow-run-details/summary-sections"
import {
  RunAiCallsSection,
  RunDispatchTimelineSection,
  RunExecutionSection,
} from "./flow-run-details/timeline-sections"
import type { ActiveRunActions } from "./run-action-buttons"

type FlowRunDetailsDialogProps = {
  open: boolean
  runDetail: FlowRunDetail | null
  runSummary: FlowRunRecord | null
  loading: boolean
  error: unknown
  activeRunActions: ActiveRunActions
  reviewFindingIssueActionId: string | null
  onOpenChange: (open: boolean) => void
  onRunAction: (jobId: string, action: FlowRunAction) => void | Promise<void>
  onCreateReviewFindingIssue: (findingId: string) => void | Promise<void>
}

// Desktop: 96vw × 92vh, a 340px column (actions, overview, reason, technical)
// beside the timeline. Below 1024px: a full-screen sheet whose two columns
// dissolve into one scroll, in the order each section's `order` gives.
const COLUMN_CLASS = "flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pt-2 pb-5 max-lg:contents"

export function FlowRunDetailsDialog({
  open,
  runDetail,
  runSummary,
  loading,
  error,
  activeRunActions,
  reviewFindingIssueActionId,
  onOpenChange,
  onRunAction,
  onCreateReviewFindingIssue,
}: FlowRunDetailsDialogProps) {
  const actionRun = runDetail ?? runSummary

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        layout="custom"
        data-testid="run-details-dialog"
        className="flows-theme flex h-[92vh] max-h-[960px] !w-[96vw] !max-w-[96vw] flex-col gap-0 overflow-hidden p-0 font-sans sm:!max-w-[1360px]"
        showCloseButton={false}
      >
        <RunDetailsHeader runDetail={runDetail} runSummary={runSummary} />

        {loading ? (
          <div className="p-6 text-sm text-muted-foreground">Loading run details...</div>
        ) : error ? (
          <div className="p-6 text-sm text-accent-red">
            {error instanceof Error ? error.message : "Failed to load run details"}
          </div>
        ) : runDetail ? (
          <div
            data-testid="run-details-body"
            className="grid min-h-0 flex-1 grid-cols-[340px_minmax(0,1fr)] max-lg:flex max-lg:flex-col max-lg:gap-4 max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:px-4 max-lg:pt-2 max-lg:pb-6"
          >
            <div className={`${COLUMN_CLASS} border-r border-[var(--line)]`}>
              <RunDetailsActions runDetail={runDetail} actionRun={actionRun} activeRunActions={activeRunActions} onRunAction={onRunAction} />
              <RunDetailsOverview runDetail={runDetail} />
            </div>

            <div className={`${COLUMN_CLASS} pl-6`}>
              <RunDetailsSummary runDetail={runDetail} />
              {/* Keyed on the run, so the open row resets when another run loads. */}
              <RunExecutionSection key={runDetail.id} runDetail={runDetail} />
              <RunWaitsSection runDetail={runDetail} />
              <RunEditDiffsSection runDetail={runDetail} />
              <RunReviewFindingsSection
                runDetail={runDetail}
                reviewFindingIssueActionId={reviewFindingIssueActionId}
                onCreateReviewFindingIssue={onCreateReviewFindingIssue}
              />
              <RunDispatchTimelineSection runDetail={runDetail} />
              <RunAiCallsSection runDetail={runDetail} />
            </div>
          </div>
        ) : (
          <div className="p-6 text-sm text-muted-foreground">Run details unavailable.</div>
        )}
      </DialogContent>
    </Dialog>
  )
}
