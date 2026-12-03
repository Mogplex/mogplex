import { redactSecretsInValue } from "@/lib/ai-telemetry"
import { flowEdgeKey, flowNodeDisplayLabel, type FlowGraphPatch } from "@/lib/flows/graph-patch"
import type { FlowGraph, FlowNode } from "@/lib/types"

function nodeSettings(node: FlowNode) {
  const { display: _display, ...data } = node.data as Record<string, unknown>
  return { type: node.type, ...data }
}

function SettingsDiff({ before, after }: { before?: FlowNode; after?: FlowNode }) {
  const oldValues: Record<string, unknown> = before ? nodeSettings(before) : {}
  const newValues: Record<string, unknown> = after ? nodeSettings(after) : {}
  const changes = [...new Set([...Object.keys(oldValues), ...Object.keys(newValues)])].filter(
    key => JSON.stringify(oldValues[key]) !== JSON.stringify(newValues[key]),
  )
  const safeOld = redactSecretsInValue(oldValues) as Record<string, unknown>
  const safeNew = redactSecretsInValue(newValues) as Record<string, unknown>
  return (
    <dl className="ml-4 space-y-1 break-words font-mono text-[11px]">
      {changes.map(key => (
        <div key={key}>
          <dt className="text-muted-foreground">{key}</dt>
          {key in oldValues && <dd className="whitespace-pre-wrap text-accent-red">− {JSON.stringify(safeOld[key])}</dd>}
          {key in newValues && <dd className="whitespace-pre-wrap text-accent-green">+ {JSON.stringify(safeNew[key])}</dd>}
        </div>
      ))}
    </dl>
  )
}

export function FlowAssistantDiff({ patch, base, next, label = "Proposed changes" }: { label?: string; patch: FlowGraphPatch; base: FlowGraph; next: FlowGraph }) {
  const nodes = [
    ...patch.added.map(after => ({ verb: "Add", node: after, before: undefined, after })),
    ...patch.changed.map(({ before, after }) => ({ verb: "Change", node: before, before, after })),
    ...patch.removed.map(before => ({ verb: "Remove", node: before, before, after: undefined })),
  ]
  const connections = [
    { verb: "Disconnect", edges: patch.removedEdges, graph: base },
    { verb: "Connect", edges: patch.addedEdges, graph: next },
  ]
  return (
    <ul aria-label={label} className="max-h-36 space-y-1 overflow-y-auto overscroll-contain rounded-md border border-border px-2.5 py-2 text-xs">
      {nodes.map(({ verb, node, before, after }) => (
        <li key={node.id}>
          <details open={verb === "Change"}>
            <summary className="cursor-pointer">{verb} {flowNodeDisplayLabel(node)}</summary>
            <SettingsDiff before={before} after={after} />
          </details>
        </li>
      ))}
      {connections.map(({ verb, edges, graph }) => {
        const labels = new Map(graph.nodes.map(node => [node.id, flowNodeDisplayLabel(node)]))
        return edges.map(edge => (
          <li key={verb + flowEdgeKey(edge)}>
            {verb} {labels.get(edge.source) ?? edge.source}{edge.sourceHandle && ` (${edge.sourceHandle})`} → {labels.get(edge.target) ?? edge.target}{edge.targetHandle && ` (${edge.targetHandle})`}
          </li>
        ))
      })}
    </ul>
  )
}
