"use client";

import { Bell } from "iconoir-react";
import { Button } from "@/components/ui/button";
import type { AuthUserResponse } from "./triggers-pane-types";

interface TriggersEmptyStateProps {
  installationCount: number;
  syncedRepoCount: number;
  user: AuthUserResponse["user"];
  onCreateClick: () => void;
}

const STEPS = [
  "Choose an installation",
  "Select the event",
  "Assign an agent",
] as const;

function installationNotice({
  syncedRepoCount,
  user,
}: Pick<TriggersEmptyStateProps, "syncedRepoCount" | "user">) {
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
 * No triggers yet: what a trigger does, the three steps to one, and the
 * action that gets the person there (create one, or install the GitHub App
 * first when no installation covers their repos).
 */
export function TriggersEmptyState({
  installationCount,
  syncedRepoCount,
  user,
  onCreateClick,
}: TriggersEmptyStateProps) {
  return (
    <div data-testid="triggers-empty-state" className="app-empty">
      <Bell aria-hidden="true" />
      <p className="app-empty-title">Create your first triggered agent</p>
      <p className="app-empty-text">
        Triggered agents wake up when something happens in GitHub: a mention,
        a pull request opening, an issue comment, or a failing CI run.
      </p>
      <ol className="app-meta mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
        {STEPS.map((step, index) => (
          <li key={step} className="flex items-center gap-1.5">
            <span className="text-[var(--text-4)]">{index + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      {installationCount === 0 ? (
        <p className="app-empty-text mt-2">
          <span className="font-medium text-[var(--text-1)]">
            No GitHub App installations found.
          </span>{" "}
          {installationNotice({ syncedRepoCount, user })}
        </p>
      ) : (
        <p className="app-meta mt-2">
          {installationCount} installation{installationCount === 1 ? "" : "s"}{" "}
          available to use.
        </p>
      )}
      <div className="app-empty-actions">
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
      </div>
    </div>
  );
}
