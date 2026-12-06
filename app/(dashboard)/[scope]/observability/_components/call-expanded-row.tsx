"use client";

import { Box3dCenter } from "iconoir-react";
import { Button } from "@/components/ui/button";
import { useAiCallEvents } from "@/hooks/use-observability";
import {
  formatAutomationTimeoutBudgetLabel,
  getAutomationCostPrimaryLabel,
  getAutomationCostSecondaryLabel,
  getAutomationCostState,
  getAutomationStatusPresentation,
  readAutomationFailureClass,
} from "@/lib/observability/automation-run-presentation";
import { cachedInputLabel, callCostSourceLabel } from "@/lib/observability/call-detail";
import { formatTokens, hasPositiveTokenCount } from "@/lib/observability/formatters";
import type { AiCall } from "@/lib/types";
import { CallBillingDetails, Prop } from "./call-billing-details";
import { CallStatusIcon } from "./call-cells";
import { CallEventTimeline } from "./call-event-timeline";
import { CallRawDetails } from "./call-raw-details";
import { GithubEventLinkPanel } from "./github-event-link-panel";

function sentence(text: string) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/**
 * A call opened in place: a four-column property grid beside a 240px event
 * timeline, then billing and Slack attribution when recorded, the raw record
 * folded away, and Open sandbox health and Collapse at the foot.
 */
export function CallExpandedRow({
  call,
  repository,
  canOpenSandboxHealth,
  onOpenSandboxHealth,
  onCollapse,
}: {
  call: AiCall;
  repository: string | null;
  canOpenSandboxHealth: boolean;
  onOpenSandboxHealth: (call: AiCall) => void;
  onCollapse: () => void;
}) {
  const { events } = useAiCallEvents(call.id);
  const status = getAutomationStatusPresentation({ status: call.status, metadata: call.metadata, error: call.error });
  const timeoutBudget = formatAutomationTimeoutBudgetLabel(status.timeoutBudgetMs);
  const costState = getAutomationCostState({ status: call.status, costUsd: call.cost_usd, costSource: call.cost_source });
  const costSecondary = getAutomationCostSecondaryLabel(costState);
  const costPrimary = getAutomationCostPrimaryLabel({ costState, costUsd: call.cost_usd });
  const failureClass = readAutomationFailureClass(call.metadata);
  const cachedInput = cachedInputLabel(call.cache_read_input_tokens, call.input_tokens);

  return (
    <div className="min-w-0 space-y-3 p-3 text-sm lg:pl-[38px]">
      <div className="grid min-w-0 gap-x-6 gap-y-3 lg:grid-cols-[minmax(0,1fr)_240px]">
        <dl className="m-0 grid min-w-0 grid-cols-2 content-start gap-x-4 gap-y-2.5 lg:grid-cols-4">
          <div className="min-w-0" data-testid="run-repository-details">
            <dt className="text-xs text-[var(--text-4)]">Repository</dt>
            <dd className="m-0 mt-0.5 truncate text-[var(--text-2)]" title={repository ?? undefined} translate="no">{repository || "Not recorded"}</dd>
          </div>
          <Prop label="Result">
            <span className="inline-flex items-center gap-1.5 [&_svg]:size-3"><CallStatusIcon call={call} />{status.label}</span>
          </Prop>
          <Prop label="Cost" num>{costPrimary}</Prop>
          <Prop label="Cost state">{sentence(costState === "known" || costState === "reconciled" ? "reconciled" : (costSecondary ?? costState))}</Prop>
          <Prop label="Cost source">{callCostSourceLabel(call.cost_source, Boolean(call.gateway_generation_id))}</Prop>
          <Prop label="Timeout budget" num>{timeoutBudget || "—"}</Prop>
          {cachedInput && <Prop label="Cached input" num>{cachedInput}</Prop>}
          {call.gateway_generation_id && <Prop label="Generation ID" mono>{call.gateway_generation_id}</Prop>}
          {hasPositiveTokenCount(call.reasoning_tokens) && <Prop label="Reasoning tokens">{formatTokens(call.reasoning_tokens)}</Prop>}
          {failureClass && <Prop label="Failure class">{failureClass}</Prop>}
          {call.runtime_command_id && <Prop label="Runtime command" mono wide>{call.runtime_command_id}</Prop>}
        </dl>
        <CallEventTimeline events={events} />
      </div>

      <GithubEventLinkPanel sourceType={call.type} repoFullName={repository} metadata={call.metadata} />

      {call.error && (
        <p role="alert" className="m-0 rounded-lg bg-[var(--wash)] px-3 py-2 font-mono text-xs text-[var(--bad)]">{call.error}</p>
      )}

      <CallBillingDetails call={call} />
      <CallRawDetails call={call} events={events} />

      <div className="flex flex-wrap items-center gap-2">
        {call.sandbox_context ? (
          <Button variant="secondary" size="sm" className="max-lg:flex-1" disabled={!canOpenSandboxHealth} onClick={() => onOpenSandboxHealth(call)}>
            <Box3dCenter aria-hidden="true" />
            Open sandbox health
          </Button>
        ) : null}
        <Button variant="ghost" size="sm" className="max-lg:flex-1" onClick={onCollapse}>Collapse</Button>
      </div>
    </div>
  );
}
