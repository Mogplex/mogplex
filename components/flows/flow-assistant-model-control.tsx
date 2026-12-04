"use client"

import { useMemo, useState } from "react"
import { NavArrowDown } from "iconoir-react"
import { ProviderIcon } from "@/components/provider-icon"
import { WorkflowModelSelect } from "@/components/panes/flows-pane/workflow-model-select"
import { Button } from "@/components/ui/button"
import { useModels } from "@/hooks/use-models"
import { buildAgentModelOptions } from "@/lib/agents/model-options"

/**
 * The model this conversation runs on and bills to the user. It starts on the
 * same default as the Control composer (the account's Control model, else the
 * account default, else the first usable model) until the user picks one.
 */
export function useFlowAssistantModel() {
  const { models, defaultModelId, isLoading, error, mutate } = useModels("control")
  const [picked, setPicked] = useState<string | null>(null)
  const modelIds = useMemo(() => new Set(models.map((model) => model.id)), [models])
  const fallbackId = defaultModelId && modelIds.has(defaultModelId) ? defaultModelId : (models[0]?.id ?? null)
  return {
    models,
    // A pick the user has since disabled is dropped, never sent.
    modelId: picked && modelIds.has(picked) ? picked : fallbackId,
    setModelId: setPicked,
    loading: isLoading,
    failed: Boolean(error) && models.length === 0,
    retry: () => void mutate().catch(() => undefined),
  }
}

type ModelControlProps = {
  models: ReturnType<typeof useFlowAssistantModel>["models"]
  modelId: string | null
  loading: boolean
  disabled: boolean
  onChange: (modelId: string) => void
}

export function FlowAssistantModelControl({ models, modelId, loading, disabled, onChange }: ModelControlProps) {
  const options = useMemo(
    () => buildAgentModelOptions(models).map((option) => ({ value: option.id, label: option.label })),
    [models],
  )
  const selected = models.find((model) => model.id === modelId)
  const label = loading ? "Loading models…" : (selected?.name ?? modelId ?? "No model available")

  return (
    <WorkflowModelSelect
      ariaLabel="Assistant model"
      value={modelId ?? ""}
      options={options}
      onValueChange={(value) => {
        if (value) onChange(value)
      }}
      trigger={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-testid="flow-assistant-model"
          data-value={modelId ?? ""}
          aria-label={`Assistant model: ${label}`}
          title="Model for this request, billed to your account"
          disabled={disabled || loading || options.length === 0}
          className="h-7 max-w-56 gap-1.5 px-2 text-[13px] font-normal text-muted-foreground hover:text-foreground"
        >
          {modelId ? <ProviderIcon provider={modelId.split("/")[0] ?? modelId} className="size-3.5 border-0" /> : null}
          <span className="truncate">{label}</span>
          <NavArrowDown aria-hidden className="size-3 shrink-0" />
        </Button>
      }
    />
  )
}
