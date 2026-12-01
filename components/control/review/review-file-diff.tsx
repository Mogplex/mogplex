"use client";

import { useState } from "react";
import type { SandboxChangedFile } from "@/lib/sandbox/changes";
import type { ReviewComment } from "@/lib/review/comments";
import { canRevertHunk, type DiffHunk, type FileDiff } from "@/lib/review/hunks";
import { DANGER, QUIET, ReviewHunk, type ReviewLayout } from "./review-hunk";
import type { DiffLoadState } from "./use-review-state";

type Props = {
  file: SandboxChangedFile;
  diff: FileDiff | null;
  /** Undefined while the diff loads; "" when git has no textual diff. */
  patch: string | undefined;
  loadState: DiffLoadState;
  onRetry: () => void;
  layout: ReviewLayout;
  disabled: boolean;
  comments: ReviewComment[];
  onRevertHunk: (hunk: DiffHunk) => void;
  onRevertFile: () => void;
  onAddComment: (hunk: DiffHunk, lineIndex: number, body: string) => void;
  onRemoveComment: (id: string) => void;
};

function Note({ children }: { children: string }) {
  return <p className="px-3 py-4 text-xs text-muted-foreground">{children}</p>;
}

/** The selected file's diff, hunk by hunk. */
export function ReviewFileDiff(props: Props) {
  const { file, diff, patch } = props;
  const [confirming, setConfirming] = useState(false);
  const revertible = diff ? canRevertHunk(diff) : false;
  const hunks = diff?.hunks ?? [];
  let body;
  if (props.loadState === "error") body = <div role="alert" className="flex items-center gap-2 px-3 py-4 text-xs text-muted-foreground"><span>Could not load this diff.</span><button type="button" className={QUIET} onClick={props.onRetry}>Retry</button></div>;
  else if (patch === undefined) body = <p role="status" className="px-3 py-4 text-xs text-muted-foreground">Loading diff…</p>;
  else if (diff?.binary) body = <Note>Binary file. It can only be reverted as a whole file.</Note>;
  else if (hunks.length === 0) body = <Note>No textual diff for this file.</Note>;
  else {
    body = (
      <>
        {revertible ? null : (
          <Note>
            {file.status === "deleted"
              ? "Deleted files are restored as a whole file."
              : "New files are reverted as a whole file."}
          </Note>
        )}
        {hunks.map((hunk, index) => (
          <ReviewHunk
            key={hunk.raw}
            path={file.path}
            hunk={hunk}
            hunkIndex={index}
            hunkCount={hunks.length}
            layout={props.layout}
            revertible={revertible}
            disabled={props.disabled}
            comments={props.comments}
            onRevert={() => props.onRevertHunk(hunk)}
            onAddComment={(lineIndex, text) => props.onAddComment(hunk, lineIndex, text)}
            onRemoveComment={props.onRemoveComment}
          />
        ))}
      </>
    );
  }
  return (
    <section aria-label={`Diff for ${file.path}`} className="min-w-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-border-dim px-3 py-1.5">
        <h3 className="min-w-0 flex-1 break-all font-mono text-xs">
          {file.previousPath ? (
            <span className="text-muted-foreground">{file.previousPath} → </span>
          ) : null}
          {file.path}
        </h3>
        {confirming ? (
          <>
            <button
              type="button"
              className={DANGER}
              data-testid="review-file-revert-confirm"
              disabled={props.disabled}
              onClick={() => {
                setConfirming(false);
                props.onRevertFile();
              }}
            >
              Revert file?
            </button>
            <button type="button" className={QUIET} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button
            type="button"
            className={QUIET}
            aria-label={`Revert ${file.path}`}
            disabled={props.disabled}
            onClick={() => setConfirming(true)}
          >
            Revert file
          </button>
        )}
      </div>
      {body}
    </section>
  );
}
