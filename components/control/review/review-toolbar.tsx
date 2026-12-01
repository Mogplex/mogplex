"use client";

import { useState } from "react";
import type { SandboxCommitResult } from "@/lib/sandbox/changes";
import { CommitForm } from "@/components/sandbox-changes/changed-files-bar";
import { PRIMARY, QUIET, type ReviewLayout } from "./review-hunk";

export function ReviewToolbar({
  viewedCount,
  fileCount,
  layout,
  onLayoutChange,
  onPrevious,
  onNext,
  canPrevious,
  canNext,
  commentCount,
  sendLabel,
  sendDisabledReason,
  onSend,
  onRefresh,
  refreshing,
}: {
  viewedCount: number;
  fileCount: number;
  layout: ReviewLayout;
  onLayoutChange: (layout: ReviewLayout) => void;
  onPrevious: () => void;
  onNext: () => void;
  canPrevious: boolean;
  canNext: boolean;
  commentCount: number;
  sendLabel: string;
  sendDisabledReason: string | null;
  onSend: () => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border-dim px-3 py-1.5 text-[11px]">
      <span role="status" data-testid="review-viewed-count" className="font-medium">
        {viewedCount} of {fileCount} {fileCount === 1 ? "file" : "files"} viewed
      </span>
      <span className="flex items-center gap-0.5">
        <button type="button" className={QUIET} aria-keyshortcuts="k" disabled={!canPrevious} onClick={onPrevious}>
          Previous file
        </button>
        <button type="button" className={QUIET} aria-keyshortcuts="j" disabled={!canNext} onClick={onNext}>
          Next file
        </button>
      </span>
      <span role="group" aria-label="Diff layout" className="flex items-center rounded border border-border-dim">
        {(["unified", "split"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={layout === option}
            className={`${QUIET} ${layout === option ? "bg-muted text-foreground" : ""}`}
            onClick={() => onLayoutChange(option)}
          >
            {option === "unified" ? "Unified" : "Split"}
          </button>
        ))}
      </span>
      <span className="ml-auto flex items-center gap-1">
        {commentCount > 0 ? (
          <>
            {sendDisabledReason ? (
              <span className="text-muted-foreground" id="review-send-reason">
                {sendDisabledReason}
              </span>
            ) : null}
            <button
              type="button"
              className={PRIMARY}
              data-testid="review-send-comments"
              disabled={Boolean(sendDisabledReason)}
              aria-describedby={sendDisabledReason ? "review-send-reason" : undefined}
              onClick={onSend}
            >
              {sendLabel}
            </button>
          </>
        ) : null}
        <button type="button" className={QUIET} aria-label="Refresh changes" disabled={refreshing} onClick={onRefresh}>
          ↻
        </button>
      </span>
    </div>
  );
}

/**
 * Commit actions. Once every file is viewed they open by default, so the
 * next step after review is in front of the reviewer.
 */
export function ReviewDelivery({
  allViewed,
  fileCount,
  ahead,
  branch,
  disabledReason,
  defaultCommitMessage,
  onCommit,
}: {
  allViewed: boolean;
  fileCount: number;
  ahead: number;
  branch: string | null;
  disabledReason: string | null;
  defaultCommitMessage: string;
  onCommit: (message: string, openPullRequest: boolean) => Promise<SandboxCommitResult | null>;
}) {
  const [opened, setOpened] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [delivery, setDelivery] = useState<SandboxCommitResult | null>(null);
  if (fileCount === 0 && ahead === 0 && !delivery) return null;
  const open = opened || (allViewed && fileCount > 0 && !dismissed);
  return (
    <div
      data-testid="review-delivery"
      className={`border-t border-border-dim text-[11px] ${allViewed && fileCount > 0 ? "bg-muted/40" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-2 px-3 py-1.5">
        <span className={allViewed && fileCount > 0 ? "font-medium" : "text-muted-foreground"}>
          {fileCount === 0
            ? `${ahead} unpushed ${ahead === 1 ? "commit" : "commits"}${branch ? ` on ${branch}` : ""}`
            : allViewed
              ? `All ${fileCount} ${fileCount === 1 ? "file" : "files"} reviewed. Commit the changes or open a pull request.`
              : `Commit ${fileCount} changed ${fileCount === 1 ? "file" : "files"}${branch ? ` on ${branch}` : ""}`}
        </span>
        {disabledReason ? <span className="text-muted-foreground">{disabledReason}</span> : null}
        {!open ? (
          <button
            type="button"
            className={`${QUIET} ml-auto`}
            data-testid="review-commit-open"
            disabled={Boolean(disabledReason)}
            onClick={() => {
              setDelivery(null);
              setOpened(true);
            }}
          >
            {fileCount > 0 ? "Commit…" : "Push…"}
          </button>
        ) : null}
      </div>
      {delivery ? (
        <div className="px-3 pb-1.5 text-muted-foreground">
          {delivery.pushed ? "Pushed" : delivery.committed ? "Committed" : "Nothing to commit"}
          {branch ? ` ${branch}` : ""}
          {delivery.pullRequestUrl ? (
            <>
              {" · "}
              <a className="underline" href={delivery.pullRequestUrl} target="_blank" rel="noreferrer">
                Open pull request
              </a>
            </>
          ) : null}
        </div>
      ) : null}
      {open ? (
        <CommitForm
          initialMessage={defaultCommitMessage || (fileCount === 0 ? "Mogplex agent changes" : "")}
          busy={Boolean(disabledReason)}
          onCommit={(message, openPullRequest) =>
            void onCommit(message, openPullRequest).then((result) => {
              if (!result) return;
              setDelivery(result);
              setOpened(false);
            })
          }
          onCancel={() => {
            setOpened(false);
            setDismissed(true);
          }}
        />
      ) : null}
    </div>
  );
}
