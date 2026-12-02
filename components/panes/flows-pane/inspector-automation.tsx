"use client"

import type { FlowDraftSnapshot } from "@/lib/flows/editor"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { InspectorField } from "./inspector-shared"

export interface FlowAutomationInspectorProps {
  draft: FlowDraftSnapshot
  updateDraft: (
    updater: (current: FlowDraftSnapshot) => FlowDraftSnapshot,
    options?: { recordHistory?: boolean; mergeKey?: string | null }
  ) => void
  onFlowNameChange: (name: string) => void
  triggerLabel: string
  triggerProvider: string
  onConfigureTrigger: () => void
  onOpenAssistant: () => void
}

/** What the inspector shows with nothing selected: the automation itself. */
export function FlowAutomationInspector({
  draft,
  updateDraft,
  onFlowNameChange,
  triggerLabel,
  triggerProvider,
  onConfigureTrigger,
  onOpenAssistant,
}: FlowAutomationInspectorProps) {
  return (
    <div data-testid="flows-inspector-automation" className="space-y-4">
      <InspectorField label="Name" htmlFor="flow-inspector-name">
        <Input
          id="flow-inspector-name"
          value={draft.name}
          onChange={(event) => onFlowNameChange(event.target.value)}
        />
      </InspectorField>
      <InspectorField label="Trigger">
        <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-secondary px-3 py-2">
          <div className="min-w-0">
            <div className="truncate text-sm text-foreground">{triggerLabel}</div>
            <div className="text-xs text-muted-foreground">{triggerProvider}</div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onConfigureTrigger}>
            Configure
          </Button>
        </div>
      </InspectorField>
      <InspectorField label="Description" htmlFor="flow-description">
        <Textarea
          id="flow-description"
          value={draft.description}
          onChange={(event) => updateDraft((current) => ({ ...current, description: event.target.value }), { mergeKey: "flow-description" })}
          rows={3}
          placeholder="Describe what this flow should accomplish."
        />
      </InspectorField>
      <InspectorField label="Notes" htmlFor="flow-notes">
        <Textarea
          id="flow-notes"
          value={draft.notes}
          onChange={(event) => updateDraft((current) => ({ ...current, notes: event.target.value }), { mergeKey: "flow-notes" })}
          rows={5}
          placeholder="Capture intent, guardrails, and context for this flow."
        />
      </InspectorField>
      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-md border border-border px-3 py-2">
          <dt className="text-muted-foreground">Nodes</dt>
          <dd className="mt-0.5 text-sm font-medium text-foreground">{draft.nodes.length}</dd>
        </div>
        <div className="rounded-md border border-border px-3 py-2">
          <dt className="text-muted-foreground">Connections</dt>
          <dd className="mt-0.5 text-sm font-medium text-foreground">{draft.edges.length}</dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">
        Select a node on the canvas to edit it. Tab adds a node after the selection.
      </p>
      <Button type="button" variant="outline" size="sm" onClick={onOpenAssistant} className="w-full">
        Open assistant
      </Button>
    </div>
  )
}
