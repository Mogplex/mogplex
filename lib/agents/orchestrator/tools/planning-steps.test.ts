import { describe, expect, it } from "vitest";
import {
  ctx,
  type ExecutableTool,
} from "../../../../tests/support/control-plan-fixtures";
import type { SessionPlan } from "@/lib/control/session-plan";
import { createPlanMissionTool, planMissionSchema } from "./planning-impl";

const SESSION_ID = "55555555-5555-4555-8555-555555555555";

function savedPlan(): SessionPlan {
  return {
    title: "Ship onboarding",
    steps: [{ id: "a", text: "Read the flow", state: "in_progress" }],
    editedBy: "agent",
    updatedAt: "2026-12-01T10:00:00.000Z",
    approvedAt: null,
  };
}

describe("plan_mission session plan steps", () => {
  it("should save steps for the session without needing a delegation run", async () => {
    const saves: unknown[] = [];
    const tool = createPlanMissionTool(
      { ...ctx, missionId: SESSION_ID, orchestrationRunId: null },
      {
        getRunDetails: async () => {
          throw new Error("steps alone must not load the mission run");
        },
        saveSessionPlan: async (input) => {
          saves.push(input);
          return { plan: savedPlan(), change: "states" };
        },
      }
    ) as unknown as ExecutableTool;

    const result = await tool.execute({
      objective: "Ship onboarding",
      steps: [{ id: "a", text: "Read the flow", state: "in_progress" }],
    });

    expect(result).toEqual({
      status: "ok",
      plan: savedPlan(),
      planChange: "states",
    });
    expect(saves).toEqual([
      {
        userId: "user-1",
        sessionId: SESSION_ID,
        title: "Ship onboarding",
        steps: [{ id: "a", text: "Read the flow", state: "in_progress" }],
      },
    ]);
  });

  it("should refuse a call with neither tasks nor steps", async () => {
    const tool = createPlanMissionTool(
      { ...ctx, missionId: SESSION_ID },
      {
        saveSessionPlan: async () => {
          throw new Error("must not save");
        },
      }
    ) as unknown as ExecutableTool;

    expect(await tool.execute({ objective: "Ship" })).toMatchObject({
      status: "error",
      error: expect.stringContaining("steps"),
    });
  });

  it("should report a missing session instead of claiming the plan was saved", async () => {
    const tool = createPlanMissionTool(
      { ...ctx, missionId: SESSION_ID },
      { saveSessionPlan: async () => null }
    ) as unknown as ExecutableTool;

    expect(
      await tool.execute({ objective: "Ship", steps: [{ text: "Read" }] })
    ).toMatchObject({ status: "error" });
  });

  it("should accept only the four step states", () => {
    expect(
      planMissionSchema.safeParse({
        objective: "Ship",
        steps: [{ text: "Read", state: "started" }],
      }).success
    ).toBe(false);
    expect(
      planMissionSchema.safeParse({
        objective: "Ship",
        steps: [{ text: "Read", state: "skipped" }],
      }).success
    ).toBe(true);
  });
});
