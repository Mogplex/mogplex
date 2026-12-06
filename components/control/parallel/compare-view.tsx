"use client";

import { useState } from "react";
import { GitPullRequest, OpenNewWindow } from "iconoir-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type {
  ParallelGroupSummary,
  ParallelLaneSummary,
} from "@/lib/control/parallel-summary";
import {
  formatCostCents,
  pullRequestBadge,
  sessionState,
} from "@/lib/control/session-presentation";
import { SessionStateGlyph } from "../session-list-row";
import {
  CHECK_LABEL,
  CHECK_STATUS,
  laneIsWorking,
  shortModelName,
} from "./lane-presentation";

const ACTION_CLASS =
  "h-8 rounded-md border border-ink-700 px-3 text-xs font-medium text-ink-200 transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-50";

/** The same state glyph and label the session list shows for this lane. */
function LaneStatus({ lane }: { lane: ParallelLaneSummary }) {
  const state = sessionState(lane);
  return (
    <span className="inline-flex items-center gap-1 text-xs text-ink-300">
      <SessionStateGlyph state={state} />
      {state?.label ?? "Status unavailable"}
    </span>
  );
}

function LanePullRequest({ lane }: { lane: ParallelLaneSummary }) {
  const pr = lane.queue?.pullRequest;
  const repo = lane.queue?.repo;
  if (!pr || !repo) return <p className="text-xs text-ink-400">No pull request</p>;
  const badge = pullRequestBadge(pr);
  return (
    <a
      href={`https://github.com/${repo}/pull/${pr.number}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 text-xs text-accent-blue underline-offset-2 hover:underline"
    >
      <GitPullRequest className="size-3.5" strokeWidth={1.8} aria-hidden="true" />
      <span aria-hidden="true">Pull request {badge.text}</span>
      <span className="sr-only">Lane {lane.lane} {badge.label} (opens in a new tab)</span>
    </a>
  );
}

function LaneCard({
  lane,
  current,
  onOpen,
  onKeep,
}: {
  lane: ParallelLaneSummary;
  current: boolean;
  onOpen: () => void;
  onKeep: () => void;
}) {
  const headingId = `parallel-lane-${lane.lane}`;
  return (
    <section
      aria-labelledby={headingId}
      data-testid="parallel-lane-card"
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-ink-800 bg-ink-900 p-3"
    >
      <header className="flex flex-wrap items-center gap-2">
        <h3 id={headingId} className="text-sm font-semibold text-ink-100">
          Lane {lane.lane}
        </h3>
        {current ? (
          <span className="text-[11px] text-ink-400">This session</span>
        ) : null}
        {lane.archived ? (
          <span className="rounded border border-ink-700 px-1.5 text-[11px] text-ink-400">
            Archived
          </span>
        ) : null}
        <span className="ml-auto">
          <LaneStatus lane={lane} />
        </span>
      </header>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
        <dt className="text-ink-400">Model</dt>
        <dd className="truncate font-mono text-ink-200" title={lane.modelId ?? undefined}>
          {shortModelName(lane.modelId)}
        </dd>
        <dt className="text-ink-400">Files</dt>
        <dd className="text-ink-200">
          {lane.files.length === 0 ? (
            "No changes recorded"
          ) : (
            <>
              {lane.files.length} {lane.files.length === 1 ? "file" : "files"}{" "}
              <span className="text-addg">+{lane.additions}</span>{" "}
              <span className="text-delr">−{lane.deletions}</span>
            </>
          )}
        </dd>
        <dt className="text-ink-400">Checks</dt>
        <dd className="text-ink-200">{lane.checks?.headline ?? "No checks recorded"}</dd>
        <dt className="text-ink-400">Branch</dt>
        <dd className="truncate font-mono text-ink-200">
          {lane.queue?.branch ?? "No worktree yet"}
        </dd>
        <dt className="text-ink-400">Cost</dt>
        <dd className="text-ink-200">
          {lane.queue?.costCents == null
            ? "No cost recorded"
            : formatCostCents(lane.queue.costCents)}
        </dd>
      </dl>
      {lane.files.length > 0 ? (
        <ul
          aria-label={`Lane ${lane.lane} changed files`}
          className="max-h-40 space-y-0.5 overflow-auto overscroll-contain rounded border border-ink-800 p-2 font-mono text-[11px]"
        >
          {lane.files.map((file) => (
            <li key={file.path} className="flex gap-2">
              <span className="min-w-0 flex-1 truncate text-ink-200" title={file.path}>
                {file.path}
              </span>
              <span className="text-addg">+{file.additions}</span>
              <span className="text-delr">−{file.deletions}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {lane.checks ? (
        <ul aria-label={`Lane ${lane.lane} checks`} className="space-y-1 text-xs">
          {lane.checks.rows.map((check) => {
            const status = CHECK_STATUS[check.status];
            const Icon = status.icon;
            return (
              <li key={check.kind} className="flex items-center gap-1.5">
                <Icon className={`size-3.5 ${status.tone}`} strokeWidth={1.8} aria-hidden="true" />
                <span className="text-ink-300">{CHECK_LABEL[check.kind]}</span>
                <span className={`ml-auto ${status.tone}`}>{status.label}</span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <LanePullRequest lane={lane} />
      <div className="mt-auto flex flex-wrap gap-2">
        <button
          type="button"
          className={ACTION_CLASS}
          disabled={current}
          title={current ? "You are viewing this lane" : undefined}
          onClick={onOpen}
        >
          <OpenNewWindow className="mr-1 inline size-3.5" strokeWidth={1.8} aria-hidden="true" />
          Open lane {lane.lane}
        </button>
        <button
          type="button"
          className={ACTION_CLASS}
          disabled={lane.archived}
          title={lane.archived ? "Restore this session from the archive first" : undefined}
          onClick={onKeep}
        >
          Keep lane {lane.lane}
        </button>
      </div>
    </section>
  );
}

/**
 * Side-by-side lanes of one parallel group. "Keep" archives the other lanes'
 * sessions through the normal archive action; their worktrees, branches, and
 * sandbox files are left for the operator.
 */
export function CompareView({
  open,
  onOpenChange,
  group,
  loading,
  error,
  currentSessionId,
  onOpenLane,
  onKeepLane,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: ParallelGroupSummary | undefined;
  loading: boolean;
  error: string | null;
  currentSessionId: string;
  onOpenLane: (sessionId: string) => void;
  onKeepLane: (lane: ParallelLaneSummary, others: ParallelLaneSummary[]) => void;
}) {
  const [keeping, setKeeping] = useState<ParallelLaneSummary | null>(null);
  const lanes = group?.lanes ?? [];
  const others = keeping
    ? lanes.filter((lane) => lane.sessionId !== keeping.sessionId && !lane.archived)
    : [];
  const runningOthers = others.filter(laneIsWorking);
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto overscroll-contain border-ink-700 [--overlay-bg:var(--ink-950)] lg:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Compare lanes</DialogTitle>
            <DialogDescription>
              {lanes.length
                ? `The same request ran in ${lanes.length} sessions. Open a lane to inspect it, or keep one and archive the others.`
                : "Sessions started together from one request."}
            </DialogDescription>
          </DialogHeader>
          {error ? (
            <p role="alert" className="text-sm text-delr">{error}</p>
          ) : loading && !group ? (
            <p role="status" className="text-sm text-ink-400">Loading lanes…</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
              {lanes.map((lane) => (
                <LaneCard
                  key={lane.sessionId}
                  lane={lane}
                  current={lane.sessionId === currentSessionId}
                  onOpen={() => onOpenLane(lane.sessionId)}
                  onKeep={() => setKeeping(lane)}
                />
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={keeping !== null}
        onOpenChange={(next) => {
          if (!next) setKeeping(null);
        }}
      >
        <AlertDialogContent className="border-ink-700 [--overlay-bg:var(--ink-900)]">
          <AlertDialogHeader>
            <AlertDialogTitle>Keep lane {keeping?.lane}?</AlertDialogTitle>
            <AlertDialogDescription>
              {others.length === 0
                ? "No other lane is active, so nothing is archived."
                : `${others.length === 1 ? "Lane" : "Lanes"} ${others.map((lane) => lane.lane).join(", ")} will move to the archive. Their worktrees, branches, and sandbox files stay as they are, and you can restore the sessions from the archive.`}
              {runningOthers.length > 0
                ? ` Lane ${runningOthers.map((lane) => lane.lane).join(", ")} is still running and stays in the sidebar until it stops.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (keeping) onKeepLane(keeping, others);
                setKeeping(null);
              }}
            >
              Keep lane {keeping?.lane}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
