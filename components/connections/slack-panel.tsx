"use client";

import { Panel, PanelHead } from "@/components/kit/panel";
import { SlackFill } from "@/components/settings/icons";
import { Button } from "@/components/ui/button";
import { SlackChannelLinks } from "./slack-channel-links";
import { SlackControls } from "./slack-controls";
import type { SlackInstallation } from "./slack/types";
import { useDisconnectSlack, useSlackInstallations } from "./slack/use-slack";

/**
 * The Slack panel on the Connections page: install or add a workspace, and
 * for each installed workspace its controls and channel links.
 */
export function SlackPanel() {
  const { installations, error, isLoading, refresh } = useSlackInstallations();

  return (
    <Panel flush className="min-w-0" data-testid="connections-slack">
      <PanelHead>
        <SlackFill size={16} aria-hidden="true" className="shrink-0 text-[var(--text-3)]" />
        <h2 className="m-0 text-sm font-medium">Slack</h2>
        <Button asChild variant="secondary" size="sm" className="ml-auto font-medium">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- OAuth start endpoint, needs full-page navigation */}
          <a href="/api/integrations/slack/install">
            {installations.length === 0 ? "Install to Slack" : "Add workspace"}
          </a>
        </Button>
      </PanelHead>
      <p className="m-0 px-4 pt-3 pb-3 text-sm text-[var(--text-3)]">
        Install the Mogplex Slack app to @-mention agents and DM the bot. Channel-to-repo mapping happens here too.
      </p>

      {isLoading && <p role="status" className="app-meta m-0 px-4 pb-3">Loading workspaces…</p>}
      {error && <p role="alert" className="app-meta m-0 px-4 pb-3 text-[var(--bad)]">Failed to load Slack workspaces.</p>}
      {!isLoading && installations.length === 0 && !error && (
        <p className="app-meta m-0 px-4 pb-3">
          Connect a Slack workspace so the Mogplex bot can answer DMs and run repo agents from channels.
        </p>
      )}

      {installations.map((installation) => (
        <SlackWorkspace key={installation.teamId} installation={installation} onChanged={refresh} />
      ))}
    </Panel>
  );
}

function SlackWorkspace({
  installation,
  onChanged,
}: {
  installation: SlackInstallation;
  onChanged: () => void;
}) {
  const { removing, remove } = useDisconnectSlack(installation, onChanged);
  const name = installation.teamName ?? installation.teamId;
  const installed = new Date(installation.installedAt);
  return (
    <div className="border-t border-[var(--line)]">
      <div className="app-list-row app-list-row--tall mx-1 mt-1 pr-1 hover:bg-transparent">
        <span aria-hidden="true" className="flex size-6 flex-none items-center justify-center rounded-md bg-[var(--wash)] text-xs font-medium text-[var(--text-2)]">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <span className="app-list-row-main">
          <span className="app-list-row-title">{name}</span>
          <span className="app-list-row-sub">
            {installation.teamId}
            {Number.isNaN(installed.getTime()) ? "" : ` · installed ${installed.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`}
          </span>
        </span>
        <Button variant="ghost" size="sm" disabled={removing} onClick={() => void remove()}>
          {removing ? "Disconnecting…" : "Disconnect"}
        </Button>
      </div>
      <SlackControls installation={installation} onChanged={onChanged} />
      <SlackChannelLinks teamId={installation.teamId} />
    </div>
  );
}
