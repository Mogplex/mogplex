"use client";

import { Xmark } from "iconoir-react";
import { Chip } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { TriggerWithAgent } from "./triggers-pane-types";
import { EVENT_BADGES } from "./triggers-pane-types";

interface TriggerRowProps {
  trigger: TriggerWithAgent;
  onToggle: () => void;
  onDelete: () => void;
  isToggling: boolean;
  isDeleting: boolean;
}

/** Counts that deserve a semantic color in the row's second line. */
function triggerCounts(trigger: TriggerWithAgent) {
  const counts: Array<{ text: string; tone: "bad" | "warn" | "info" }> = [];
  if (trigger.failed_24h) counts.push({ text: `${trigger.failed_24h} failed / 24h`, tone: "bad" });
  if (trigger.running_count) counts.push({ text: `${trigger.running_count} running`, tone: "info" });
  if (trigger.pending_count) counts.push({ text: `${trigger.pending_count} pending`, tone: "warn" });
  if (trigger.suppressed_24h) counts.push({ text: `${trigger.suppressed_24h} suppressed / 24h`, tone: "bad" });
  if (trigger.deferred_24h) counts.push({ text: `${trigger.deferred_24h} deferred / 24h`, tone: "warn" });
  return counts;
}

const TONE_CLASS = {
  bad: "text-[var(--bad)]",
  warn: "text-[var(--warn)]",
  info: "text-[var(--info)]",
} as const;

/** One 44px row: enabled switch, event chip, agent, last run, delete. */
export function TriggerRow({
  trigger,
  onToggle,
  onDelete,
  isToggling,
  isDeleting,
}: TriggerRowProps) {
  const badge = EVENT_BADGES[trigger.event];
  const agentName = trigger.agents?.name || "Unknown agent";

  return (
    <div className="app-list-row app-list-row--tall">
      <span className="app-list-row-lead">
        <Switch
          checked={trigger.enabled}
          disabled={isToggling}
          onCheckedChange={onToggle}
          aria-label={`${trigger.enabled ? "Disable" : "Enable"} ${badge.label} trigger for ${agentName}`}
        />
      </span>
      <Chip className="font-mono">{badge.label}</Chip>
      <span className="app-list-row-main">
        <span className="app-list-row-title">
          {agentName}
          {trigger.agents?.slug ? (
            <span className="ml-1 font-normal text-[var(--text-3)]">/{trigger.agents.slug}</span>
          ) : null}
        </span>
        <span className="app-list-row-sub">
          Last run: {trigger.last_run_status || "never"}
          {trigger.last_run_started_at
            ? ` · ${new Date(trigger.last_run_started_at).toLocaleString()}`
            : ""}
          {triggerCounts(trigger).map((count) => (
            <span key={count.text} className={TONE_CLASS[count.tone]}>
              {" · "}
              {count.text}
            </span>
          ))}
          {trigger.last_pressure_reason ? (
            <span className={TONE_CLASS.warn} title={trigger.last_pressure_reason}>
              {" · "}Pressure: {trigger.last_pressure_reason}
            </span>
          ) : null}
        </span>
      </span>
      <span className="app-list-row-meta">
        {trigger.is_default ? <Chip>default</Chip> : null}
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
