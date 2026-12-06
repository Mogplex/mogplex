"use client";

import { memo } from "react";
import { MoreHoriz, Terminal } from "iconoir-react";
import { timeAgo } from "@/lib/observability/formatters";
import type { Agent } from "@/lib/types";
import type { AgentUsage } from "@/lib/agents/usage";
import { Chip } from "@/components/kit/controls";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * One agent on the roster: a 24px head with the name, one state chip and
 * the actions menu; the description clamped to two lines; when it last ran;
 * then usage with Customize (presets) and Run. The category is the section
 * label above the card, so the card does not repeat it.
 */
export const AgentCard = memo(function AgentCard({
  agent,
  onCustomize,
  onEdit,
  onDelete,
  onRun,
  usage,
  saving,
}: {
  agent: Agent;
  onCustomize?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onRun?: () => void;
  usage?: AgentUsage;
  saving?: boolean;
}) {
  const isPreset = agent.is_preset;
  const isForked = !isPreset && !!agent.source_template;
  const hasFork = isPreset && agent.has_fork;
  const isShared = !isPreset && Boolean(agent.team_id);
  const isOwned = agent.owned !== false;
  const automationCount = usage?.automations.length ?? 0;
  const runCount = usage?.runs ?? 0;
  const lastRunAt = usage?.lastRunAt ?? null;

  return (
    <div className="app-panel flex flex-col gap-1.5 !pt-3 !pr-3 !pb-2.5 !pl-3.5">
      <div className="flex h-6 min-w-0 items-center gap-1.5">
        <span className="mr-0.5 min-w-0 truncate text-sm font-medium text-[var(--text-1)]">
          {agent.name}
        </span>
        {/* One state: sharing outranks where the agent came from. */}
        {isShared ? (
          <Chip data-testid="agent-shared-badge" className="shrink-0">
            {isOwned ? "Shared with team" : "From team"}
          </Chip>
        ) : (
          <Chip className="shrink-0">
            {hasFork ? "Has customization" : isPreset ? "Default" : isForked ? "Customized" : "Custom"}
          </Chip>
        )}
        {!isPreset && (onEdit || onDelete) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Agent actions"
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon-sm" }),
                "-mr-1 ml-auto shrink-0 rounded-md"
              )}
            >
              <MoreHoriz aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-36">
              {onEdit && (
                <DropdownMenuItem onSelect={onEdit}>Edit</DropdownMenuItem>
              )}
              {onDelete && isOwned && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                    Delete
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <p className="m-0 line-clamp-2 min-h-[2lh] text-sm text-[var(--text-3)]">
        {agent.description}
      </p>
      <p className="app-meta m-0 flex min-w-0 items-center gap-1.5" data-testid="agent-last-run">
        {lastRunAt ? (
          <>
            <Terminal aria-hidden="true" className="size-3.5 shrink-0 text-[var(--text-4)]" />
            <span className="truncate">
              Last run <time dateTime={lastRunAt}>{timeAgo(lastRunAt)}</time>
            </span>
          </>
        ) : (
          <span className="text-[var(--text-4)]">No runs yet</span>
        )}
      </p>
      <div className="mt-0.5 flex items-center gap-1 border-t border-[var(--line)] pt-2">
        <span
          className="app-meta min-w-0 flex-1 truncate"
          data-testid="agent-usage"
        >
          {usage
            ? `${automationCount} automation${automationCount === 1 ? "" : "s"} · ${runCount} run${runCount === 1 ? "" : "s"}`
            : ""}
        </span>
        {isPreset && onCustomize && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={saving}
            onClick={onCustomize}
          >
            {hasFork ? "Edit customization" : "Customize"}
          </Button>
        )}
        {onRun && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={onRun}
          >
            Run
          </Button>
        )}
      </div>
    </div>
  );
});
