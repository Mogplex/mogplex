import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/**
 * Board status glyphs: a 14px circle with a mark inside. `done` is a check
 * (ok), `warn` an exclamation (warn), `fail` a cross (bad), `run` a half
 * fill (info), `paused` two bars, `queued` a dashed ring and `draft` a
 * dotted ring for unsaved work.
 */
export type StatusIconState =
  | "done"
  | "warn"
  | "fail"
  | "run"
  | "paused"
  | "queued"
  | "draft";

const TONE: Record<StatusIconState, string> = {
  done: "text-[var(--ok)]",
  warn: "text-[var(--warn)]",
  fail: "text-[var(--bad)]",
  run: "text-[var(--info)]",
  paused: "text-[var(--text-3)]",
  queued: "text-[var(--text-4)]",
  draft: "text-[var(--text-4)]",
};

function Mark({ state }: { state: StatusIconState }) {
  switch (state) {
    case "done":
      return <path d="M4.75 7.1l1.6 1.6 3-3.2" />;
    case "warn":
      return <path d="M7 4.25v3.25M7 9.75h.01" />;
    case "fail":
      return <path d="M5 5l4 4M9 5l-4 4" />;
    case "paused":
      return <path d="M5.75 5v4M8.25 5v4" />;
    case "run":
      return (
        <path d="M7 3.75a3.25 3.25 0 0 1 0 6.5z" fill="currentColor" stroke="none" />
      );
    default:
      return null;
  }
}

/**
 * 14px status icon (pass `className="size-3"` for the 12px chip size).
 * `label` is read by assistive technology; without it the icon is
 * decorative and the visible text beside it carries the state.
 */
export function StatusIcon({
  state,
  label,
  className,
  ...props
}: Omit<ComponentProps<"svg">, "children"> & {
  state: StatusIconState;
  label?: string;
}) {
  const ring =
    state === "queued" ? "2.2 2.1" : state === "draft" ? "1 2.2" : undefined;
  return (
    <svg
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-state={state}
      className={cn("size-3.5 flex-none", TONE[state], className)}
      {...props}
    >
      <circle cx="7" cy="7" r="5.5" strokeDasharray={ring} />
      <Mark state={state} />
    </svg>
  );
}
