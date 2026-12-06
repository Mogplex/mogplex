"use client";

import { Xmark } from "iconoir-react";
import { SectionLabel, SelectField } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";
import { useSlackChannelLinks } from "./slack/use-slack";

/** Channel → repository links for one workspace, with the picker row to add one. */
export function SlackChannelLinks({ teamId }: { teamId: string }) {
  const links = useSlackChannelLinks(teamId);
  const count = links.links.length;

  return (
    <div className="border-t border-[var(--line)] px-4 pb-3">
      <SectionLabel meta={`${count} linked`}>Channel links</SectionLabel>
      {count === 0 ? (
        <p className="app-meta m-0 pb-1">
          No channel links yet. When linked, an @mogplex mention in that channel kicks off a repo agent run instead of a chat reply.
        </p>
      ) : (
        <ul className="-mx-2 m-0 list-none p-0">
          {links.links.map((link) => (
            <li key={link.id} className="app-list-row gap-1 px-2 pr-0.5">
              <span className="app-list-row-main">
                <span className="app-list-row-title font-normal">
                  {link.channelName ? `#${link.channelName}` : links.channelLabel(link.channelId)}
                  <span aria-hidden className="mx-1.5 text-[var(--text-4)]">→</span>
                  <span className="text-[var(--text-2)]">{links.repoLabel(link.repoId)}</span>
                </span>
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Remove channel link"
                disabled={links.deletingId === link.id}
                onClick={() => void links.remove(link.id)}
              >
                <Xmark aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {links.channelsError && (
        <p className="app-meta m-0 pb-2 text-[var(--warn)]">
          Couldn&apos;t list channels. Invite the bot to the channels you want to link, or check the workspace install.
        </p>
      )}

      <div className="mt-1 grid grid-cols-2 gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <SelectField
          label="Slack channel"
          className="min-w-0 [&>select]:w-full max-lg:[&>select]:h-10"
          value={links.channelId}
          onChange={(e) => links.setChannelId(e.target.value)}
        >
          <option value="">Select channel…</option>
          {links.availableChannels.map((c) => (
            <option key={c.id} value={c.id}>
              {c.isPrivate ? "🔒 " : "#"}
              {c.name ?? c.id}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Linked repository"
          className="min-w-0 [&>select]:w-full max-lg:[&>select]:h-10"
          value={links.repoId}
          onChange={(e) => links.setRepoId(e.target.value)}
        >
          <option value="">Select repo…</option>
          {links.repos.map((r) => (
            <option key={r.id} value={r.id}>{r.full_name}</option>
          ))}
        </SelectField>
        <Button
          variant="secondary"
          size="sm"
          className="max-lg:col-span-2 max-lg:h-10"
          disabled={!links.channelId || !links.repoId || links.saving}
          onClick={() => void links.add()}
        >
          {links.saving ? "Linking…" : "Link"}
        </Button>
      </div>
      {links.nextCursor && (
        <button
          type="button"
          onClick={() => void links.loadMore()}
          disabled={links.loadingMore}
          className="app-meta mt-2 underline underline-offset-4 hover:text-[var(--text-1)] disabled:opacity-50"
        >
          {links.loadingMore ? "Loading channels…" : "Load more channels"}
        </button>
      )}
    </div>
  );
}
