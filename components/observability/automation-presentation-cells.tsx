"use client"

import {
  type AutomationCostSource,
  getAutomationCostPrimaryLabel,
  getAutomationCostSecondaryLabel,
  getAutomationCostState,
} from "@/lib/observability/automation-run-presentation"

export function AutomationInlineCostSummary({
  status,
  costUsd,
  costSource,
}: {
  status: string
  costUsd: number | null | undefined
  costSource?: AutomationCostSource
}) {
  const costState = getAutomationCostState({ status, costUsd, costSource })
  const secondaryLabel = getAutomationCostSecondaryLabel(costState)
  const primaryLabel = getAutomationCostPrimaryLabel({ costState, costUsd })

  return (
    <>
      <span>{primaryLabel}</span>
      {secondaryLabel && <span>{secondaryLabel}</span>}
    </>
  )
}
