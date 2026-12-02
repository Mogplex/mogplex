import type { FlowNode } from "@/lib/types";
import type { FlowGraphPatch } from "./graph-patch";
import { formatRunCost } from "./node-presentation";

/**
 * What a patch is expected to add to each run's cost. Node runs record
 * duration but not cost, so the per-agent share comes from the average
 * finished run divided across the draft's agents. Nodes that call no model
 * (actions, routing, waits) add nothing. `null` means there is no run
 * history to estimate from.
 */
export function estimatePatchCostDelta({
  patch,
  averageRunCostUsd,
  draftAgentCount,
}: {
  patch: FlowGraphPatch;
  averageRunCostUsd: number | null;
  draftAgentCount: number;
}): number | null {
  const agentDelta =
    patch.added.filter((node) => node.type === "agent").length -
    patch.removed.filter((node) => node.type === "agent").length;
  if (agentDelta === 0) return 0;
  if (averageRunCostUsd === null || draftAgentCount <= 0) return null;
  return (averageRunCostUsd / draftAgentCount) * agentDelta;
}

/** "~+$0.06 / run", "~−$0.06 / run", "no cost change" or "cost / run unknown". */
export function formatPatchCostDelta(deltaUsd: number | null) {
  if (deltaUsd === null) return "cost / run unknown";
  if (deltaUsd === 0) return "no cost change";
  const sign = deltaUsd > 0 ? "+" : "−";
  return `~${sign}${formatRunCost(Math.abs(deltaUsd))} / run`;
}

export type PatchConnectionProvider = "slack" | "github";

/** One connection the patched nodes need, and whether it is set up. */
export type PatchConnectionCheck = {
  provider: PatchConnectionProvider;
  label: string;
  ok: boolean;
  /** The nodes that need it, by id. */
  nodeIds: string[];
};

const PROVIDER_LABELS: Record<PatchConnectionProvider, string> = {
  slack: "Slack",
  github: "GitHub",
};

function requiredConnection(
  node: FlowNode
): { provider: PatchConnectionProvider; slackTeamId: string | null } | null {
  if (node.type === "action") {
    const operation = node.data.operation;
    if (operation === "slack.send_message") {
      const teamId = "teamId" in node.data ? node.data.teamId : "";
      return { provider: "slack", slackTeamId: teamId || null };
    }
    if (operation.startsWith("github.")) {
      return { provider: "github", slackTeamId: null };
    }
    return null;
  }
  if (node.type === "start" && node.data.event === "slack_mention") {
    return { provider: "slack", slackTeamId: node.data.slackTeamId ?? null };
  }
  return null;
}

/**
 * The connections the new and changed nodes rely on. A Slack node names its
 * workspace and passes only when that workspace is connected; one that has
 * not picked a workspace yet passes when any workspace is.
 */
export function checkPatchConnections(
  patch: FlowGraphPatch,
  connected: { slackTeamIds: readonly string[]; githubConnected: boolean }
): PatchConnectionCheck[] {
  const slackTeams = new Set(connected.slackTeamIds);
  const checks = new Map<PatchConnectionProvider, PatchConnectionCheck>();
  const nodes = [...patch.added, ...patch.changed.map(({ after }) => after)];
  for (const node of nodes) {
    const need = requiredConnection(node);
    if (!need) continue;
    const ok =
      need.provider === "github"
        ? connected.githubConnected
        : need.slackTeamId
          ? slackTeams.has(need.slackTeamId)
          : slackTeams.size > 0;
    const existing = checks.get(need.provider);
    if (existing) {
      existing.ok = existing.ok && ok;
      existing.nodeIds.push(node.id);
      continue;
    }
    checks.set(need.provider, {
      provider: need.provider,
      label: PROVIDER_LABELS[need.provider],
      ok,
      nodeIds: [node.id],
    });
  }
  return [...checks.values()];
}
