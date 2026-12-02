import type { PaneType, PreviewPaneTab } from "@/hooks/use-split-panes";
import type { Repo } from "@/lib/types";
import { buildRepoWorkspaceHref } from "@/lib/legacy-workspace";

type RouterLike = {
  push: (href: string) => void;
};

type WorkspaceSessionOpener = (
  repo: Repo,
  options?: {
    previewTab?: PreviewPaneTab;
    focusPaneType?: PaneType;
    sandboxId?: string | null;
  }
) => string;

export function navigateToSandboxHealth(input: {
  scope: string;
  repoId?: string | null;
  sandboxRecordId?: string | null;
  repos: Repo[];
  openWorkspaceSession: WorkspaceSessionOpener;
  router: RouterLike;
  /** `MOGPLEX_LEGACY_WORKSPACE`, from `useLegacyWorkspaceEnabled()`. */
  legacyWorkspace: boolean;
}) {
  if (!input.repoId) return false;

  const repo = input.repos.find((candidate) => candidate.id === input.repoId);
  if (!repo) return false;

  // Only the legacy workspace reads this client-side session; Command Center
  // takes the sandbox and health view from the URL instead.
  if (input.legacyWorkspace) {
    input.openWorkspaceSession(repo, {
      previewTab: "health",
      focusPaneType: "preview",
      ...(input.sandboxRecordId ? { sandboxId: input.sandboxRecordId } : {}),
    });
  }
  input.router.push(
    buildRepoWorkspaceHref(
      input.scope,
      { repoId: repo.id, sandboxId: input.sandboxRecordId, health: true },
      input.legacyWorkspace
    )
  );
  return true;
}
