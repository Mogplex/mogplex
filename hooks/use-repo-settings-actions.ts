"use client";

import { useCallback } from "react";
import type { KeyedMutator } from "swr";
import type { RepoIdentityUpdates } from "@/lib/projects/identity";
import type { Repo, SandboxRecord } from "@/lib/types";
import { useSandboxStore } from "@/hooks/use-sandbox";
import { useSessionsStore } from "@/hooks/use-sessions";
import { toast } from "@/hooks/use-toast";
import { getActiveTeamRequestHeaders } from "@/lib/active-team-request";
import { useActiveTeamId } from "@/hooks/use-active-team";
import { useSandboxLaunchActions } from "@/components/sandbox-launch-provider";
import {
  bindSessionToPendingSandboxBranch,
  ensureSessionSandboxBinding,
} from "@/hooks/session-retarget";

/**
 * Save and restart actions for a project's settings drawer. Saving patches
 * the repo and writes the result into the shared repos cache; restarting
 * saves first, then replaces the repo's sandbox on the same branch.
 */
export function useRepoSettingsActions(mutateRepos: KeyedMutator<Repo[]>) {
  const activeTeamId = useActiveTeamId();
  const getSandboxForRepo = useSandboxStore((state) => state.getSandboxForRepo);
  const launchSandbox = useSandboxStore((state) => state.launch);
  const stopSandbox = useSandboxStore((state) => state.stop);
  const { launchRepoSandbox } = useSandboxLaunchActions();

  const saveRepo = useCallback(
    /**
     * `identity` carries only the colour and icon fields the operator changed;
     * other saves (env vars, restart) leave them out, so a stale cached repo
     * can never write an old colour or icon back.
     */
    async (repo: Repo, identity: RepoIdentityUpdates = {}) => {
      const res = await fetch("/api/repos", {
        method: "PATCH",
        headers: getActiveTeamRequestHeaders(
          { "Content-Type": "application/json" },
          activeTeamId
        ),
        body: JSON.stringify({
          id: repo.id,
          runtime: repo.runtime,
          default_branch: repo.default_branch,
          vercel_team_id: repo.vercel_team_id,
          vercel_project_id: repo.vercel_project_id,
          sandbox_billing_target: repo.sandbox_billing_target,
          sandbox_billing_mode_override: repo.sandbox_billing_mode_override,
          env_sync_mode: repo.env_sync_mode,
          root_directory: repo.root_directory,
          install_command: repo.install_command,
          dev_command: repo.dev_command,
          dev_port: repo.dev_port,
          dev_port_auto: repo.dev_port_auto,
          sandbox_timeout_ms: repo.sandbox_timeout_ms,
          sandbox_env_vars: repo.sandbox_env_vars,
          ...identity,
        }),
      });
      // A gateway error page is not JSON; fall back to a save message.
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(
          typeof data?.error === "string" && data.error
            ? data.error
            : "Failed to save project settings"
        );
      }
      await mutateRepos(
        (current) =>
          (current ?? []).map((item) => (item.id === data.id ? data : item)),
        { revalidate: false }
      );
      toast({
        variant: "success",
        title: "Settings saved",
        description: repo.full_name,
      });
    },
    [activeTeamId, mutateRepos]
  );

  const restartRepoSandbox = useCallback(
    async (repo: Repo, identity?: RepoIdentityUpdates) => {
      const sessionId = useSessionsStore.getState().activeSessionId;
      await saveRepo(repo, identity);
      const previousSandbox = getSandboxForRepo(repo.id);
      if (previousSandbox) await stopSandbox(previousSandbox.id);
      bindSessionToPendingSandboxBranch(
        sessionId,
        previousSandbox?.working_branch ?? null
      );

      let launched: SandboxRecord | null | undefined;
      if (previousSandbox) {
        launched = await launchSandbox(repo.id, {
          repoId: repo.id,
          baseBranch: previousSandbox.base_branch,
          workingBranch: previousSandbox.working_branch,
          createBranch: false,
        });
      } else {
        await launchRepoSandbox(repo, {
          source: "project_settings",
          trigger: "settings_restart",
          intent: { kind: "start_fresh", interactive: false },
        });
        launched = useSandboxStore.getState().getSandboxForRepo(repo.id);
      }

      if (launched?.id) {
        ensureSessionSandboxBinding(
          sessionId,
          previousSandbox?.id ?? null,
          launched.id
        );
      }
    },
    [getSandboxForRepo, launchRepoSandbox, launchSandbox, saveRepo, stopSandbox]
  );

  return { saveRepo, restartRepoSandbox };
}
