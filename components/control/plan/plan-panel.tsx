"use client";

import { useMemo } from "react";
import type { UIMessage } from "ai";
import { CheckCircle, EditPencil, Plus } from "iconoir-react";
import { Button } from "@/components/ui/button";
import {
  planProgress,
  resolveDisplayedPlan,
  type SessionPlan,
} from "@/lib/control/session-plan";
import { PlanStepEditor, PlanStepView } from "./plan-step-row";
import type { ControlSessionPlanController } from "./use-control-session-plan";

function PlanSummary({
  plan,
  mode,
}: {
  plan: SessionPlan | null;
  mode: ControlSessionPlanController["mode"] | null;
}) {
  if (!plan || plan.steps.length === 0) {
    return (
      <p className="mt-1 text-muted-foreground">
        {mode === "plan"
          ? "No plan saved yet. In Plan mode the agent reads the repository and saves its plan here before it changes anything."
          : "No plan saved yet. Plans the agent saves for this session appear here."}
      </p>
    );
  }
  const { finished, total } = planProgress(plan);
  return (
    <p className="mt-1 text-muted-foreground">
      {finished} of {total} steps finished
      {plan.editedBy === "operator" ? " · Edited by you" : ""}
    </p>
  );
}

/**
 * The session plan: read-only for recorded runs, editable for a live session.
 * Edits save as the operator-edited plan the agent reads on its next turn.
 */
export function TaskPlan({
  messages,
  controller,
}: {
  messages: UIMessage[];
  controller?: ControlSessionPlanController;
}) {
  const recordedPlan = useMemo(
    () => (controller ? null : resolveDisplayedPlan(null, messages)),
    [controller, messages]
  );
  const plan = controller ? controller.plan : recordedPlan;
  const mode = controller?.mode ?? null;
  // A live session keeps its draft beside the controller, so the conversation
  // card can hold back Approve while edits are open. Recorded runs never edit.
  const editing = controller?.draft;
  const draft = editing?.draft;
  const canEdit = Boolean(controller?.editable) && !controller?.saving;
  const hasBlankStep = Boolean(draft?.some((step) => !step.text.trim()));

  const save = async () => {
    if (!controller || !draft) return;
    if (await controller.saveSteps(draft)) controller.draft.cancel();
  };

  return (
    <div className="space-y-4 p-5 text-sm" data-testid="control-plan-panel">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{plan?.title || "Plan"}</h2>
          <PlanSummary plan={plan} mode={mode} />
        </div>
        {controller && !draft ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canEdit}
            onClick={() => controller.draft.start(plan?.steps ?? [])}
          >
            <EditPencil aria-hidden="true" />
            {plan?.steps.length ? "Edit plan" : "Write a plan"}
          </Button>
        ) : null}
      </div>

      {controller?.status === "ready" && !controller.editable && !draft ? (
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>You can edit the plan when the agent is not working.</p>
          {controller.mode === "plan" && plan?.steps.length ? (
            <p>You can approve once the agent stops working.</p>
          ) : null}
        </div>
      ) : null}

      {draft && editing ? (
        <div className="space-y-3">
          <ol aria-label="Plan steps" className="space-y-1">
            {draft.map((step, index) => (
              <PlanStepEditor
                key={step.id}
                step={step}
                index={index}
                count={draft.length}
                onText={(text) => editing.setText(step.id, text)}
                onMove={(delta) => editing.move(index, delta)}
                onRemove={() => editing.remove(step.id)}
                dragProps={editing.dragProps(index)}
              />
            ))}
          </ol>
          <Button type="button" variant="ghost" size="sm" onClick={editing.add}>
            <Plus aria-hidden="true" />
            Add step
          </Button>
          <div className="flex flex-wrap gap-2 border-t border-border pt-3">
            <Button
              type="button"
              size="sm"
              disabled={!canEdit || hasBlankStep}
              aria-describedby={hasBlankStep ? "plan-blank-step" : undefined}
              onClick={() => void save()}
            >
              {controller?.saving ? "Saving…" : "Save plan"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={editing.cancel}
            >
              Cancel
            </Button>
          </div>
          {hasBlankStep ? (
            <p id="plan-blank-step" className="text-xs text-muted-foreground">
              Fill in or remove empty steps to save.
            </p>
          ) : null}
        </div>
      ) : (
        <ol aria-label="Plan steps" className="divide-y divide-border">
          {plan?.steps.map((step, index) => (
            <PlanStepView key={step.id} step={step} index={index} />
          ))}
        </ol>
      )}

      {plan?.approvedAt && !draft ? (
        <p className="flex items-center gap-1.5 text-xs text-accent-green">
          <CheckCircle className="size-4" aria-hidden="true" />
          Plan approved
        </p>
      ) : null}

      {controller?.canApprove ? (
        <div className="space-y-2 rounded-md border border-border bg-card p-3">
          <p className="text-muted-foreground">
            The agent will not change files until you approve this plan.
          </p>
          <Button type="button" onClick={() => void controller.approve()}>
            Approve plan and build
          </Button>
        </div>
      ) : null}

      {controller?.error ? (
        <p role="alert" className="text-xs text-accent-red">
          {controller.error}
        </p>
      ) : null}
    </div>
  );
}
