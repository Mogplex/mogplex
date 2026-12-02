"use client";

import {
  CheckCircle,
  Circle,
  MinusCircle,
  NavArrowDown,
  NavArrowUp,
  Play,
  Trash,
} from "iconoir-react";
import {
  MAX_PLAN_STEP_TEXT_LENGTH,
  PLAN_STEP_STATE_LABELS,
  type PlanStepState,
  type SessionPlanStep,
} from "@/lib/control/session-plan";

const STATE_ICON: Record<PlanStepState, typeof Circle> = {
  pending: Circle,
  in_progress: Play,
  done: CheckCircle,
  skipped: MinusCircle,
};

const STATE_TONE: Record<PlanStepState, string> = {
  pending: "text-muted-foreground",
  in_progress: "text-accent-blue",
  done: "text-accent-green",
  skipped: "text-muted-foreground",
};

const ICON_BUTTON =
  "grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40";

function StepState({ state }: { state: PlanStepState }) {
  const Icon = STATE_ICON[state];
  return (
    <span
      className={`flex shrink-0 items-center gap-1 text-xs ${STATE_TONE[state]}`}
    >
      <Icon className="size-4" strokeWidth={1.8} aria-hidden="true" />
      {PLAN_STEP_STATE_LABELS[state]}
    </span>
  );
}

/** A read-only step: number, text, and its state as text and icon. */
export function PlanStepView({
  step,
  index,
}: {
  step: SessionPlanStep;
  index: number;
}) {
  return (
    <li className="flex items-start gap-3 py-2" data-step-state={step.state}>
      <span className="pt-0.5 font-mono text-xs text-muted-foreground">
        {index + 1}.
      </span>
      <p
        className={`min-w-0 flex-1 whitespace-pre-wrap break-words ${
          step.state === "skipped" ? "text-muted-foreground line-through" : ""
        }`}
      >
        {step.text}
      </p>
      <StepState state={step.state} />
    </li>
  );
}

/**
 * An editable step. Move buttons are the keyboard path for reordering;
 * dragging the row does the same for pointer users.
 */
export function PlanStepEditor({
  step,
  index,
  count,
  onText,
  onMove,
  onRemove,
  dragProps,
}: {
  step: SessionPlanStep;
  index: number;
  count: number;
  onText: (text: string) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  dragProps: React.LiHTMLAttributes<HTMLLIElement>;
}) {
  const position = index + 1;
  return (
    <li
      {...dragProps}
      draggable
      className="flex items-start gap-2 rounded-md py-1.5"
      data-step-state={step.state}
    >
      <span className="pt-2 font-mono text-xs text-muted-foreground">
        {position}.
      </span>
      <label className="sr-only" htmlFor={`plan-step-${step.id}`}>
        Step {position}
      </label>
      <textarea
        id={`plan-step-${step.id}`}
        value={step.text}
        maxLength={MAX_PLAN_STEP_TEXT_LENGTH}
        onChange={(event) => onText(event.target.value)}
        rows={1}
        className="min-h-9 min-w-0 flex-1 resize-none rounded-md border border-input bg-secondary px-3 py-2 text-sm outline-none [field-sizing:content] focus-visible:ring-[3px] focus-visible:ring-ring/50"
      />
      <div className="flex shrink-0 items-center">
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label={`Move step ${position} up`}
          disabled={index === 0}
          onClick={() => onMove(-1)}
        >
          <NavArrowUp className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label={`Move step ${position} down`}
          disabled={index === count - 1}
          onClick={() => onMove(1)}
        >
          <NavArrowDown className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label={`Remove step ${position}`}
          onClick={onRemove}
        >
          <Trash className="size-4" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
