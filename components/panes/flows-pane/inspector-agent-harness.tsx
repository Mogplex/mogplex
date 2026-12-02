"use client"

import { LightBulb, WarningTriangle } from "iconoir-react"
import { flowAgentHarnessLabel } from "@/lib/flows/graph"
import { buildAgentModelOptions } from "@/lib/agents/model-options"
import type { FlowCanvasNode } from "@/lib/flows/editor"
import type { FlowAgentHarness, FlowNode } from "@/lib/types"
import {
  DEFAULT_AGENT_TIMEOUT_LABEL,
  FLOW_AGENT_ROLE_OPTIONS,
  FLOW_AGENT_HARNESS_OPTIONS,
} from "./constants"
import type { AutomationHarnessesResponse } from "./types"
import {
  InspectorField,
  InspectorCallout,
  InspectorSummaryItem,
  WorkflowSelect,
} from "./inspector-shared"
import { WorkflowModelSelect } from "./workflow-model-select"

type AgentNodeData = Extract<FlowNode, { type: "agent" }>["data"]

type UpdateNodeData = (
  nodeId: string,
  updater: (data: Record<string, unknown>) => Record<string, unknown>,
  options?: { mergeKey?: string | null },
) => void

export interface MogplexModelSectionProps {
  node: FlowCanvasNode & { data: AgentNodeData }
  updateNodeData: UpdateNodeData
  selectedAgentOverrideUsesUnavailableModel: boolean
  selectedAgentModelSelectValue: string
  availableModelOptions: Array<{ id: string; label: string }>
  quickReplaceFlowModelId: string
  quickReplaceFlowModelName: string
  canQuickReplaceFlowModel: boolean
}

/** The Model field for a Mogplex agent, with the unavailable-model repair. */
export function MogplexModelSection({
  node,
  updateNodeData,
  selectedAgentOverrideUsesUnavailableModel,
  selectedAgentModelSelectValue,
  availableModelOptions,
  quickReplaceFlowModelId,
  quickReplaceFlowModelName,
  canQuickReplaceFlowModel,
}: MogplexModelSectionProps) {
  return (
    <>
      {selectedAgentOverrideUsesUnavailableModel && (
        <InspectorCallout
          variant="warn"
          icon={<WarningTriangle />}
          testId="flows-legacy-model-warning"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-amber-500/40 dark:border-amber-300/40 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-amber-700 dark:text-amber-200">
              Model unavailable
            </span>
            <span>This node override is not enabled for this account.</span>
          </div>
          <div className="mt-2 font-mono text-[11px] break-all text-amber-800 dark:text-amber-100/90">{node.data.modelOverride}</div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-testid="flows-legacy-model-replace"
              onClick={() => {
                if (!quickReplaceFlowModelId) return
                updateNodeData(node.id, (data) => ({
                  ...data,
                  modelOverride: quickReplaceFlowModelId,
                }), { mergeKey: `agent-model-replace-${node.id}` })
              }}
              disabled={!canQuickReplaceFlowModel}
              className="rounded border border-amber-500/30 bg-amber-500/10 dark:border-amber-200/30 dark:bg-amber-100/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-100 disabled:opacity-50"
            >
              Replace override with {quickReplaceFlowModelName || "enabled model"}
            </button>
            <span className="text-[11px] text-amber-800 dark:text-amber-100/80">Or choose another enabled model from the selector.</span>
          </div>
        </InspectorCallout>
      )}
      <InspectorField label="Model">
        <WorkflowModelSelect
          ariaLabel="Model"
          value={selectedAgentModelSelectValue}
          onValueChange={(value) => updateNodeData(node.id, (data) => ({
            ...data,
            modelOverride: value || null,
          }), { mergeKey: `agent-model-${node.id}` })}
          options={[
            { value: "", label: "Default from settings" },
            ...availableModelOptions.map((model) => ({
              value: model.id,
              label: model.label,
            })),
          ]}
        />
      </InspectorField>
    </>
  )
}

export interface MogplexFallbackSectionProps {
  node: FlowCanvasNode & { data: AgentNodeData }
  updateNodeData: UpdateNodeData
  availableModelOptions: Array<{ id: string; label: string }>
}

/** Fallback model for a Mogplex agent, with what the per-step model means. */
export function MogplexFallbackSection({
  node,
  updateNodeData,
  availableModelOptions,
}: MogplexFallbackSectionProps) {
  const fallbackModelOptions = [
    ...buildAgentModelOptions([], node.data.fallbackModelOverride)
      .filter((option) => !availableModelOptions.some((model) => model.id === option.id)),
    ...availableModelOptions,
  ]
  return (
    <>
      <InspectorField label="Fallback model">
        <WorkflowModelSelect
          ariaLabel="Fallback model"
          value={node.data.fallbackModelOverride ?? ""}
          onValueChange={(value) => updateNodeData(node.id, (data) => ({
            ...data,
            fallbackModelOverride: value || null,
          }), { mergeKey: `agent-fallback-model-${node.id}` })}
          options={[
            { value: "", label: "Default fallback pool" },
            ...fallbackModelOptions.map((model) => ({
              value: model.id,
              label: model.label,
            })),
          ]}
        />
      </InspectorField>
      <InspectorCallout variant="info" icon={<LightBulb />}>
        If the primary model hits upstream issues during a run, the fallback model takes over. Leave unset to use the shared fallback pool.
      </InspectorCallout>
      <InspectorCallout variant="info" icon={<LightBulb />}>
        The model is set per step, here. Agents supply the prompt and role; each automation chooses what it runs on.
      </InspectorCallout>
    </>
  )
}

export interface HarnessSectionProps {
  node: FlowCanvasNode & { data: AgentNodeData }
  updateNodeData: UpdateNodeData
  selectedAgentHarness: FlowAgentHarness
  harnessesResponse: AutomationHarnessesResponse | undefined
}

/**
 * Harness picker. Harnesses that need a provider key the account lacks are
 * listed but disabled.
 */
export function HarnessSection({
  node,
  updateNodeData,
  selectedAgentHarness,
  harnessesResponse,
}: HarnessSectionProps) {
  return (
    <InspectorField label="Harness" className="min-w-0 flex-1">
      <WorkflowSelect
        ariaLabel="Harness"
        value={selectedAgentHarness}
        onValueChange={(value) => {
          const harness = (value || "mogplex") as FlowAgentHarness
          updateNodeData(node.id, (data) => ({
            ...data,
            harness,
            ...(harness === "mogplex"
              ? {}
              : {
                  agentId: null,
                  autofix: false,
                  autofixSandbox: false,
                  autoRevert: false,
                  requireApproval: false,
                }),
          }), { mergeKey: `agent-harness-${node.id}` })
        }}
        options={FLOW_AGENT_HARNESS_OPTIONS.map((option) => ({
          value: option.value,
          label: option.label,
          disabled: option.value !== "mogplex" && harnessesResponse?.harnesses[option.value]?.available !== true,
        }))}
      />
    </InspectorField>
  )
}

export interface EffectiveConfigSectionProps {
  node: FlowCanvasNode & { data: AgentNodeData }
  selectedAgentHarness: FlowAgentHarness
  selectedAgentEffectiveModel: string
  selectedAgentRoleOption: (typeof FLOW_AGENT_ROLE_OPTIONS)[number]
  selectedAgentEffectivePrompt: string | null
}

export function EffectiveConfigSection({
  node,
  selectedAgentHarness,
  selectedAgentEffectiveModel,
  selectedAgentRoleOption,
  selectedAgentEffectivePrompt,
}: EffectiveConfigSectionProps) {
  return (
    <div className="rounded-lg border border-border/80 bg-card/60 p-4">
      <div className="ui-kicker">Effective config</div>
      <div className="mt-3 space-y-3">
        <InspectorSummaryItem label="Harness">
          {flowAgentHarnessLabel(selectedAgentHarness)}
        </InspectorSummaryItem>
        <div className="grid gap-3 @xs:grid-cols-2">
          <InspectorSummaryItem label={selectedAgentHarness === "mogplex" ? "Model" : "Runtime"}>
            {selectedAgentEffectiveModel}
          </InspectorSummaryItem>
          <InspectorSummaryItem label="Task">
            {selectedAgentRoleOption.label}
          </InspectorSummaryItem>
        </div>
        {selectedAgentHarness === "mogplex" && (
          <div className="grid gap-3 @xs:grid-cols-2">
            <InspectorSummaryItem label="Timeout">
              {typeof node.data.timeoutMsOverride === "number"
                ? `${Math.round(node.data.timeoutMsOverride / 1000)}s`
                : DEFAULT_AGENT_TIMEOUT_LABEL}
            </InspectorSummaryItem>
          </div>
        )}
        <InspectorSummaryItem label="Prompt mode">
          {selectedAgentEffectivePrompt ? "Node override or base prompt configured" : "No prompt configured"}
        </InspectorSummaryItem>
      </div>
    </div>
  )
}
