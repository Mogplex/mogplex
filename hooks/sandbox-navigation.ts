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
}) {
  if (!input.repoId) return false;

  const repo = input.repos.find((candidate) => candidate.id === input.repoId);
  if (!repo) return false;

  input.openWorkspaceSession(repo, {
    previewTab: "health",
    focusPaneType: "preview",
    ...(input.sandboxRecordId ? { sandboxId: input.sandboxRecordId } : {}),
  });
  // The query lets the route hand the same intent to Command Center when the
  // legacy workspace is off; the workspace itself reads the session above.
  input.router.push(
    buildRepoWorkspaceHref(input.scope, {
      repoId: repo.id,
      sandboxId: input.sandboxRecordId,
      health: true,
    })
  );
  return true;
}
