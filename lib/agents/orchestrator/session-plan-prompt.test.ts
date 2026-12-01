import { describe, expect, it } from "vitest";
import type { SessionPlan } from "@/lib/control/session-plan";
import { buildOrchestratorSystemPrompt } from "./system-prompt";

function plan(overrides: Partial<SessionPlan> = {}): SessionPlan {
  return {
    title: "Ship onboarding",
    steps: [
      { id: "a", text: "Read the flow", state: "done" },
      { id: "b", text: "Edit the page", state: "pending" },
    ],
    editedBy: "agent",
    updatedAt: "2026-12-01T10:00:00.000Z",
    approvedAt: null,
    ...overrides,
  };
}

describe("session plan prompt", () => {
  it("should show the operator-edited plan as the plan to follow", () => {
    const prompt = buildOrchestratorSystemPrompt({
      controlMode: "run",
      sessionPlan: plan({ editedBy: "operator" }),
    });
    expect(prompt).toContain("<session-plan>");
    expect(prompt).toContain("operator-edited plan");
    expect(prompt).toContain("1. [done] Read the flow (id: a)");
    expect(prompt).toContain("2. [pending] Edit the page (id: b)");
  });

  it("should ask the agent to keep its own saved plan current", () => {
    const prompt = buildOrchestratorSystemPrompt({ sessionPlan: plan() });
    expect(prompt).toContain("Your saved plan for this session");
    expect(prompt).not.toContain("operator-edited plan");
    expect(prompt).toContain("plan_mission");
  });

  it("should omit the block when no plan is saved", () => {
    expect(buildOrchestratorSystemPrompt({})).not.toContain("<session-plan>");
  });

  it("should tell Plan mode to save steps and wait for approval", () => {
    const prompt = buildOrchestratorSystemPrompt({ controlMode: "plan" });
    expect(prompt).toContain("Plan mode");
    expect(prompt).toContain("plan_mission");
    expect(prompt).toContain("Approve plan and build");
    expect(prompt).toContain("read-only");
  });
});
