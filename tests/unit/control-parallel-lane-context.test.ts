import assert from "node:assert/strict";
import test from "node:test";
import { resolveControlPromptWorktrees } from "../../lib/control/chat/context";
import { buildControlPromptContext } from "../../lib/control/chat/prompt-context";
import { buildOrchestratorSystemPrompt } from "../../lib/agents/orchestrator/system-prompt";
import type { ControlChatRequestBody } from "../../lib/control/chat/types";
import type { OrchestrationWorktreeDTO } from "../../lib/worktrees/types";

const body = { messages: [], conversationId: "session-2", repoId: "repo-1" };
const WORKTREE_ID = "0b6f2d4e-1c3a-4e5f-8a9b-1c2d3e4f5a6b";

function session(parallelGroupId: string | null) {
  return async () => ({
    user_id: "user-1",
    repo_id: "repo-1",
    orchestration_run_id: "run-1",
    parallel_group_id: parallelGroupId,
  });
}

function worktreeRow(): OrchestrationWorktreeDTO {
  return {
    id: WORKTREE_ID,
    user_id: "user-1",
    run_id: "run-1",
    task_id: "task-1",
    repo_id: "repo-1",
    sandbox_id: "sandbox-1",
    agent_id: null,
    branch_name: "mogplex/lane-2",
    base_branch: "main",
    checkout_path: `/repo/.worktrees/${WORKTREE_ID}`,
    status: "active",
    latest_commit_sha: null,
    error: null,
    metadata: {},
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    archived_at: null,
    pruned_at: null,
  };
}

async function lanePrompt(
  worktrees: OrchestrationWorktreeDTO[],
  mode: ControlChatRequestBody["mode"]
) {
  const worktreeContext = await resolveControlPromptWorktrees("user-1", body, {
    loadSession: session("group-1"),
    listWorktrees: async () => worktrees,
    loadParallelLane: async () => ({ index: 2, count: 3 }),
  });
  const context = buildControlPromptContext({
    body: { ...body, repoFullName: "acme/widgets", mode },
    missionId: "session-2",
    infrastructureDiagnosticScope: {} as never,
    sandboxContext: { selectionRequired: false, sandboxes: [] } as never,
    worktreeContext,
    knowledge: { memoryContext: null, skills: { invoked: [], available: [] } },
  });
  return buildOrchestratorSystemPrompt(context);
}

test("a lane's first run turn is told to create its own worktree", async () => {
  const prompt = await lanePrompt([], "run");
  assert.match(prompt, /<parallel-lane>/);
  assert.match(prompt, /lane 2 of 3/);
  assert.match(prompt, /call spawn_worktree for that task/);
});

test("a lane that has its worktree gets a one-line reminder, not a second plan", async () => {
  const prompt = await lanePrompt([worktreeRow()], "run");
  const block = /<parallel-lane>\n(.*)\n<\/parallel-lane>/.exec(prompt);
  assert.ok(block, "expected a one-line lane block");
  assert.match(
    block[1],
    /Work only in this lane's worktree on branch mogplex\/lane-2/
  );
  assert.match(block[1], new RegExp(`\\.worktrees/${WORKTREE_ID}/`));
  assert.doesNotMatch(prompt, /call spawn_worktree for that task/);
});

test("a plan-only lane turn is not told to override the editing default", async () => {
  const prompt = await lanePrompt([], "plan");
  assert.match(prompt, /lane 2 of 3/);
  assert.doesNotMatch(prompt, /call spawn_worktree for that task/);
});

test("an ordinary session never looks up or prompts for lanes", async () => {
  let looked = false;
  const result = await resolveControlPromptWorktrees("user-1", body, {
    loadSession: session(null),
    listWorktrees: async () => [],
    loadParallelLane: async () => {
      looked = true;
      return { index: 1, count: 2 };
    },
  });
  assert.equal(looked, false);
  assert.equal("parallelLane" in result, false);
  assert.doesNotMatch(
    buildOrchestratorSystemPrompt({ repoFullName: "acme/widgets" }),
    /<parallel-lane>/
  );
});

test("a failed lane lookup keeps the worktree context and drops only the lane block", async () => {
  const warnings: string[] = [];
  const result = await resolveControlPromptWorktrees("user-1", body, {
    loadSession: session("group-1"),
    listWorktrees: async () => [],
    loadParallelLane: async () => {
      throw new Error("timeout");
    },
    warn: (message) => warnings.push(message),
  });
  assert.equal(result.orchestrationRunId, "run-1");
  assert.equal(result.rejectionReason, null);
  assert.equal("parallelLane" in result, false);
  assert.deepEqual(warnings, ["[control] parallel lane context unavailable"]);
});
