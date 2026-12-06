"use client";

import { Panel, PanelHead } from "@/components/kit/panel";
import { StatusIcon, type StatusIconState } from "@/components/kit/status-icon";

export type RoutingStep = {
  id: string;
  label: string;
  name: string;
  provider: string | null;
  state: "ready" | "disabled" | "unavailable" | "empty";
};

const STATE_LABEL: Record<RoutingStep["state"], string> = {
  ready: "Ready",
  disabled: "Disabled in catalog",
  unavailable: "Unavailable",
  empty: "Not set",
};

const STATE_ICON: Record<RoutingStep["state"], StatusIconState> = {
  ready: "done",
  disabled: "warn",
  unavailable: "warn",
  empty: "queued",
};

/**
 * The order requests try models in, one 44px row per step. Desktop only, as
 * on the board: on phones the chain editor above already lists the order.
 */
export function RoutingPreview({ steps }: { steps: RoutingStep[] }) {
  return (
    <Panel flush aria-labelledby="routing-preview-heading" className="max-lg:hidden">
      <PanelHead meta={`${steps.length} ${steps.length === 1 ? "step" : "steps"}`}>
        <h2 id="routing-preview-heading" className="m-0 text-sm font-medium">Request order</h2>
      </PanelHead>
      <ol data-testid="models-routing-preview" className="m-0 list-none p-1">
        {steps.map((step, index) => (
          <li key={`${step.label}-${step.id}`} className="app-list-row app-list-row--tall hover:bg-transparent">
            <span aria-hidden className="w-5 flex-none font-mono text-xs text-[var(--text-4)]">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span className="app-list-row-main">
              <span className={step.state === "empty" ? "app-list-row-title text-[var(--text-3)]" : "app-list-row-title"}>{step.name}</span>
              <span className="app-list-row-sub">
                {step.label}
                {step.provider ? ` · ${step.provider}` : ""}
              </span>
            </span>
            <span className="app-list-row-meta">
              <StatusIcon state={STATE_ICON[step.state]} className="size-3" />
              {STATE_LABEL[step.state]}
            </span>
          </li>
        ))}
      </ol>
      <p className="app-meta m-0 px-4 pt-1 pb-3">
        Requests that follow the primary start at step 01. A saved surface, conversation, channel, agent, or automation override can choose a different starting model. Unsaved chain edits show here immediately.
      </p>
    </Panel>
  );
}
