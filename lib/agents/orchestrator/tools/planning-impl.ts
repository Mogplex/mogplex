import { createHash } from "node:crypto";
import { z } from "zod";
import type { Tool } from "ai";
import { createOrchestrationPlan } from "@/lib/orchestrations/plan-store";
import { getOrchestrationRunDetails } from "@/lib/orchestrations/store";
import { buildTaskBranch } from "@/lib/orchestrations/branches";
import {
  buildTaskSpecPath,
  findOwnedPathOverlaps,
} from "@/lib/orchestrations/validation";
import { startMogplexApiRun } from "@/lib/mogplex-api/runs";
import { countActiveRunsInSandbox } from "@/lib/mogplex-api/runs-db";
import {
  MAX_CONCURRENT_WORKERS_PER_SANDBOX,
  applyWorkerPromptPolicy,
  sandboxWorkerLimitMessage,
} from "@/lib/control/worker-policy";
import { bindWorktreeAgent, loadOwnedWorktree } from "@/lib/worktrees/store";
import { listAccessibleAgentRows } from "@/lib/agents/runtime/store";
import { PRECONFIGURED_AGENTS } from "@/lib/agents/templates";
import type { AgentRuntimeRow } from "@/lib/agents/runtime/types";
import { defineTool } from "../helpers";
import type { HarnessExecutionMode } from "@/lib/harness/claude-permissions";
import type { OrchestratorToolContext } from "../types";
import { saveAgentSessionPlan } from "@/lib/control/session-plan-store";
import {
  MAX_PLAN_STEP_TEXT_LENGTH,
  PLAN_STEP_STATES,
} from "@/lib/control/session-plan";

export const planMissionSchema = z.object({
  objective: z.string().min(1).describe("High-level objective for the mission"),
  constraints: z
    .array(z.string())
    .optional()
    .describe("Constraints or requirements for the plan"),
  context: z.string().optional().describe("Additional context for planning"),
  tasks: z
    .array(
      z.object({
        slug: z
          .string()
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
          .refine((slug) => slug !== "master", {
            message: '"master" is reserved for the mission spec',
          })
          .describe("Stable lowercase task slug"),
        title: z.string().min(1).max(500),
        prompt: z.string().min(1),
        harness: z.enum(["codex", "claude-code"]).default("codex"),
        ownedPaths: z.array(z.string()).min(1),
        blockedPaths: z.array(z.string()).optional(),
        dependsOn: z.array(z.string()).optional(),
        acceptanceCriteria: z.array(z.string()).optional(),
        validationCommands: z.array(z.string()).optional(),
      })
    )
    .min(1)
    .optional()
    .describe(
      "Concrete tasks that can each receive a worktree. Send only when delegating to workers."
    ),
  steps: z
    .array(
      z.object({
        id: z
          .string()
          .optional()
          .describe("Keep the id shown in <session-plan> for an existing step"),
        text: z.string().min(1).max(MAX_PLAN_STEP_TEXT_LENGTH),
        state: z.enum(PLAN_STEP_STATES).default("pending"),
      })
    )
    .min(1)
    .optional()
    .describe(
      "The session plan the operator reviews: the full ordered step list with each step's state. Resend it whenever a step starts, finishes, or is skipped."
    ),
});

export const spawnSubagentSchema = z.object({
  worktreeId: z.string().uuid().describe("Persisted worktree to use"),
  taskPrompt: z
    .string()
    .min(1)
    .describe(
      "Task instructions for this single worker. Never tell it to delegate or spawn other agents."
    ),
  agentType: z.enum(["codex", "claude-code"]).default("codex"),
  agentId: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Roster agent id or preset:<NAME> from list_agents. The worker loads that agent's system prompt, rules, and skills."
    ),
});

export const listAgentsSchema = z.object({});

type PlanMissionDeps = {
  getRunDetails: typeof getOrchestrationRunDetails;
  createPlan: typeof createOrchestrationPlan;
  saveSessionPlan: (
    input: Parameters<typeof saveAgentSessionPlan>[0]
  ) => ReturnType<typeof saveAgentSessionPlan>;
};

const defaultPlanMissionDeps: PlanMissionDeps = {
  getRunDetails: getOrchestrationRunDetails,
  createPlan: createOrchestrationPlan,
  saveSessionPlan: (input) => saveAgentSessionPlan(input),
};

/**
 * Workers have no approval channel, so the operator's Control preset decides
 * their sandbox. Codex keeps Git metadata read-only in workspace-write mode,
 * which makes commits (and therefore delivery) impossible; "Skip Permissions"
 * grants full access inside the already-isolated sandbox.
 */
export function resolveWorkerExecutionMode(
  ctx: Pick<OrchestratorToolContext, "controlPermissions">
): HarnessExecutionMode {
  return ctx.controlPermissions === "Skip Permissions" ? "YOLO" : "AUTO";
}

function missingRun() {
  return {
    status: "error" as const,
    error: "This Control session is not linked to an orchestration run.",
    reason: "mission_not_linked" as const,
  };
}

type PlanMissionInput = z.infer<typeof planMissionSchema>;
type MissionTask = NonNullable<PlanMissionInput["tasks"]>[number];

async function createMissionTasks(
  ctx: OrchestratorToolContext,
  deps: PlanMissionDeps,
  input: PlanMissionInput & { tasks: MissionTask[] }
) {
  if (!ctx.orchestrationRunId) return missingRun();
  try {
    const details = await deps.getRunDetails({
      runId: ctx.orchestrationRunId,
      userId: ctx.userId,
    });
    if (!details || details.run.repo_id !== ctx.repoId) {
      return { status: "error" as const, error: "Mission not found." };
    }
    const firstOrderIndex =
      Math.max(
        -1,
        ...details.specs
          .filter((spec) => spec.kind === "task")
          .map((spec) => spec.order_index ?? -1)
      ) + 1;

    const taskSlugs = new Set(input.tasks.map((task) => task.slug));
    if (taskSlugs.size !== input.tasks.length) {
      return {
        status: "error" as const,
        error: "Task slugs must be unique.",
      };
    }
    for (const task of input.tasks) {
      for (const dependency of task.dependsOn ?? []) {
        if (!taskSlugs.has(dependency)) {
          return {
            status: "error" as const,
            error: `Task ${task.slug} depends on unknown task ${dependency}.`,
          };
        }
      }
    }
    const overlaps = findOwnedPathOverlaps(
      input.tasks.map((task) => ({
        slug: task.slug,
        ownedPaths: task.ownedPaths,
        dependsOn: task.dependsOn,
      }))
    );
    if (overlaps.length > 0) {
      const overlap = overlaps[0];
      return {
        status: "error" as const,
        error: `Tasks ${overlap.leftSlug} and ${overlap.rightSlug} overlap at ${overlap.leftPath} and ${overlap.rightPath}. Add a dependency or split ownership.`,
      };
    }

    const tasks = await deps.createPlan({
      runId: details.run.id,
      userId: ctx.userId,
      objective: input.objective,
      context: input.context,
      constraints: input.constraints,
      tasks: input.tasks.map((taskInput, index) => ({
        orderIndex: firstOrderIndex + index,
        slug: taskInput.slug,
        title: taskInput.title,
        filePath: buildTaskSpecPath(
          details.run.slug,
          firstOrderIndex + index,
          taskInput.slug
        ),
        branchName: buildTaskBranch(details.run.slug, taskInput.slug),
        ownedPaths: taskInput.ownedPaths,
        blockedPaths: taskInput.blockedPaths ?? [],
        dependsOn: taskInput.dependsOn ?? [],
        acceptanceCriteria: taskInput.acceptanceCriteria ?? [],
        validationCommands: taskInput.validationCommands ?? [],
        prompt: taskInput.prompt,
        harness: taskInput.harness,
      })),
    });
    return { status: "ok" as const, reused: false, tasks };
  } catch (error) {
    return {
      status: "error" as const,
      error: error instanceof Error ? error.message : "Mission planning failed",
    };
  }
}

async function saveSessionSteps(
  ctx: OrchestratorToolContext,
  deps: PlanMissionDeps,
  input: PlanMissionInput & { steps: NonNullable<PlanMissionInput["steps"]> }
) {
  const sessionId = ctx.missionId ?? ctx.conversationId;
  if (!sessionId) {
    return {
      status: "error" as const,
      error: "This Control session has no saved plan to update.",
    };
  }
  try {
    const saved = await deps.saveSessionPlan({
      userId: ctx.userId,
      sessionId,
      title: input.objective,
      steps: input.steps,
    });
    if (!saved) {
      return {
        status: "error" as const,
        error: "The Control session was not found, so the plan was not saved.",
      };
    }
    return { plan: saved.plan, planChange: saved.change };
  } catch (error) {
    return {
      status: "error" as const,
      error: error instanceof Error ? error.message : "Plan could not be saved",
    };
  }
}

export function createPlanMissionTool(
  ctx: OrchestratorToolContext,
  overrides: Partial<PlanMissionDeps> = {}
): Tool {
  const deps = { ...defaultPlanMissionDeps, ...overrides };
  return defineTool({
    description:
      "Save the session plan and persist mission tasks. `steps` is the plan the operator reviews and edits in the Plan panel: send the full ordered list with each step's state (pending, in_progress, done, skipped), keep the ids shown in <session-plan>, and resend it whenever a step starts, finishes, or is skipped. Steps alone never create tasks or worktrees. `tasks` is only for delegating to workers. For a follow-up in an existing thread, send only the new tasks under new slugs: earlier tasks and their instructions are preserved automatically, and re-sending an existing slug with any difference fails the whole call. Call once per launch request after constructing the full input; tasks must be a JSON array of task objects, never a serialized string. Each returned task ID can be assigned its own worktree.",
    inputSchema: planMissionSchema,
    execute: async (input: PlanMissionInput) => {
      const { tasks, steps } = input;
      if (!tasks && !steps) {
        return {
          status: "error" as const,
          error:
            "Send steps to save the session plan, tasks to delegate work, or both.",
        };
      }
      const taskResult = tasks
        ? await createMissionTasks(ctx, deps, { ...input, tasks })
        : null;
      if (taskResult && taskResult.status !== "ok") return taskResult;
      if (!steps) return taskResult;
      const planResult = await saveSessionSteps(ctx, deps, { ...input, steps });
      if ("status" in planResult) return planResult;
      return { ...(taskResult ?? { status: "ok" as const }), ...planResult };
    },
  });
}

type SpawnSubagentDeps = {
  loadWorktree: typeof loadOwnedWorktree;
  startRun: typeof startMogplexApiRun;
  bindAgent: typeof bindWorktreeAgent;
  countActiveSandboxWorkers: typeof countActiveRunsInSandbox;
};

const defaultSpawnSubagentDeps: SpawnSubagentDeps = {
  loadWorktree: loadOwnedWorktree,
  startRun: startMogplexApiRun,
  bindAgent: bindWorktreeAgent,
  countActiveSandboxWorkers: countActiveRunsInSandbox,
};

export function createSpawnSubagentTool(
  ctx: OrchestratorToolContext,
  overrides: Partial<SpawnSubagentDeps> = {}
): Tool {
  const deps = { ...defaultSpawnSubagentDeps, ...overrides };
  return defineTool({
    description: `Launch a worker only after an active persisted worktree exists. The worker uses that worktree's exact sandbox and checkout path and does not create a sandbox, checkout, or branch. A sandbox runs at most ${MAX_CONCURRENT_WORKERS_PER_SANDBOX} workers at once; further launches fail until one finishes. Every worker runs alone: never tell it to delegate or spawn other agents.`,
    inputSchema: spawnSubagentSchema,
    execute: async ({
      worktreeId,
      taskPrompt,
      agentType,
      agentId,
    }: z.infer<typeof spawnSubagentSchema>) => {
      if (!ctx.orchestrationRunId || !ctx.repoId) return missingRun();
      try {
        const worktree = await deps.loadWorktree({
          worktreeId,
          userId: ctx.userId,
        });
        if (
          worktree?.run_id !== ctx.orchestrationRunId ||
          worktree?.repo_id !== ctx.repoId ||
          worktree?.status !== "active"
        ) {
          return {
            status: "error" as const,
            error: "Active mission worktree not found.",
            reason: "worktree_not_found" as const,
          };
        }
        // Replaying an already-launched worker for this worktree is not a new
        // process, so the worktree's own run never counts against the cap.
        const activeWorkers = await deps.countActiveSandboxWorkers({
          userId: ctx.userId,
          sandboxRecordId: worktree.sandbox_id,
          excludeWorktreeId: worktree.id,
        });
        if (activeWorkers >= MAX_CONCURRENT_WORKERS_PER_SANDBOX) {
          return {
            status: "error" as const,
            error: sandboxWorkerLimitMessage(activeWorkers),
            reason: "sandbox_worker_limit" as const,
          };
        }
        const promptHash = createHash("sha256")
          .update(taskPrompt)
          .digest("hex")
          .slice(0, 16);
        const result = await deps.startRun({
          user: {
            userId: ctx.userId,
            keyId: `control:${ctx.aiCallId ?? ctx.conversationId ?? "session"}`,
            scopes: ["runs:write"],
          },
          idempotencyKey: `control:${ctx.aiCallId ?? ctx.conversationId ?? "run"}:${worktree.id}:${promptHash}`,
          body: {
            repoId: ctx.repoId,
            prompt: applyWorkerPromptPolicy(taskPrompt),
            harness: agentType,
            ...(agentId ? { agentId } : {}),
            worktreeId: worktree.id,
            conversationId: ctx.conversationId,
            workspaceSessionId: ctx.workspaceSessionId,
            mode: resolveWorkerExecutionMode(ctx),
          },
          extraMetadata: {
            orchestrationRunId: ctx.orchestrationRunId,
            orchestrationTaskId: worktree.task_id,
            orchestrationWorktreeId: worktree.id,
          },
        });
        const boundWorktree = await deps.bindAgent({
          worktreeId: worktree.id,
          userId: ctx.userId,
          agentId: result.run.aiCallId,
        });
        return {
          status: "ok" as const,
          replayed: result.replayed,
          run: result.run,
          worktree: boundWorktree,
        };
      } catch (error) {
        return {
          status: "error" as const,
          error:
            error instanceof Error ? error.message : "Subagent launch failed",
          reason: "operation_failed" as const,
        };
      }
    },
  });
}

type ListAgentsDeps = {
  listAgents: (
    userId: string
  ) => Promise<Array<AgentRuntimeRow & { description: string | null }>>;
};

const defaultListAgentsDeps: ListAgentsDeps = {
  listAgents: (userId) =>
    listAccessibleAgentRows({
      userId,
      select:
        "id, user_id, team_id, name, slug, model, system_prompt, description",
    }),
};

/**
 * Roster agents the coordinator can hand to spawn_subagent. Presets come from
 * the template catalog and need no storage; shared rows carry their team id.
 */
export function createListAgentsTool(
  ctx: OrchestratorToolContext,
  overrides: Partial<ListAgentsDeps> = {}
): Tool {
  const deps = { ...defaultListAgentsDeps, ...overrides };
  return defineTool({
    description:
      "List roster agents the operator can run as: their own, ones shared with their teams, and built-in presets. Pass an id to spawn_subagent as agentId when the operator names an agent or one clearly fits the task.",
    inputSchema: listAgentsSchema,
    execute: async () => {
      const rows = await deps.listAgents(ctx.userId);
      const roster = rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description,
        shared: row.team_id !== null,
        owned: row.user_id === ctx.userId,
        preset: false,
      }));
      const presets = PRECONFIGURED_AGENTS.map((template) => ({
        id: `preset:${template.name}`,
        name: template.name,
        slug: null,
        description: template.description ?? null,
        shared: false,
        owned: false,
        preset: true,
      }));
      return { status: "ok" as const, agents: [...roster, ...presets] };
    },
  });
}
