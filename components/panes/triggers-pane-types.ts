import type { Agent, Trigger, TriggerEvent } from "@/lib/types";

export type Installation = {
  id: string;
  installation_id: number;
  account_login: string | null;
  account_type: string | null;
  target_type: string | null;
  repository_count?: number;
  synced_repo_count?: number;
  scope_label?: string;
  manage_url?: string;
  repositories: Array<{
    id: string;
    full_name: string;
  }>;
};

export type AuthUserResponse = {
  user: {
    github_connected: boolean;
    github_app_available: boolean;
    github_installation_count?: number;
    github_synced_repo_count?: number;
    github_state?:
      | "disconnected"
      | "oauth_connected"
      | "app_install_pending"
      | "app_installed"
      | "app_installed_with_synced_repos";
    github_status_label?: string;
    github_status_detail?: string;
    github_primary_action?: {
      label: string;
      href: string;
    } | null;
    github_connection_mode: "app" | "oauth" | null;
    github_username: string | null;
  } | null;
};

export type RepoSummary = {
  id: string;
  full_name: string;
  github_installation_id?: number | null;
};

export type TriggerWithAgent = Trigger & {
  agents: Pick<Agent, "id" | "name" | "slug" | "model"> | null;
};

export const EVENT_OPTIONS: { value: TriggerEvent; label: string }[] = [
  { value: "mention", label: "@mogplex" },
  { value: "pr_opened", label: "PR opened" },
  { value: "issue_opened", label: "Issue opened" },
  { value: "pr_comment", label: "PR comment" },
  { value: "issue_comment", label: "Issue comment" },
  { value: "push", label: "Push" },
  { value: "ci_failure", label: "CI failure" },
];

/** How each trigger event is named in rows and pickers. */
export const EVENT_BADGES: Record<TriggerEvent, { label: string }> = {
  mention: { label: "@mogplex" },
  pr_opened: { label: "PR" },
  issue_opened: { label: "Issue" },
  pr_comment: { label: "PR comment" },
  issue_comment: { label: "Issue comment" },
  push: { label: "Push" },
  ci_failure: { label: "CI fail" },
  labeled: { label: "Label" },
  dependabot_alert: { label: "Dependabot alert" },
  tag_push: { label: "Tag" },
  schedule: { label: "Schedule" },
  webhook: { label: "Webhook" },
  slack_mention: { label: "Slack" },
  api: { label: "API" },
};

export function getInstallationAccountScope(installation: Installation) {
  if (installation.scope_label) return installation.scope_label;
  const rawScope =
    installation.target_type || installation.account_type || "Account";
  if (rawScope.toLowerCase().includes("org")) return "Org";
  if (rawScope.toLowerCase().includes("user")) return "User";
  return rawScope;
}

export function getInstallationLabel(installation: Installation) {
  return (
    installation.account_login || `Installation ${installation.installation_id}`
  );
}

export function getInstallationRepoSummary(installation: Installation) {
  if (installation.repositories.length === 0) {
    return "No synced repos yet";
  }

  if (installation.repositories.length <= 3) {
    return installation.repositories.map((repo) => repo.full_name).join(", ");
  }

  return `${installation.repositories
    .slice(0, 2)
    .map((repo) => repo.full_name)
    .join(", ")} +${installation.repositories.length - 2} more`;
}

export const fetcher = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`API error: ${r.status}`);
  return r.json();
};
