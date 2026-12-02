"use client"

import {
  Bell,
  CheckCircle,
  Clock,
  Code,
  CodeBrackets,
  GitBranch,
  GitFork,
  GitMerge,
  Github,
  Link,
  Shuffle,
} from "iconoir-react"
import {
  conditionOperatorLabel,
  eventLabel,
  flowAgentRoleLabel,
  VALUE_LESS_CONDITION_OPERATORS,
} from "@/lib/flows/graph"
import type {
  FlowActionNodeData,
  FlowAgentHarness,
  FlowAgentNodeRole,
  FlowAwaitEventConfig,
  FlowConditionOperator,
  FlowConditionRule,
  FlowConditionRuleMode,
  FlowTransformOperation,
  TriggerEvent,
} from "@/lib/types"
import { CONDITION_OPERATOR_OPTIONS, FLOW_ACTION_OPTIONS } from "./constants"
import { ClassifyNodeCard } from "./node-classify"
import { readNodeDisplay } from "./node-display"
import { awaitEventDetail, actionDetail } from "./node-details"
import { FlowHarnessIcon, FlowNodeShell } from "./node-shells"

// Re-export from node-shells for backward compatibility
export {
  getRoleTheme,
  FlowHarnessIcon,
  FlowNodeShell,
  FlowLibraryNodeButton,
} from "./node-shells"

type CardProps<T> = { id: string; data: T; selected?: boolean }

const NEXT_PORT = [{ id: null, label: "next" }]

function triggerSource(event: TriggerEvent | undefined) {
  switch (event) {
    case "schedule":
      return { label: "Schedule", icon: <Clock /> }
    case "webhook":
      return { label: "Webhook", icon: <Link /> }
    case "slack_mention":
      return { label: "Slack", icon: <Bell /> }
    case "api":
      return { label: "API", icon: <Code /> }
    default:
      return { label: "GitHub", icon: <Github /> }
  }
}

export function StartNodeCard({
  id,
  data,
  selected = false,
}: CardProps<{
  label?: string
  event?: TriggerEvent
  scheduleCron?: string
  scheduleRunAt?: string
  slackChannelName?: string
}>) {
  const display = readNodeDisplay(data)
  const source = triggerSource(data.event)
  const contract = data.event === "schedule"
    ? data.scheduleRunAt ? `once · ${data.scheduleRunAt}` : data.scheduleCron || "no schedule set"
    : data.event === "slack_mention"
      ? data.slackChannelName ? `#${data.slackChannelName}` : "any channel"
      : data.event === "webhook"
        ? "signed POST"
        : display.scopeLabel ?? "All repositories"
  return (
    <FlowNodeShell
      nodeId={id}
      selected={selected}
      display={display}
      kicker={`Trigger · ${source.label}`}
      title={data.label || (data.event ? eventLabel(data.event) : "Trigger")}
      icon={source.icon}
      contract={contract}
      contractMono
      target={false}
      outputs={NEXT_PORT}
    />
  )
}

export function AgentNodeCard({
  id,
  data,
  selected = false,
}: CardProps<{
  label?: string
  harness?: FlowAgentHarness
  role?: FlowAgentNodeRole
}>) {
  const display = readNodeDisplay(data)
  const harness = data.harness ?? "mogplex"
  const contract = display.agentContract
  return (
    <FlowNodeShell
      nodeId={id}
      selected={selected}
      display={display}
      kicker={`Agent · ${flowAgentRoleLabel(data.role || "review")}`}
      title={data.label || "Agent node"}
      accentIcon
      icon={<FlowHarnessIcon harness={harness} data-testid={`flow-canvas-harness-icon-${harness}`} />}
      contract={contract ? (
        <span className="flows-node-contract-parts" data-testid={`flow-node-contract-${id}`}>
          <span>
            {contract.runtime}
            {contract.model ? <> · <b className="font-mono">{contract.model}</b></> : null}
          </span>
          {contract.skills !== null ? <span><b>{contract.skills}</b> skill{contract.skills === 1 ? "" : "s"}</span> : null}
          <span>{contract.writes.verb} → <b className="font-mono">{contract.writes.target}</b></span>
        </span>
      ) : null}
      outputs={[{ id: null, label: "done" }]}
      errorPort
    />
  )
}

export function ConditionNodeCard({
  id,
  data,
  selected = false,
}: CardProps<{
  label?: string
  mode?: FlowConditionRuleMode
  rules?: FlowConditionRule[]
}>) {
  const rules = Array.isArray(data.rules) ? data.rules : []
  const mode: FlowConditionRuleMode = data.mode === "any" ? "any" : "all"
  const firstRule = rules[0]
  const operator: FlowConditionOperator = firstRule && CONDITION_OPERATOR_OPTIONS.includes(firstRule.operator)
    ? firstRule.operator
    : "equals"
  const summary = firstRule
    ? [
        firstRule.field || "metadata.source_type",
        conditionOperatorLabel(operator),
        !VALUE_LESS_CONDITION_OPERATORS.has(operator) && firstRule.value ? firstRule.value : null,
      ].filter(Boolean).join(" ")
      + (rules.length > 1 ? ` ${mode === "any" ? "or" : "and"} ${rules.length - 1} more` : "")
    : "No rules configured"
  return (
    <FlowNodeShell
      nodeId={id}
      selected={selected}
      display={readNodeDisplay(data)}
      kicker="If"
      title={data.label || "Branch"}
      icon={<GitFork />}
      contract={summary}
      contractMono
      outputs={[{ id: "true", label: "then" }, { id: "false", label: "else" }]}
    />
  )
}

export function ParallelNodeCard({ id, data, selected = false }: CardProps<{ label?: string }>) {
  return (
    <FlowNodeShell
      nodeId={id}
      selected={selected}
      display={readNodeDisplay(data)}
      kicker="Parallel"
      title={data.label || "Split work"}
      icon={<GitBranch />}
      contract="Runs every branch at once"
      outputs={[{ id: null, label: "branches" }]}
    />
  )
}

export function JoinNodeCard({
  id,
  data,
  selected = false,
}: CardProps<{ label?: string; policy?: string; quorum?: number | null }>) {
  const policyLabel = data.policy === "wait_for_any"
    ? "Wait for any branch"
    : data.policy === "quorum"
      ? `Quorum (${data.quorum ?? "?"} of N)`
      : "Wait for all branches"
  return (
    <FlowNodeShell
      nodeId={id}
      selected={selected}
      display={readNodeDisplay(data)}
      kicker="Join"
      title={data.label || "Merge"}
      icon={<GitMerge />}
      contract={policyLabel}
      outputs={NEXT_PORT}
    />
  )
}

export function DelayNodeCard({
  id,
  data,
  selected = false,
}: CardProps<{ label?: string; duration?: number; unit?: string }>) {
  return (
    <FlowNodeShell
      nodeId={id}
      selected={selected}
      display={readNodeDisplay(data)}
      kicker="Wait"
      title={data.label || "Wait"}
      icon={<Clock />}
      contract={`${data.duration ?? 1} ${data.unit || "seconds"}`}
      outputs={NEXT_PORT}
      errorPort
    />
  )
}

export function AwaitEventNodeCard({
  id,
  data,
  selected = false,
}: CardProps<{
  label?: string
  config?: FlowAwaitEventConfig
  timeout?: { value?: number; unit?: string } | null
}>) {
  const timeout = data.timeout?.value ? ` · times out after ${data.timeout.value} ${data.timeout.unit ?? "hours"}` : ""
  return (
    <FlowNodeShell
      nodeId={id}
      selected={selected}
      display={readNodeDisplay(data)}
      kicker="Await event"
      title={data.label || "Await"}
      icon={<Bell />}
      contract={`${awaitEventDetail(data.config)}${timeout}`}
      outputs={NEXT_PORT}
      errorPort
    />
  )
}

function assignmentKeys(assignments: Array<{ key?: string }> | undefined, empty: string) {
  const keys = (assignments ?? [])
    .map((assignment) => assignment.key)
    .filter((key): key is string => typeof key === "string" && key.length > 0)
  if (keys.length === 0) return empty
  return keys.slice(0, 3).join(", ") + (keys.length > 3 ? ` +${keys.length - 3}` : "")
}

export function SetVariableNodeCard({
  id,
  data,
  selected = false,
}: CardProps<{ label?: string; assignments?: Array<{ key?: string; template?: string }> }>) {
  return (
    <FlowNodeShell
      nodeId={id}
      selected={selected}
      display={readNodeDisplay(data)}
      kicker="Set variable"
      title={data.label || "Set variable"}
      icon={<CodeBrackets />}
      contract={assignmentKeys(data.assignments, "No assignments")}
      contractMono
      outputs={NEXT_PORT}
      errorPort
    />
  )
}

export function TransformNodeCard({
  id,
  data,
  selected = false,
}: CardProps<{ label?: string; assignments?: Array<{ key?: string; operation?: FlowTransformOperation }> }>) {
  return (
    <FlowNodeShell
      nodeId={id}
      selected={selected}
      display={readNodeDisplay(data)}
      kicker="Transform"
      title={data.label || "Transform"}
      icon={<Shuffle />}
      contract={assignmentKeys(data.assignments, "No transformations")}
      contractMono
      outputs={NEXT_PORT}
      errorPort
    />
  )
}

export function ActionNodeCard({ id, data, selected = false }: CardProps<FlowActionNodeData>) {
  const presentation =
    FLOW_ACTION_OPTIONS.find((option) => option.value === data.operation) ??
    FLOW_ACTION_OPTIONS[0]
  const Icon = presentation.icon
  return (
    <FlowNodeShell
      nodeId={id}
      selected={selected}
      display={readNodeDisplay(data)}
      kicker={`${presentation.provider} · ${presentation.label}`}
      title={data.label}
      icon={<Icon />}
      contract={actionDetail(data)}
      outputs={NEXT_PORT}
      errorPort
    />
  )
}

export function EndNodeCard({ id, data, selected = false }: CardProps<{ label?: string }>) {
  return (
    <FlowNodeShell
      nodeId={id}
      selected={selected}
      display={readNodeDisplay(data)}
      kicker="End"
      title={data.label || "Done"}
      icon={<CheckCircle />}
      compact
      footer={false}
    />
  )
}

export const NODE_TYPES = {
  start: StartNodeCard,
  agent: AgentNodeCard,
  action: ActionNodeCard,
  condition: ConditionNodeCard,
  classify: ClassifyNodeCard,
  parallel: ParallelNodeCard,
  join: JoinNodeCard,
  delay: DelayNodeCard,
  await_event: AwaitEventNodeCard,
  set_variable: SetVariableNodeCard,
  transform: TransformNodeCard,
  end: EndNodeCard,
}
