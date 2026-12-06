"use client"

import type { FlowAgentNodeRole } from "@/lib/types"
import { FLOW_AGENT_ROLE_OPTIONS } from "./constants"

/**
 * The agent's role as the board draws it: Review, Fix, Respond and Task as
 * one 4-way segmented control across the inspector, with the selected role's
 * description as the field's help line.
 */
export function RoleSegments({
  value,
  onChange,
}: {
  value: FlowAgentNodeRole
  onChange: (role: FlowAgentNodeRole) => void
}) {
  return (
    <div role="radiogroup" aria-label="Role" className="app-segmented flows-role-segments">
      {FLOW_AGENT_ROLE_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          aria-pressed={option.value === value}
          data-testid={`flow-agent-role-${option.value}`}
          onClick={() => { if (option.value !== value) onChange(option.value) }}
          className="app-seg"
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
