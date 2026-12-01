import { resolveSandboxUiState } from "@/lib/sandbox/ui-state";
import {
  resolveLaunchAwareSandbox,
  sandboxRuntimeFromUiState,
  type SandboxRuntimeState,
} from "@/lib/status-bar";
import type { SandboxStore } from "./sandbox-store-types";
import type { Session } from "./session-types";

export type WorkspaceSandboxLookup = Pick<
  SandboxStore,
  "getSandboxForRepo" | "isCreating" | "hasCreatingForRepo" | "getLaunchError"
>;

export type WorkspaceStatus = {
  repoFullName: string | null;
  branch: string | null;
  taskSandbox: SandboxRuntimeState | null;
};

type WorkspaceSession = Pick<
  Session,
  "activeRepo" | "activeSandboxId" | "pendingSandboxBranch"
>;

/**
 * Resolves the repository workspace's sandbox the way WorkspaceShell does:
 * by the session's sandbox id, else its pending launch branch, and reports
 * launches in flight or failed before a record exists. Returns primitives so
 * a shallow-compared store selector stays stable.
 */
export function selectWorkspaceStatus(
  store: WorkspaceSandboxLookup,
  session: WorkspaceSession | undefined
): WorkspaceStatus {
  const repo = session?.activeRepo ?? null;
  if (!repo) return { repoFullName: null, branch: null, taskSandbox: null };
  const sandboxId = session?.activeSandboxId ?? null;
  const pendingBranch = session?.pendingSandboxBranch ?? null;
  const record = store.getSandboxForRepo(repo.id, {
    sandboxId,
    workingBranch: pendingBranch,
  });
  const scope = sandboxId
    ? { sandboxId }
    : pendingBranch
      ? { workingBranch: pendingBranch }
      : undefined;
  const creating = scope
    ? store.isCreating(repo.id, scope)
    : store.hasCreatingForRepo(repo.id);
  return {
    repoFullName: repo.full_name,
    branch:
      record?.working_branch ?? pendingBranch ?? repo.default_branch ?? null,
    taskSandbox: resolveLaunchAwareSandbox({
      record: record
        ? sandboxRuntimeFromUiState(
            resolveSandboxUiState({ session: null, record })
          )
        : null,
      creating,
      launchFailed: Boolean(store.getLaunchError(repo.id, scope)),
    }),
  };
}
