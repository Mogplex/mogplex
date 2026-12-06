"use client";

import { useState } from "react";
import type { SlackInstallation } from "./slack/types";
import {
  useDisconnectSlack,
  useSlackChannelLinks,
  useSlackInstallations,
  useSlackPolicy,
} from "./slack/use-slack";

/**
 * Compact Slack controls for the workspace connections pane. The Connections
 * page uses `SlackPanel`; both share the hooks in `slack/use-slack.ts`.
 */
export function SlackSection() {
  const { installations, error, isLoading, refresh } = useSlackInstallations();

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-end">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- OAuth start endpoint, needs full-page navigation */}
        <a
          href="/api/integrations/slack/install"
          className="px-2 py-1 text-[11px] rounded border border-purple-400/40 text-purple-300 hover:bg-purple-400/10"
        >
          {installations.length === 0 ? "Install to Slack" : "Add workspace"}
        </a>
      </div>

      {isLoading && (
        <div className="text-[11px] text-muted-foreground">
          Loading workspaces…
        </div>
      )}
      {error && (
        <div className="text-[11px] text-red-400">
          Failed to load Slack workspaces.
        </div>
      )}

      {!isLoading && installations.length === 0 && !error && (
        <div className="text-[11px] text-muted-foreground leading-snug">
          Connect a Slack workspace so the Mogplex bot can answer DMs and
          run repo agents from channels.
        </div>
      )}

      <div className="space-y-2">
        {installations.map((inst) => (
          <SlackInstallationRow key={inst.teamId} installation={inst} onChanged={refresh} />
        ))}
      </div>
    </div>
  );
}

function SlackInstallationRow({
  installation,
  onChanged,
}: {
  installation: SlackInstallation;
  onChanged: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { removing, remove } = useDisconnectSlack(installation, onChanged);

  return (
    <div className="rounded border border-border-dim">
      <div className="flex items-center justify-between px-2 py-1.5">
        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex-1 text-left text-[11px] text-foreground hover:text-purple-300"
        >
          <span className="font-medium">
            {installation.teamName ?? installation.teamId}
          </span>
          <span className="ml-2 text-muted-foreground">
            {expanded ? "▾" : "▸"} channel links
          </span>
        </button>
        <button
          onClick={() => void remove()}
          disabled={removing}
          className="px-2 py-0.5 text-[11px] text-red-400 hover:bg-red-400/10 rounded disabled:opacity-50"
        >
          {removing ? "…" : "Disconnect"}
        </button>
      </div>
      {expanded && (
        <div className="border-t border-border-dim bg-background/40">
          <SlackPolicyControls installation={installation} onChanged={onChanged} />
          <ChannelLinkManager teamId={installation.teamId} />
        </div>
      )}
    </div>
  );
}

function SlackPolicyControls({
  installation,
  onChanged,
}: {
  installation: SlackInstallation;
  onChanged: () => void;
}) {
  const policy = useSlackPolicy(installation, onChanged);

  return (
    <div className="space-y-2 px-2 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <label className="flex items-center gap-2 text-foreground">
          <input
            type="checkbox"
            checked={policy.repoAgentEnabled}
            onChange={(event) => policy.setRepoAgentEnabled(event.target.checked)}
            className="size-3.5 rounded border-border bg-background"
          />
          Repo agent runs
        </label>
        <button
          onClick={() => void policy.save()}
          disabled={policy.saving}
          className="rounded border border-border px-2 py-0.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
        >
          {policy.saving ? "Saving…" : "Save controls"}
        </button>
      </div>
      <div className="grid gap-2 lg:grid-cols-[1fr_120px]">
        <label className="space-y-1 text-[11px] text-muted-foreground">
          <span>Allowed Slack user IDs</span>
          <textarea
            value={policy.allowedText}
            onChange={(event) => policy.setAllowedText(event.target.value)}
            placeholder="U12345, U67890"
            className="min-h-14 w-full rounded border border-border bg-input px-2 py-1 text-[11px] text-foreground"
          />
        </label>
        <label className="space-y-1 text-[11px] text-muted-foreground">
          <span>Monthly limit</span>
          <input
            value={policy.monthlyLimit}
            onChange={(event) => policy.setMonthlyLimit(event.target.value)}
            inputMode="numeric"
            placeholder="Unlimited"
            className="w-full rounded border border-border bg-input px-2 py-1 text-[11px] text-foreground"
          />
        </label>
      </div>
    </div>
  );
}

function ChannelLinkManager({ teamId }: { teamId: string }) {
  const links = useSlackChannelLinks(teamId);

  return (
    <div className="border-t border-border-dim px-2 py-2 space-y-2">
      {links.links.length === 0 ? (
        <div className="text-[11px] text-muted-foreground">
          No channel links yet. When linked, an `@mogplex` mention in that
          channel kicks off a repo agent run instead of a chat reply.
        </div>
      ) : (
        <div className="space-y-1">
          {links.links.map((link) => (
            <div
              key={link.id}
              className="flex items-center justify-between gap-2 text-[11px]"
            >
              <div className="flex-1 truncate text-foreground">
                <span className="text-purple-300">
                  {link.channelName
                    ? `#${link.channelName}`
                    : links.channelLabel(link.channelId)}
                </span>
                <span className="mx-1 text-muted-foreground">→</span>
                <span className="text-muted-foreground">
                  {links.repoLabel(link.repoId)}
                </span>
              </div>
              <button
                onClick={() => void links.remove(link.id)}
                disabled={links.deletingId === link.id}
                className="text-red-400 hover:bg-red-400/10 px-1.5 py-0.5 rounded disabled:opacity-50"
                aria-label="Remove channel link"
              >
                {links.deletingId === link.id ? "…" : "✕"}
              </button>
            </div>
          ))}
        </div>
      )}

      {links.channelsError && (
        <div className="text-[11px] text-amber-400">
          Couldn&apos;t list channels — invite the bot to the channels you
          want to link, or check the workspace install.
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <select
          value={links.channelId}
          onChange={(e) => links.setChannelId(e.target.value)}
          className="flex-1 min-w-[140px] px-1.5 py-1 bg-input border border-border text-[11px] text-foreground rounded"
        >
          <option value="">Select channel…</option>
          {links.availableChannels.map((c) => (
            <option key={c.id} value={c.id}>
              {c.isPrivate ? "🔒 " : "#"}
              {c.name ?? c.id}
            </option>
          ))}
        </select>
        <select
          value={links.repoId}
          onChange={(e) => links.setRepoId(e.target.value)}
          className="flex-1 min-w-[140px] px-1.5 py-1 bg-input border border-border text-[11px] text-foreground rounded"
        >
          <option value="">Select repo…</option>
          {links.repos.map((r) => (
            <option key={r.id} value={r.id}>
              {r.full_name}
            </option>
          ))}
        </select>
        <button
          onClick={() => void links.add()}
          disabled={!links.channelId || !links.repoId || links.saving}
          className="px-2 py-1 text-[11px] bg-primary text-primary-foreground rounded disabled:opacity-50"
        >
          {links.saving ? "…" : "Link"}
        </button>
      </div>
      {links.nextCursor && (
        <button
          onClick={() => void links.loadMore()}
          disabled={links.loadingMore}
          className="text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {links.loadingMore ? "Loading channels…" : "Load more channels"}
        </button>
      )}
    </div>
  );
}
