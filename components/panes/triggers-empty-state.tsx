"use client";

import { Bell } from "iconoir-react";
import { EmptyState } from "@/components/kit/empty-state";
import { Button } from "@/components/ui/button";
import type { AuthUserResponse } from "./triggers-pane-types";

interface TriggersEmptyStateProps {
  installationCount: number;
  syncedRepoCount: number;
  user: AuthUserResponse["user"];
  onCreateClick: () => void;
}

function installationNotice({
  installationCount,
  syncedRepoCount,
  user,
}: Omit<TriggersEmptyStateProps, "onCreateClick">) {
  if (installationCount > 0) {
    return `${installationCount} installation${installationCount === 1 ? "" : "s"} available to use.`;
  }
  const coverage =
    syncedRepoCount > 0
      ? `You have ${syncedRepoCount} synced repo${syncedRepoCount === 1 ? "" : "s"}, but triggers only work for repos covered by an installed GitHub App.`
      : "Triggers only work for repos covered by an installed GitHub App.";
  const connection =
    user?.github_status_detail ||
    (user?.github_connection_mode === "oauth"
      ? "You are currently connected through GitHub OAuth."
      : user?.github_connected
        ? "GitHub is connected, but no app installations are available yet."
        : "Connect GitHub and install the app to start creating triggers.");
  return `${coverage} ${connection}`;
}

/**
 * No triggers yet: what a trigger does, what it needs, and the one action
 * that gets the person there (create one, or install the GitHub App first).
 */
export function TriggersEmptyState(props: TriggersEmptyStateProps) {
  const { installationCount, user, onCreateClick } = props;
  return (
    <EmptyState
      data-testid="triggers-empty-state"
      icon={<Bell aria-hidden="true" />}
      title="Create your first triggered agent"
      text={`Triggered agents wake up when something happens in GitHub: a mention, a pull request opening, an issue comment, or a failing CI run. ${installationNotice(props)}`}
      actions={
        <>
          {installationCount > 0 ? (
            <Button type="button" size="sm" onClick={onCreateClick}>
              Create first trigger
            </Button>
          ) : (
            <Button asChild size="sm">
              <a
                href={user?.github_primary_action?.href || "/api/auth/github"}
                target="_blank"
                rel="noopener noreferrer"
              >
                {user?.github_primary_action?.label ||
                  (user?.github_app_available ? "Install GitHub App" : "Connect GitHub")}
              </a>
            </Button>
          )}
        </>
      }
    />
  );
}
