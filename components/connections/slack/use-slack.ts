"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { useActionDialog } from "@/components/action-dialog-provider";
import { toast } from "@/hooks/use-toast";
import { useRepos } from "@/hooks/use-repos";
import type {
  SlackChannel,
  SlackChannelLink,
  SlackInstallation,
} from "./types";

const fetcher = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`API error: ${r.status}`);
  return r.json();
};

const logRevalidationFailure = (site: string) => (err: unknown) =>
  console.error(`[SlackSection] failed to revalidate ${site}:`, err);

const errorMessage = (err: unknown) =>
  err instanceof Error ? err.message : "unknown error";

/** The Slack workspaces installed for this account. */
export function useSlackInstallations() {
  const { data, error, isLoading, mutate } = useSWR<{
    installations: SlackInstallation[];
  }>("/api/integrations/slack/installations", fetcher);
  return {
    installations: data?.installations ?? [],
    error,
    isLoading,
    refresh: () => mutate().catch(logRevalidationFailure("after disconnect")),
  };
}

/** Confirms, then removes a workspace and its channel links. */
export function useDisconnectSlack(
  installation: SlackInstallation,
  onChanged: () => void
) {
  const { confirmAction } = useActionDialog();
  const [removing, setRemoving] = useState(false);

  const remove = async () => {
    const confirmed = await confirmAction({
      title: "Disconnect Slack workspace?",
      description: `Disconnect Mogplex from ${installation.teamName ?? installation.teamId} and remove its channel links.`,
      actionLabel: "Disconnect workspace",
    });
    if (!confirmed) return;
    setRemoving(true);
    try {
      const r = await fetch(
        `/api/integrations/slack/installations/${installation.teamId}`,
        { method: "DELETE" }
      );
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      toast({ variant: "info", title: "Slack workspace disconnected" });
      onChanged();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to disconnect",
        description: errorMessage(err),
      });
    } finally {
      setRemoving(false);
    }
  };

  return { removing, remove };
}

/** Repo-agent policy for one workspace: the switch, the allow list and the monthly cap. */
export function useSlackPolicy(
  installation: SlackInstallation,
  onChanged: () => void
) {
  const [repoAgentEnabled, setRepoAgentEnabled] = useState(
    installation.repoAgentEnabled
  );
  const [allowedText, setAllowedText] = useState(
    (installation.allowedSlackUserIds ?? []).join(", ")
  );
  const [monthlyLimit, setMonthlyLimit] = useState(
    installation.monthlyRepoRunLimit?.toString() ?? ""
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRepoAgentEnabled(installation.repoAgentEnabled);
    setAllowedText((installation.allowedSlackUserIds ?? []).join(", "));
    setMonthlyLimit(installation.monthlyRepoRunLimit?.toString() ?? "");
  }, [installation]);

  const save = async () => {
    const allowedSlackUserIds = allowedText
      .split(/[\s,]+/)
      .map((value) => value.trim())
      .filter(Boolean);
    const trimmedLimit = monthlyLimit.trim();
    const parsedLimit = trimmedLimit ? Number(trimmedLimit) : null;
    if (
      parsedLimit !== null &&
      (!Number.isInteger(parsedLimit) || parsedLimit <= 0)
    ) {
      toast({
        variant: "warning",
        title: "Invalid monthly limit",
        description: "Use a positive whole number or leave it blank.",
      });
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(
        `/api/integrations/slack/installations/${installation.teamId}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            repoAgentEnabled,
            allowedSlackUserIds:
              allowedSlackUserIds.length > 0 ? allowedSlackUserIds : null,
            monthlyRepoRunLimit: parsedLimit,
          }),
        }
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? `HTTP ${response.status}`);
      }
      toast({ variant: "success", title: "Slack controls updated" });
      onChanged();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to update Slack controls",
        description: errorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  return {
    repoAgentEnabled,
    setRepoAgentEnabled,
    allowedText,
    setAllowedText,
    monthlyLimit,
    setMonthlyLimit,
    saving,
    save,
  };
}

/** Channel-to-repository links for one workspace, with the pickers' options. */
export function useSlackChannelLinks(teamId: string) {
  const linksKey = `/api/integrations/slack/installations/${teamId}/links`;
  const channelsKey = `/api/integrations/slack/installations/${teamId}/channels`;
  const { data: linksData, mutate: mutateLinks } = useSWR<{
    links: SlackChannelLink[];
  }>(linksKey, fetcher);
  const { data: channelsData, error: channelsError } = useSWR<{
    channels: SlackChannel[];
    nextCursor: string | null;
  }>(channelsKey, fetcher);
  const { repos } = useRepos();

  const [channelId, setChannelId] = useState("");
  const [repoId, setRepoId] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [extraChannels, setExtraChannels] = useState<SlackChannel[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const links = linksData?.links ?? [];
  const channels = Array.from(
    new Map(
      [...(channelsData?.channels ?? []), ...extraChannels].map((channel) => [
        channel.id,
        channel,
      ])
    ).values()
  );
  const linkedChannelIds = new Set(links.map((l) => l.channelId));
  const availableChannels = channels.filter((c) => !linkedChannelIds.has(c.id));

  useEffect(() => {
    setExtraChannels([]);
    setNextCursor(channelsData?.nextCursor ?? null);
  }, [channelsData]);

  const channelLabel = (id: string) => {
    const found = channels.find((c) => c.id === id);
    if (!found) return id;
    return found.isPrivate ? `🔒 ${found.name ?? id}` : `#${found.name ?? id}`;
  };

  const repoLabel = (id: string) =>
    repos.find((r) => r.id === id)?.full_name ?? id;

  const add = async () => {
    if (!channelId || !repoId) return;
    setSaving(true);
    try {
      const selected = channels.find((c) => c.id === channelId);
      const r = await fetch(linksKey, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          channelId,
          channelName: selected?.name ?? null,
          repoId,
        }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? `HTTP ${r.status}`);
      }
      toast({ variant: "success", title: "Channel linked" });
      setChannelId("");
      setRepoId("");
      mutateLinks().catch(logRevalidationFailure("links after add"));
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to link channel",
        description: errorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (linkId: string) => {
    setDeletingId(linkId);
    try {
      const r = await fetch(`${linksKey}/${linkId}`, { method: "DELETE" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      mutateLinks().catch(logRevalidationFailure("links after delete"));
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to remove link",
        description: errorMessage(err),
      });
    } finally {
      setDeletingId(null);
    }
  };

  const loadMore = async () => {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const data = (await fetcher(
        `${channelsKey}?cursor=${encodeURIComponent(nextCursor)}`
      )) as { channels: SlackChannel[]; nextCursor: string | null };
      setExtraChannels((current) => [...current, ...data.channels]);
      setNextCursor(data.nextCursor);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to load Slack channels",
        description: errorMessage(err),
      });
    } finally {
      setLoadingMore(false);
    }
  };

  return {
    links,
    availableChannels,
    channelsError,
    repos,
    channelId,
    setChannelId,
    repoId,
    setRepoId,
    saving,
    deletingId,
    add,
    remove,
    nextCursor,
    loadingMore,
    loadMore,
    channelLabel,
    repoLabel,
  };
}
