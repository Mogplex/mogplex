"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Context gauge, "38% context": percent of the model's context window the latest
 * model step used. It opens nothing, so it is an image with a hover tooltip,
 * not a button. Until a step reports usage it shows a dash.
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
        <span
          role="img"
          aria-label={label}
          data-testid="control-context-meter"
          data-full={percent !== null && percent >= 90 ? "true" : undefined}
          className="control-context"
        >
          <span aria-hidden="true">{percent === null ? "–" : `${percent}%`}</span>
          <span aria-hidden="true" className="control-context-word">
            {" context"}
          </span>
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" align="end" sideOffset={6} className="max-w-64">
        <p className="font-medium">{label}</p>
        <p className="opacity-80">{detail}</p>
      </TooltipContent>
    </Tooltip>
  );
}
