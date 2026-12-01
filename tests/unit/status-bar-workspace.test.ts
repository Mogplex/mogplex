import assert from "node:assert/strict";
import test from "node:test";
import type { Repo } from "@/lib/types";
import { selectWorkspaceStatus } from "../../hooks/status-bar-workspace";
import { buildSandboxStateKey } from "../../hooks/sandbox-state-keys";
import { rebuildSandboxIndexes } from "../../hooks/sandbox-store-helpers";
import {
  buildSandboxRecord,
  loadSandboxStore,
} from "./helpers/sandbox-launch-response-fixtures";

const repo = {
  id: "repo-1",
  full_name: "acme/widgets",
  default_branch: "main",
} as Repo;

async function freshStore() {
  const { useSandboxStore } = await loadSandboxStore();
  useSandboxStore.setState({
    ...rebuildSandboxIndexes({}),
    creating: new Set(),
    creatingCounts: {},
    errors: {},
  });
  return useSandboxStore;
}

test("workspace status reports no repository context without an active repo", async () => {
  const store = await freshStore();
  assert.deepEqual(selectWorkspaceStatus(store.getState(), undefined), {
    repoFullName: null,
    branch: null,
    taskSandbox: null,
  });
});

test("workspace status reads a pending-branch launch as starting before a record exists", async () => {
  const store = await freshStore();
  store.setState({
    creating: new Set([buildSandboxStateKey(repo.id, "feat/pending")]),
  });
  assert.deepEqual(
    selectWorkspaceStatus(store.getState(), {
      activeRepo: repo,
      activeSandboxId: null,
      pendingSandboxBranch: "feat/pending",
    }),
    {
      repoFullName: "acme/widgets",
      branch: "feat/pending",
      taskSandbox: "starting",
    }
  );
});

test("workspace status reads a failed launch as error", async () => {
  const store = await freshStore();
  store.setState({
    errors: {
      [buildSandboxStateKey(repo.id, "feat/pending")]: {
        message: "Install failed",
        code: "UNKNOWN",
      },
    },
  });
  assert.equal(
    selectWorkspaceStatus(store.getState(), {
      activeRepo: repo,
      activeSandboxId: null,
      pendingSandboxBranch: "feat/pending",
    }).taskSandbox,
    "error"
  );
});

function seedTwoBranches(store: Awaited<ReturnType<typeof freshStore>>) {
  // The repo's default pick is the running main sandbox; the session's own
  // branch has a sandbox that is pausing.
  const feature = buildSandboxRecord({
    id: "sandbox-feature",
    repo_id: repo.id,
    working_branch: "feat/pending",
    status: "pausing",
  });
  const main = buildSandboxRecord({
    id: "sandbox-main",
    repo_id: repo.id,
    working_branch: "main",
    status: "running",
    health_status: "running",
    preview_url: "https://preview.example.test",
  });
  store.setState(
    rebuildSandboxIndexes({ [feature.id]: feature, [main.id]: main })
  );
}

test("workspace status follows the session's pending branch, not the repo's default sandbox", async () => {
  const store = await freshStore();
  seedTwoBranches(store);
  assert.deepEqual(
    selectWorkspaceStatus(store.getState(), {
      activeRepo: repo,
      activeSandboxId: null,
      pendingSandboxBranch: "feat/pending",
    }),
    {
      repoFullName: "acme/widgets",
      branch: "feat/pending",
      taskSandbox: "paused",
    }
  );
  assert.deepEqual(
    selectWorkspaceStatus(store.getState(), {
      activeRepo: repo,
      activeSandboxId: "sandbox-main",
      pendingSandboxBranch: null,
    }),
    { repoFullName: "acme/widgets", branch: "main", taskSandbox: "running" }
  );
});

test("a launch on another branch does not mark the session's sandbox as starting", async () => {
  const store = await freshStore();
  seedTwoBranches(store);
  store.setState({
    creating: new Set([buildSandboxStateKey(repo.id, "feat/other")]),
  });
  assert.equal(
    selectWorkspaceStatus(store.getState(), {
      activeRepo: repo,
      activeSandboxId: "sandbox-main",
      pendingSandboxBranch: null,
    }).taskSandbox,
    "running"
  );
});
