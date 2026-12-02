import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import {
  addPlanStep,
  applyAgentPlan,
  applyOperatorSteps,
  approveSessionPlan,
  formatModeChipLabel,
  movePlanStep,
  parseNewSessionMode,
  parseSessionPlan,
  planProgress,
  removePlanStep,
  resolveDisplayedPlan,
  updatePlanStepText,
  type SessionPlan,
} from "./session-plan";

const NOW = "2026-12-01T10:00:00.000Z";
const LATER = "2026-12-01T11:00:00.000Z";

function sequentialIds() {
  let next = 0;
  return () => `step-${++next}`;
}

function buildPlan(overrides: Partial<SessionPlan> = {}): SessionPlan {
  return {
    title: "Ship onboarding",
    steps: [
      { id: "a", text: "Read the flow", state: "done" },
      { id: "b", text: "Edit the page", state: "in_progress" },
      { id: "c", text: "Run tests", state: "pending" },
    ],
    editedBy: "agent",
    updatedAt: NOW,
    approvedAt: null,
    ...overrides,
  };
}

const PLAN_INPUT = { objective: "Ship onboarding" };

function planToolMessage(output: unknown, input: unknown): UIMessage {
  return {
    id: "assistant-1",
    role: "assistant",
    parts: [
      {
        type: "dynamic-tool",
        toolName: "plan_mission",
        toolCallId: "call-1",
        state: "output-available",
        input,
        output,
      },
    ],
  };
}

describe("parseSessionPlan", () => {
  it("should return a typed plan when the stored value is valid", () => {
    expect(parseSessionPlan(buildPlan())).toEqual(buildPlan());
  });

  it("should reject unknown step states and missing steps", () => {
    expect(
      parseSessionPlan({
        ...buildPlan(),
        steps: [{ id: "a", text: "x", state: "started" }],
      })
    ).toBeNull();
    expect(parseSessionPlan({ title: "x" })).toBeNull();
    expect(parseSessionPlan(null)).toBeNull();
    expect(parseSessionPlan("plan")).toBeNull();
  });
});

describe("applyAgentPlan", () => {
  it("should create a pending plan with generated ids when none exists", () => {
    const result = applyAgentPlan(
      null,
      { title: "Ship", steps: [{ text: " Read " }, { text: "Edit" }] },
      NOW,
      sequentialIds()
    );
    expect(result.change).toBe("steps");
    expect(result.plan).toEqual({
      title: "Ship",
      steps: [
        { id: "step-1", text: "Read", state: "pending" },
        { id: "step-2", text: "Edit", state: "pending" },
      ],
      editedBy: "agent",
      updatedAt: NOW,
      approvedAt: null,
    });
  });

  it("should report a state-only update and keep the approval", () => {
    const previous = buildPlan({ approvedAt: NOW, editedBy: "operator" });
    const result = applyAgentPlan(
      previous,
      {
        title: "Ship onboarding",
        steps: [
          { id: "a", text: "Read the flow", state: "done" },
          { id: "b", text: "Edit the page", state: "done" },
          { id: "c", text: "Run tests", state: "in_progress" },
        ],
      },
      LATER,
      sequentialIds()
    );
    expect(result.change).toBe("states");
    expect(result.plan.approvedAt).toBe(NOW);
    expect(result.plan.editedBy).toBe("operator");
    expect(planProgress(result.plan)).toEqual({ finished: 2, total: 3 });
  });

  it("should clear the approval when the agent rewrites the steps", () => {
    const result = applyAgentPlan(
      buildPlan({ approvedAt: NOW }),
      { title: "Ship onboarding", steps: [{ id: "a", text: "Different" }] },
      LATER,
      sequentialIds()
    );
    expect(result.change).toBe("steps");
    expect(result.plan.approvedAt).toBeNull();
    expect(result.plan.editedBy).toBe("agent");
  });

  it("should replace duplicate step ids so each step stays addressable", () => {
    const result = applyAgentPlan(
      null,
      {
        title: "Ship",
        steps: [
          { id: "x", text: "One" },
          { id: "x", text: "Two" },
        ],
      },
      NOW,
      sequentialIds()
    );
    expect(result.plan.steps.map((step) => step.id)).toEqual(["x", "step-1"]);
  });
});

describe("operator edits", () => {
  it("should reorder, edit, add, and remove steps without touching others", () => {
    const steps = buildPlan().steps;
    expect(movePlanStep(steps, 2, -1).map((step) => step.id)).toEqual([
      "a",
      "c",
      "b",
    ]);
    expect(movePlanStep(steps, 0, -1)).toBe(steps);
    expect(movePlanStep(steps, 2, 1)).toBe(steps);
    expect(updatePlanStepText(steps, "b", "Edit the hero")[1]).toEqual({
      id: "b",
      text: "Edit the hero",
      state: "in_progress",
    });
    expect(addPlanStep(steps, "d", "Write docs").at(-1)).toEqual({
      id: "d",
      text: "Write docs",
      state: "pending",
    });
    expect(removePlanStep(steps, "a").map((step) => step.id)).toEqual([
      "b",
      "c",
    ]);
  });

  it("should mark the saved plan as operator-edited and drop the approval", () => {
    const plan = applyOperatorSteps(
      buildPlan({ approvedAt: NOW }),
      [{ id: "c", text: "Run tests first", state: "pending" }],
      LATER,
      sequentialIds()
    );
    expect(plan).toEqual({
      title: "Ship onboarding",
      steps: [{ id: "c", text: "Run tests first", state: "pending" }],
      editedBy: "operator",
      updatedAt: LATER,
      approvedAt: null,
    });
  });

  it("should record the approval time", () => {
    expect(approveSessionPlan(buildPlan(), LATER).approvedAt).toBe(LATER);
  });
});

describe("resolveDisplayedPlan", () => {
  it("should prefer the newer agent update streamed in the transcript", () => {
    const streamed = buildPlan({
      updatedAt: LATER,
      steps: [{ id: "a", text: "Read the flow", state: "done" }],
    });
    const plan = resolveDisplayedPlan(buildPlan(), [
      planToolMessage({ status: "ok", plan: streamed }, PLAN_INPUT),
    ]);
    expect(plan).toEqual(streamed);
  });

  it("should keep a newer operator edit over an older streamed plan", () => {
    const stored = buildPlan({ editedBy: "operator", updatedAt: LATER });
    const plan = resolveDisplayedPlan(stored, [
      planToolMessage({ status: "ok", plan: buildPlan() }, PLAN_INPUT),
    ]);
    expect(plan).toEqual(stored);
  });

  it("should fall back to the tasks of a delegation plan saved before step plans", () => {
    const plan = resolveDisplayedPlan(null, [
      planToolMessage(
        { success: true },
        {
          title: "Refresh welcome",
          tasks: [{ slug: "welcome", title: "Update welcome copy" }],
        }
      ),
    ]);
    expect(plan?.title).toBe("Refresh welcome");
    expect(plan?.steps).toEqual([
      { id: "welcome", text: "Update welcome copy", state: "pending" },
    ]);
  });

  it("should ignore failed plan calls", () => {
    expect(
      resolveDisplayedPlan(null, [
        planToolMessage(
          { status: "error", error: "Mission not found." },
          PLAN_INPUT
        ),
      ])
    ).toBeNull();
  });
});

describe("formatModeChipLabel", () => {
  it("should show the mode alone without a plan and with progress once one exists", () => {
    expect(formatModeChipLabel("run", null)).toBe("Build");
    expect(formatModeChipLabel("plan", null)).toBe("Plan");
    expect(formatModeChipLabel("run", buildPlan())).toBe("Build · 1/3");
  });
});

describe("parseNewSessionMode", () => {
  it("should accept a known mode or none when a session is created", () => {
    expect(parseNewSessionMode(undefined)).toEqual({ ok: true, value: null });
    expect(parseNewSessionMode(null)).toEqual({ ok: true, value: null });
    expect(parseNewSessionMode("plan")).toEqual({ ok: true, value: "plan" });
    expect(parseNewSessionMode("run")).toEqual({ ok: true, value: "run" });
  });

  it("should refuse an unknown mode", () => {
    expect(parseNewSessionMode("build")).toEqual({ ok: false });
    expect(parseNewSessionMode(1)).toEqual({ ok: false });
  });
});
