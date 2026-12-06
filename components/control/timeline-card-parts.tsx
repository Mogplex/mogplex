"use client";

import { MogplexMark } from "@/components/brand/mogplex-mark";
import { useUser } from "@/hooks/use-user";
import type { PlanStep, TimelineEvent } from "@/lib/control/types";

/** Timeline labels arrive in capitals (`YOU`, `STEP 3`); the board sets them in sentence case. */
export function displayLabel(event: TimelineEvent): string {
  if (event.kind === "approval" && !event.resolved) return "Approval needed";
  const { label } = event;
  return label === label.toUpperCase()
    ? label.charAt(0) + label.slice(1).toLowerCase()
    : label;
}

/** "now" reads as "just now" on a pending approval; other live events show no time. */
export function displayTime(event: TimelineEvent): string | null {
  if (event.time !== "now") return event.time;
  return event.kind === "approval" && !event.resolved ? "just now" : null;
}

/** 24px message avatar: the operator's initials, or the Mogplex mark. */
export function MessageAvatar({ kind }: { kind: "user" | "assistant" }) {
  const { user } = useUser();
  if (kind === "assistant")
    return (
      <span className="control-avatar control-avatar--brand">
        <MogplexMark tight aria-hidden="true" />
      </span>
    );
  const source = user?.github_username || user?.email || "";
  return (
    <span className="control-avatar" aria-hidden="true">
      {source.slice(0, 2).toUpperCase() || "ME"}
    </span>
  );
}

type StepMark = "done" | "run" | "pending" | "skip";

const STEP_MARK: Record<string, StepMark> = {
  done: "done",
  "in progress": "run",
  running: "run",
  pending: "pending",
  skipped: "skip",
};

/** A plan step's state as the board draws it: a round mark and a word. */
export function PlanStepState({ state }: { state: PlanStep["state"] }) {
  const mark = STEP_MARK[state.toLowerCase()] ?? "pending";
  const label = state.charAt(0) + state.slice(1).toLowerCase();
  return (
    <span className="control-plan-state" data-step-state={mark}>
      <svg viewBox="0 0 14 14" aria-hidden="true" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="7" cy="7" r="5.5" strokeDasharray={mark === "pending" ? "2.2 2.1" : undefined} />
        {mark === "done" ? <path d="M4.75 7.1l1.6 1.6 3-3.2" /> : null}
        {mark === "run" ? <path d="M7 3.75a3.25 3.25 0 0 1 0 6.5z" fill="currentColor" stroke="none" /> : null}
        {mark === "skip" ? <path d="M4.75 7h4.5" /> : null}
      </svg>
      {label}
    </span>
  );
}

/** "4 steps · 2 done" */
export function planMeta(steps: PlanStep[]): string {
  const done = steps.filter((step) => step.state.toLowerCase() === "done").length;
  const count = `${steps.length} ${steps.length === 1 ? "step" : "steps"}`;
  return done ? `${count} · ${done} done` : count;
}
