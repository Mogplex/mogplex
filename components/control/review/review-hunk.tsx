"use client";

import { useState, type ReactNode } from "react";
import type { ReviewComment } from "@/lib/review/comments";
import { splitRows, type DiffHunk, type DiffLine } from "@/lib/review/hunks";

export type ReviewLayout = "unified" | "split";

const BUTTON =
  "rounded px-2 py-0.5 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";
export const QUIET = `${BUTTON} text-muted-foreground hover:bg-muted hover:text-foreground`;
export const DANGER = `${BUTTON} text-accent-red hover:bg-accent-red/10`;
export const PRIMARY = `${BUTTON} bg-foreground text-background hover:opacity-90`;

const LINE_TONE: Record<DiffLine["kind"], string> = {
  add: "bg-addg/10",
  del: "bg-delr/10",
  context: "",
  "no-newline": "text-muted-foreground",
};
const MARKER: Record<DiffLine["kind"], string> = {
  add: "+",
  del: "−",
  context: " ",
  "no-newline": "",
};
const SPOKEN: Record<DiffLine["kind"], string> = {
  add: "Added: ",
  del: "Removed: ",
  context: "",
  "no-newline": "",
};
const NUMBER = "select-none pr-1.5 text-right text-muted-foreground/70";

function lineLabel(path: string, line: DiffLine) {
  return line.kind === "del"
    ? `removed line ${line.oldLine} of ${path}`
    : `line ${line.newLine} of ${path}`;
}

/** True when a comment was written on this line of this hunk. */
function commentMatches(comment: ReviewComment, hunk: DiffHunk, line: DiffLine) {
  if (comment.hunkHeader !== hunk.header) return false;
  return line.kind === "del"
    ? comment.removed && comment.line === line.oldLine
    : !comment.removed && comment.line === line.newLine;
}

function CommentEditor({
  label,
  onSubmit,
  onCancel,
}: {
  label: string;
  onSubmit: (body: string) => void;
  onCancel: () => void;
}) {
  const [body, setBody] = useState("");
  const submit = () => {
    if (body.trim()) onSubmit(body);
  };
  return (
    <div
      className="flex flex-col gap-1.5 border-y border-border-dim bg-background px-3 py-2 font-sans"
      data-testid="review-comment-editor"
    >
      <textarea
        aria-label={`Comment on ${label}`}
        placeholder="Tell the agent what to change here"
        autoFocus
        className="min-h-[56px] w-full resize-y rounded border border-border-dim bg-secondary px-2 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            submit();
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
          }
        }}
      />
      <div className="flex items-center gap-1">
        <button type="button" className={PRIMARY} disabled={!body.trim()} onClick={submit}>
          Add comment
        </button>
        <button type="button" className={QUIET} onClick={onCancel}>
          Cancel
        </button>
        <span className="ml-auto text-[11px] text-muted-foreground">
          Comments are sent to the agent together.
        </span>
      </div>
    </div>
  );
}

function CommentList({
  comments,
  onRemove,
}: {
  comments: ReviewComment[];
  onRemove: (id: string) => void;
}) {
  if (comments.length === 0) return null;
  return (
    <ul className="border-y border-border-dim bg-muted/30 px-3 py-1 font-sans text-xs">
      {comments.map((comment) => (
        <li key={comment.id} className="flex items-start gap-2 py-1" data-testid="review-comment">
          <span className="min-w-0 flex-1 whitespace-pre-wrap">{comment.body}</span>
          <button
            type="button"
            className={QUIET}
            aria-label={`Remove comment: ${comment.body.slice(0, 40)}`}
            onClick={() => onRemove(comment.id)}
          >
            Remove
          </button>
        </li>
      ))}
    </ul>
  );
}

function Cell({
  path,
  line,
  onComment,
}: {
  path: string;
  line: DiffLine | null;
  onComment: () => void;
}) {
  if (!line) return <span className="col-span-2 bg-muted/20" aria-hidden="true" />;
  return (
    <>
      <button
        type="button"
        aria-label={`Comment on ${lineLabel(path, line)}`}
        className="select-none text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100"
        onClick={onComment}
      >
        +
      </button>
      <span className={`whitespace-pre-wrap break-all pr-2 ${LINE_TONE[line.kind]}`}>
        <span aria-hidden="true">{MARKER[line.kind]}</span>
        <span className="sr-only">{SPOKEN[line.kind]}</span>
        {line.text}
      </span>
    </>
  );
}

type HunkProps = {
  path: string;
  hunk: DiffHunk;
  hunkIndex: number;
  hunkCount: number;
  layout: ReviewLayout;
  revertible: boolean;
  disabled: boolean;
  kept: boolean;
  comments: ReviewComment[];
  onKeep: () => void;
  onRevert: () => void;
  onAddComment: (lineIndex: number, body: string) => void;
  onRemoveComment: (id: string) => void;
};

/** One hunk with Keep / Revert hunk actions and per-line comments. */
export function ReviewHunk(props: HunkProps) {
  const { path, hunk, hunkIndex, hunkCount, layout, comments } = props;
  const [editing, setEditing] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);

  const attachments = (lineIndexes: number[]): ReactNode => {
    const lines = lineIndexes
      .map((index) => ({ index, line: hunk.lines[index] }))
      .filter((entry): entry is { index: number; line: DiffLine } => Boolean(entry.line));
    const editingHere = lines.find((entry) => entry.index === editing);
    const here = comments.filter((comment) =>
      lines.some((entry) => commentMatches(comment, hunk, entry.line))
    );
    return (
      <>
        <CommentList comments={here} onRemove={props.onRemoveComment} />
        {editingHere ? (
          <CommentEditor
            label={lineLabel(path, editingHere.line)}
            onCancel={() => setEditing(null)}
            onSubmit={(body) => {
              props.onAddComment(editingHere.index, body);
              setEditing(null);
            }}
          />
        ) : null}
      </>
    );
  };

  const unified = hunk.lines.map((line, index) => (
    <div key={index}>
      <div
        className={`group grid grid-cols-[2.75rem_2.75rem_1.5rem_minmax(0,1fr)] ${LINE_TONE[line.kind]}`}
        data-line-kind={line.kind}
      >
        <span className={NUMBER}>{line.oldLine ?? ""}</span>
        <span className={NUMBER}>{line.newLine ?? ""}</span>
        {line.kind === "no-newline" ? (
          <span className="col-span-2 italic">{line.text.replace(/^\\ /, "")}</span>
        ) : (
          <Cell path={path} line={line} onComment={() => setEditing(index)} />
        )}
      </div>
      {line.kind === "no-newline" ? null : attachments([index])}
    </div>
  ));

  const split = splitRows(hunk).map((row) => {
    const key = `${row.left?.index ?? "x"}:${row.right?.index ?? "x"}`;
    const same = row.left?.index === row.right?.index;
    return (
      <div key={key}>
        <div className="group grid grid-cols-[2.75rem_1.5rem_minmax(0,1fr)_2.75rem_1.5rem_minmax(0,1fr)]">
          <span className={NUMBER}>{row.left?.oldLine ?? ""}</span>
          <Cell path={path} line={row.left} onComment={() => row.left && setEditing(row.left.index)} />
          <span className={`${NUMBER} border-l border-border-dim`}>{row.right?.newLine ?? ""}</span>
          {same ? (
            <span className="col-span-2 whitespace-pre-wrap break-all pr-2" aria-hidden="true">
              {" "}
              {row.right?.text}
            </span>
          ) : (
            <Cell path={path} line={row.right} onComment={() => row.right && setEditing(row.right.index)} />
          )}
        </div>
        {attachments(
          same
            ? [row.left?.index ?? -1]
            : [row.left?.index ?? -1, row.right?.index ?? -1]
        )}
      </div>
    );
  });

  return (
    <section
      data-hunk-index={hunkIndex}
      tabIndex={-1}
      aria-label={`Hunk ${hunkIndex + 1} of ${hunkCount}, ${hunk.header}`}
      className="scroll-mt-2 border-b border-border-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <div className="flex flex-wrap items-center gap-2 bg-muted/40 px-2 py-1 font-mono text-[11px] text-muted-foreground">
        <span>{hunk.header}</span>
        {hunk.section ? <span className="min-w-0 flex-1 truncate">{hunk.section}</span> : <span className="flex-1" />}
        <span className="flex items-center gap-1 font-sans">
          <button
            type="button"
            className={QUIET}
            aria-pressed={props.kept}
            aria-label={`Keep hunk ${hunk.header}`}
            onClick={props.onKeep}
          >
            {props.kept ? "Kept" : "Keep"}
          </button>
          {props.revertible ? (
            confirming ? (
              <>
                <button
                  type="button"
                  className={DANGER}
                  data-testid="review-hunk-revert-confirm"
                  disabled={props.disabled}
                  onClick={() => {
                    setConfirming(false);
                    props.onRevert();
                  }}
                >
                  Revert hunk?
                </button>
                <button type="button" className={QUIET} onClick={() => setConfirming(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                className={QUIET}
                data-testid="review-hunk-revert"
                aria-label={`Revert hunk ${hunk.header} in ${path}`}
                disabled={props.disabled}
                onClick={() => setConfirming(true)}
              >
                Revert hunk
              </button>
            )
          ) : null}
        </span>
      </div>
      <div className="font-mono text-[11px] leading-5">{layout === "split" ? split : unified}</div>
    </section>
  );
}
