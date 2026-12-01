"use client";

import { useCallback, useRef, useState, type KeyboardEvent } from "react";
import { useSandboxChanges } from "@/components/sandbox-changes/use-sandbox-changes";
import {
  buildReviewComment,
  composeReviewMessage,
  type ReviewComment,
} from "@/lib/review/comments";
import type { DiffHunk } from "@/lib/review/hunks";
import { reviewKeyAction, stepIndex } from "@/lib/review/keys";
import { countViewed, isViewed } from "@/lib/review/viewed";
import { ReviewFileDiff } from "./review-file-diff";
import { ReviewFileList } from "./review-file-list";
import type { ReviewLayout } from "./review-hunk";
import { ReviewDelivery, ReviewToolbar } from "./review-toolbar";
import { useReviewDiff, useReviewViewed } from "./use-review-state";

type Props = {
  sessionId: string;
  sandboxId: string;
  /** True while the agent is running; changes and sends wait until it stops. */
  pending: boolean;
  refreshToken: number;
  defaultCommitMessage: string;
  /** "send" posts comments to the agent; "draft" adds them to the composer. */
  sendMode: "send" | "draft";
  onSendComments: (text: string) => Promise<boolean>;
};

const RUNNING_REASON = "The agent is running. Review actions unlock when it stops.";

function isEditable(target: EventTarget) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement && target.type !== "checkbox")
  );
}

/** Walk every changed file, act on hunks, comment for the agent, then commit. */
export function ReviewPanel(props: Props) {
  return <SandboxReviewPanel key={props.sandboxId} {...props} />;
}

function SandboxReviewPanel({
  sessionId,
  sandboxId,
  pending,
  refreshToken,
  defaultCommitMessage,
  sendMode,
  onSendComments,
}: Props) {
  const { changes, loading, busy, error, refresh, loadDiff, revert, revertHunk, commit } =
    useSandboxChanges({ sandboxId, refreshToken });
  const [marks, toggleViewedMark] = useReviewViewed(sessionId);
  const [selected, setSelected] = useState<string | null>(null);
  const [layout, setLayout] = useState<ReviewLayout>("unified");
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set());
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [sending, setSending] = useState(false);
  const [activeHunk, setActiveHunk] = useState(-1);
  const nextCommentId = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const files = changes?.files ?? [];
  const selectedIndex = Math.max(0, files.findIndex((file) => file.path === selected));
  const current = files[selectedIndex] ?? null;
  const { patch, file: diff } = useReviewDiff(changes, current?.path ?? null, loadDiff);
  const viewedCount = countViewed(marks, files);
  const allViewed = files.length > 0 && viewedCount === files.length;
  const actionReason = pending ? RUNNING_REASON : busy ? "Applying…" : null;

  const selectFile = useCallback((path: string) => {
    setSelected(path);
    setActiveHunk(-1);
  }, []);
  const stepFile = (delta: 1 | -1) => {
    const next = files[stepIndex(current ? selectedIndex : -1, files.length, delta)];
    if (next) selectFile(next.path);
  };
  const stepHunk = (delta: 1 | -1) => {
    const index = stepIndex(activeHunk, diff?.hunks.length ?? 0, delta);
    if (index < 0) return;
    setActiveHunk(index);
    const element = rootRef.current?.querySelector<HTMLElement>(`[data-hunk-index="${index}"]`);
    element?.scrollIntoView({ block: "nearest" });
    element?.focus({ preventScroll: true });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const action = reviewKeyAction({
      key: event.key,
      altKey: event.altKey,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      editable: isEditable(event.target),
    });
    if (!action) return;
    event.preventDefault();
    if (action === "next-file") stepFile(1);
    else if (action === "previous-file") stepFile(-1);
    else if (action === "next-hunk") stepHunk(1);
    else if (action === "previous-hunk") stepHunk(-1);
    else if (current) toggleViewedMark(current);
  };

  const addComment = (hunk: DiffHunk, index: number, body: string) => {
    if (!current) return;
    nextCommentId.current += 1;
    const comment = buildReviewComment({
      id: `comment-${nextCommentId.current}`,
      path: current.path,
      hunk,
      index,
      body,
    });
    if (comment) setComments((list) => [...list, comment]);
  };
  const sendComments = async () => {
    if (comments.length === 0 || sending) return;
    setSending(true);
    try {
      if (await onSendComments(composeReviewMessage(comments))) setComments([]);
    } finally {
      setSending(false);
    }
  };
  const toggleKept = (hunk: DiffHunk) =>
    setKept((previous) => {
      const next = new Set(previous);
      if (next.has(hunk.raw)) next.delete(hunk.raw);
      else next.add(hunk.raw);
      return next;
    });

  if (!changes) {
    return (
      <div className="p-4 text-sm text-muted-foreground">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button type="button" className="mt-3 underline" onClick={() => void refresh()}>
              Retry changes
            </button>
          </>
        ) : (
          <p role="status">{loading ? "Loading changes…" : "Changes are unavailable."}</p>
        )}
      </div>
    );
  }

  const noun = comments.length === 1 ? "comment" : "comments";
  const sendLabel = sendMode === "send"
    ? `Send ${comments.length} ${noun}`
    : `Add ${comments.length} ${noun} to message`;
  const sendReason = sending ? "Sending…" : pending && sendMode === "send" ? "Comments send when the agent stops." : null;

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label="Review changes"
      aria-keyshortcuts="j k v ] ["
      tabIndex={0}
      data-testid="review-panel"
      onKeyDown={onKeyDown}
      className="@container flex min-h-0 flex-1 flex-col text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <ReviewToolbar
        viewedCount={viewedCount}
        fileCount={files.length}
        layout={layout}
        onLayoutChange={setLayout}
        onPrevious={() => stepFile(-1)}
        onNext={() => stepFile(1)}
        canPrevious={selectedIndex > 0}
        canNext={selectedIndex < files.length - 1}
        commentCount={comments.length}
        sendLabel={sendLabel}
        sendDisabledReason={sendReason}
        onSend={() => void sendComments()}
        onRefresh={() => void refresh()}
        refreshing={loading || busy}
      />
      {error ? (
        <p role="alert" className="border-b border-border-dim px-3 py-1.5 text-accent-red">
          {error}
        </p>
      ) : null}
      {files.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">No uncommitted changes to review.</p>
      ) : (
        <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] @2xl:grid-cols-[minmax(12rem,18rem)_minmax(0,1fr)] @2xl:grid-rows-1">
          <div className="flex max-h-48 min-h-0 flex-col border-b border-border-dim @2xl:max-h-none @2xl:border-b-0 @2xl:border-r">
            <ReviewFileList
              files={files}
              selectedPath={current?.path ?? null}
              isViewed={(file) => isViewed(marks, file)}
              onSelect={selectFile}
              onToggleViewed={toggleViewedMark}
            />
          </div>
          <div className="min-h-0 overflow-auto">
            {current ? (
              <ReviewFileDiff
                key={current.path}
                file={current}
                diff={diff}
                patch={patch}
                layout={layout}
                disabled={Boolean(actionReason)}
                kept={kept}
                comments={comments.filter((comment) => comment.path === current.path)}
                onKeep={toggleKept}
                onRevertHunk={(hunk) => void revertHunk(current.path, hunk.raw)}
                onRevertFile={() => void revert([current.path])}
                onAddComment={addComment}
                onRemoveComment={(id) => setComments((list) => list.filter((comment) => comment.id !== id))}
              />
            ) : null}
          </div>
        </div>
      )}
      <ReviewDelivery
        allViewed={allViewed}
        fileCount={files.length}
        ahead={changes.ahead}
        branch={changes.branch}
        disabledReason={actionReason}
        defaultCommitMessage={defaultCommitMessage}
        onCommit={(message, openPullRequest) => commit({ message, push: true, openPullRequest })}
      />
    </div>
  );
}
