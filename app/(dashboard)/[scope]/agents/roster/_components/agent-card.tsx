"use client";

import { memo } from "react";
import { MoreHoriz } from "iconoir-react";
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
 * One agent on the roster: the name with the actions menu, a row of state
 * chips, the description clamped to two lines, then usage with Customize
 * (presets) and Run. The category is the section label above the card, so
 * the card does not repeat it.
 */
export const AgentCard = memo(function AgentCard({
  agent,
  categoryLabel,
  onCustomize,
  onEdit,
  onDelete,
  onRun,
  usage,
  saving,
}: {
  agent: Agent;
  categoryLabel: string | null;
  onCustomize?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onRun?: () => void;
  usage?: AgentUsage;
  saving?: boolean;
}) {
  const isPreset = agent.is_preset;
  const isCustom = !isPreset && !agent.source_template;
  const isForked = !isPreset && !!agent.source_template;
  const hasFork = isPreset && agent.has_fork;
  const needsCategory = !isPreset && !categoryLabel;
  const isShared = !isPreset && Boolean(agent.team_id);
  const isOwned = agent.owned !== false;
  const automationCount = usage?.automations.length ?? 0;
  const runCount = usage?.runs ?? 0;

  return (
    <div className="app-panel flex flex-col gap-1.5 !px-3 !pt-3 !pb-2.5">
      <div className="flex min-h-6 items-center gap-1.5">
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text-1)]">
          {agent.name}
        </span>
        {!isPreset && (onEdit || onDelete) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Agent actions"
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon-sm" }),
                "-mr-1 rounded-md"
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
      <div className="flex flex-wrap gap-1 empty:hidden">
        {isPreset && !hasFork && <Chip>Default</Chip>}
        {hasFork && <Chip>Has customization</Chip>}
        {isCustom && <Chip>Custom</Chip>}
        {isForked && <Chip>Customized</Chip>}
        {isShared && (
          <Chip data-testid="agent-shared-badge">
            {isOwned ? "Shared with team" : "From team"}
          </Chip>
        )}
        {needsCategory && <Chip className="text-[var(--warn)]">Needs category</Chip>}
      </div>
      <p className="m-0 line-clamp-2 min-h-[2lh] text-sm text-[var(--text-3)]">
        {agent.description}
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
            {hasFork ? "Edit Customization" : "Customize"}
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
