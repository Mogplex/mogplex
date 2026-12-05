import { StatTile } from "@/components/kit/stat-tiles";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  STAT_TONE_VALUE_CLASSES,
  type StatTone,
} from "@/lib/observability/stat-card-tone";
import type { AutomationHealthStatus } from "@/lib/observability/automation-health";

export type HealthState = {
  label: string;
  className: string;
};

export const HEALTH_STATES: Record<AutomationHealthStatus, HealthState> = {
  healthy: {
    label: "Healthy",
    className: "text-[var(--accent-green)]",
  },
  needs_attention: {
    label: "Issues recorded",
    className: "",
  },
  no_activity: {
    label: "No activity yet",
    className: "",
  },
};

export function MetricLabel({ label, info }: { label: string; info: string }) {
  return (
    <Tooltip>
      <TooltipTrigger className="cursor-help text-left underline decoration-[var(--text-4)] decoration-dotted underline-offset-2">
        {label}
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[300px] text-[11px]">
        {info}
      </TooltipContent>
    </Tooltip>
  );
}

/** A stat tile whose label explains itself on hover. */
export function MetricCell({
  label,
  value,
  detail,
  info,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  info: string;
  tone?: StatTone;
}) {
  return (
    <StatTile
      label={<MetricLabel label={label} info={info} />}
      value={
        <span className={tone ? STAT_TONE_VALUE_CLASSES[tone] : undefined}>
          {value}
        </span>
      }
      meta={<span className="block truncate">{detail}</span>}
    />
  );
}

/** A stat tile that drills into the table behind the number. */
export function SignalButton({
  label,
  value,
  detail,
  ariaLabel,
  tone,
  onClick,
}: {
  label: string;
  value: string;
  detail: string;
  ariaLabel: string;
  tone?: StatTone;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className="app-stat-tile text-left transition-[background-color] duration-150 hover:bg-[var(--wash)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
      onClick={onClick}
    >
      <div className="app-stat-label">{label}</div>
      <div
        className={`app-stat-value ${tone ? STAT_TONE_VALUE_CLASSES[tone] : ""}`}
      >
        {value}
      </div>
      <div className="app-stat-meta truncate">{detail}</div>
    </button>
  );
}
