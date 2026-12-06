"use client";

import { Xmark } from "iconoir-react";
import { Chip } from "@/components/kit/controls";
import { StatusIcon } from "@/components/kit/status-icon";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { runOutcomeIcon } from "@/lib/flows/automation-list";
import { activityCounts, lastRunWords } from "@/lib/flows/run-words";
import type { TriggerWithAgent } from "./triggers-pane-types";
import { EVENT_BADGES } from "./triggers-pane-types";

interface TriggerRowProps {
  trigger: TriggerWithAgent;
  onToggle: () => void;
  onDelete: () => void;
  isToggling: boolean;
  isDeleting: boolean;
}

/**
 * One 44px kit row: the last run's status icon (paused while disabled), the
 * agent, the event and recent activity, then default, the enabled switch and
 * delete.
 */
export function TriggerRow({
  trigger,
  onToggle,
  onDelete,
  isToggling,
  isDeleting,
}: TriggerRowProps) {
  const badge = EVENT_BADGES[trigger.event];
  const agentName = trigger.agents?.name || "Unknown agent";
  const outcome = runOutcomeIcon(trigger.last_run_status);
  // A healthy last run with failures earlier in the day still warns.
  const icon = !trigger.enabled
    ? "paused"
    : outcome === "done" && (trigger.failed_24h || trigger.suppressed_24h)
      ? "warn"
      : outcome;
  const pressure = trigger.last_pressure_reason ? `Pressure: ${trigger.last_pressure_reason}` : null;
  const detail = [badge.label, lastRunWords(trigger.last_run_status, trigger.last_run_started_at), ...activityCounts(trigger), ...(pressure ? [pressure] : [])].join(" · ");

  return (
    <div data-testid="trigger-row" className="app-list-row app-list-row--tall">
      <span className="app-list-row-lead">
        <StatusIcon
          state={icon}
          label={trigger.enabled ? `Last run ${trigger.last_run_status ?? "none"}` : "Disabled"}
          data-testid="trigger-status"
        />
      </span>
      <span className="app-list-row-main">
        <span className="app-list-row-title">
          {agentName}
          {trigger.agents?.slug ? (
            <span className="ml-1 font-normal text-[var(--text-3)]">/{trigger.agents.slug}</span>
          ) : null}
        </span>
        <span className="app-list-row-sub" title={detail}>
          {detail}
        </span>
      </span>
      <span className="app-list-row-meta">
        {trigger.is_default ? <Chip>default</Chip> : null}
        <Switch
          checked={trigger.enabled}
          disabled={isToggling}
          onCheckedChange={onToggle}
          aria-label={`${trigger.enabled ? "Disable" : "Enable"} ${badge.label} trigger for ${agentName}`}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onDelete}
          disabled={isDeleting}
          aria-label={`Delete ${badge.label} trigger for ${agentName}`}
          title="Delete"
        >
          <Xmark className="size-3.5" />
        </Button>
      </span>
    </div>
  );
}
