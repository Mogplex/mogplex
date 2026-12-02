"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const RADIUS = 15.5;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Circular context gauge: percent of the model's context window the latest
 * model step used. It opens nothing, so it is an image with a hover tooltip,
 * not a button. Until a step reports usage it shows an empty ring.
 */
export function ContextRing({
  usageTokens,
  contextLimit,
}: {
  usageTokens: number | null;
  contextLimit: number | undefined;
}) {
  const percent =
    contextLimit && usageTokens !== null
      ? Math.min(100, Math.round((usageTokens / contextLimit) * 100))
      : null;
  const label =
    percent === null ? "Context usage not reported yet" : `Context used: ${percent}%`;
  const detail =
    percent === null || usageTokens === null || !contextLimit
      ? "It appears after the agent's next model step."
      : `${usageTokens.toLocaleString()} of ${contextLimit.toLocaleString()} tokens in the last model step. Session spending is separate.`;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          role="img"
          aria-label={label}
          data-testid="control-context-meter"
          className="relative size-9 shrink-0"
        >
          <svg viewBox="0 0 36 36" className="size-9 -rotate-90" aria-hidden="true">
            <circle
              cx="18"
              cy="18"
              r={RADIUS}
              fill="none"
              stroke="var(--ink-700)"
              strokeWidth="3"
            />
            {percent === null ? null : (
              <circle
                cx="18"
                cy="18"
                r={RADIUS}
                fill="none"
                stroke={percent >= 90 ? "var(--delr)" : "var(--ink-400)"}
                strokeWidth="3"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={CIRCUMFERENCE * (1 - Math.max(percent, 2) / 100)}
                strokeLinecap="round"
              />
            )}
          </svg>
          {percent === null ? null : (
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-ink-300"
            >
              {percent}
            </span>
          )}
        </div>
      </TooltipTrigger>
      <TooltipContent side="top" align="end" sideOffset={6} className="max-w-64">
        <p className="font-medium">{label}</p>
        <p className="opacity-80">{detail}</p>
      </TooltipContent>
    </Tooltip>
  );
}
