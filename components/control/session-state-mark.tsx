import type { SessionQueueStatus } from "@/lib/control/session-types";

type Mark = "queued" | "draft" | "run" | "warn" | "done" | "fail";

/** The board's round 14px marks: one shape per state, colour only reinforces it. */
const MARK_OF: Record<SessionQueueStatus, Mark> = {
  queued: "queued",
  running: "run",
  needs_input: "warn",
  ready_for_review: "done",
  pr_open: "draft",
  merged: "done",
  failed: "fail",
  done: "done",
};

const COLOR: Record<Mark, string> = {
  queued: "var(--text-4)",
  draft: "var(--text-4)",
  run: "var(--info)",
  warn: "var(--warn)",
  done: "var(--ok)",
  fail: "var(--bad)",
};

/** A round status mark for a session state. */
export function SessionStateMark({ status }: { status: SessionQueueStatus }) {
  const mark = MARK_OF[status];
  return (
    <svg
      viewBox="0 0 14 14"
      aria-hidden="true"
      data-session-state={status}
      data-mark={mark}
      className="size-3.5 shrink-0"
      style={{ color: COLOR[mark] }}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle
        cx="7"
        cy="7"
        r="5.5"
        strokeDasharray={
          mark === "queued" ? "2.2 2.1" : mark === "draft" ? "1 2.2" : undefined
        }
      />
      {mark === "run" ? (
        <path d="M7 3.75a3.25 3.25 0 0 1 0 6.5z" fill="currentColor" stroke="none" />
      ) : null}
      {mark === "warn" ? <path d="M7 4.25v3.25M7 9.75h.01" /> : null}
      {mark === "done" ? <path d="M4.75 7.1l1.6 1.6 3-3.2" /> : null}
      {mark === "fail" ? <path d="M5 5l4 4M9 5l-4 4" /> : null}
    </svg>
  );
}
