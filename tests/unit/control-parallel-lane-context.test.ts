import assert from "node:assert/strict";
import test from "node:test";
import { resolveControlPromptWorktrees } from "../../lib/control/chat/context";
import { buildOrchestratorSystemPrompt } from "../../lib/agents/orchestrator/system-prompt";

const body = { messages: [], conversationId: "session-2", repoId: "repo-1" };

function session(parallelGroupId: string | null) {
  return async () => ({
    user_id: "user-1",
    repo_id: "repo-1",
    orchestration_run_id: "run-1",
    parallel_group_id: parallelGroupId,
  });
}

test("a parallel lane's prompt context carries its lane position", async () => {
  const lookups: unknown[] = [];
  const result = await resolveControlPromptWorktrees("user-1", body, {
    loadSession: session("group-1"),
    listWorktrees: async () => [],
    loadParallelLane: async (input) => {
      lookups.push(input);
      return { index: 2, count: 3 };
    },
  });
  assert.deepEqual(result.parallelLane, { index: 2, count: 3 });
  assert.deepEqual(lookups, [
    { userId: "user-1", sessionId: "session-2", groupId: "group-1" },
  ]);
  const prompt = buildOrchestratorSystemPrompt({
    repoFullName: "acme/widgets",
    parallelLane: result.parallelLane,
  });
  assert.match(prompt, /<parallel-lane>/);
  assert.match(prompt, /lane 2 of 3/);
  assert.match(prompt, /spawn_worktree/);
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
