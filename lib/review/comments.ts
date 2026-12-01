/**
 * Review comments on diff lines, composed into one chat message for the
 * agent. Each comment names the file, line, and hunk, and quotes the
 * surrounding lines so the agent sees what the reviewer saw.
 */
import type { DiffHunk, DiffLine } from "./hunks";

export type ReviewComment = {
  id: string;
  path: string;
  /** Line in the current file, or in the original file for a removed line. */
  line: number;
  removed: boolean;
  hunkHeader: string;
  body: string;
  /** Nearby diff lines with their +, -, or space marker. */
  context: string[];
};

const PREFIX: Record<DiffLine["kind"], string> = {
  add: "+",
  del: "-",
  context: " ",
  "no-newline": "",
};

/** The diff lines around `index` in a hunk, marked as they appear in a patch. */
export function lineContext(
  hunk: DiffHunk,
  index: number,
  radius = 2
): string[] {
  return hunk.lines
    .slice(Math.max(0, index - radius), index + radius + 1)
    .filter((line) => line.kind !== "no-newline")
    .map((line) => `${PREFIX[line.kind]}${line.text}`);
}

/** Builds a comment anchored to `hunk.lines[index]`. */
export function buildReviewComment(input: {
  id: string;
  path: string;
  hunk: DiffHunk;
  index: number;
  body: string;
}): ReviewComment | null {
  const target = input.hunk.lines[input.index];
  const body = input.body.trim();
  if (!target || target.kind === "no-newline" || !body) return null;
  const removed = target.kind === "del";
  const line = (removed ? target.oldLine : target.newLine) ?? 0;
  return {
    id: input.id,
    path: input.path,
    line,
    removed,
    hunkHeader: input.hunk.header,
    body,
    context: lineContext(input.hunk, input.index),
  };
}

function fence(lines: string[]) {
  let longest = 2;
  for (const line of lines) {
    for (const run of line.matchAll(/`+/g)) {
      longest = Math.max(longest, run[0].length);
    }
  }
  const marker = "`".repeat(longest + 1);
  return `${marker}diff\n${lines.join("\n")}\n${marker}`;
}

export function formatReviewComment(comment: ReviewComment): string {
  const where = comment.removed
    ? `at removed line ${comment.line}`
    : `at line ${comment.line}`;
  const quote = comment.context.length > 0 ? `\n${fence(comment.context)}` : "";
  return `In ${comment.path} ${where} (${comment.hunkHeader}): ${comment.body}${quote}`;
}

/** One message carrying every pending comment, in the order they were written. */
export function composeReviewMessage(comments: ReviewComment[]): string {
  return comments.map(formatReviewComment).join("\n\n");
}
