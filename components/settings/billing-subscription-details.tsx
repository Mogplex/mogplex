"use client";

import Link from "next/link";
import { Chip } from "@/components/kit/controls";
import { SettingsSection } from "@/components/kit/settings";
import { StatTile, StatTiles } from "@/components/kit/stat-tiles";
import { SettingsStatus } from "@/components/settings/settings-status";
import {
  formatDate,
  formatUsd,
} from "@/components/settings/capacity-billing-format";
import { Button } from "@/components/ui/button";
import type { CapacityBillingSummaryV2 } from "@/lib/billing/capacity-summary-types";

type BillingSubscriptionDetailsProps = {
  summary: CapacityBillingSummaryV2;
  pendingAction: string | null;
  onOpenPortal: (action: string) => void;
};

function formatMonthlyPlanCost(plan: CapacityBillingSummaryV2["plan"]): string {
  if (plan.recurringAmountCents === null) return "Custom";
  const monthlyCents =
    plan.interval === "year"
      ? plan.recurringAmountCents / 12
      : plan.recurringAmountCents;
  return `${formatUsd(monthlyCents)} / month`;
}

/** The plan heading, its status, and the four figures that describe it. */
export function BillingSubscriptionDetails({
  summary,
  pendingAction,
  onOpenPortal,
}: BillingSubscriptionDetailsProps) {
  const canManage = summary.account.canManageBilling;
  const parallelRunLimit = summary.concurrency.limit;
  const showParallelRunLimit =
    summary.plan.offerKind === "contract" ||
    (parallelRunLimit !== null && parallelRunLimit > 0);
  const grossHostedRemaining =
    summary.hostedUsage.includedRemainingCents +
    summary.hostedUsage.purchasedRemainingCents;

  return (
    <SettingsSection
      title={summary.plan.name}
      aside={
        <>
          <Chip>Current plan</Chip>
          {summary.account.status !== "active" ? (
            <Chip>
              <SettingsStatus tone="bad" />
              {summary.account.status.replaceAll("_", " ")}
            </Chip>
          ) : null}
        </>
      }
      description={summary.account.displayName}
      actions={
        canManage &&
        summary.account.hasBillingHistory &&
        summary.plan.offerKind !== "contract" ? (
          <Button
            size="sm"
            disabled={pendingAction !== null}
            onClick={() => onOpenPortal("portal")}
          >
            {pendingAction === "portal"
              ? "Opening…"
              : summary.account.hasSubscription
                ? "Manage plan"
                : "Manage billing"}
          </Button>
        ) : summary.plan.offerKind === "legacy" && canManage ? (
          <Button asChild variant="secondary" size="sm">
            <Link href="/pricing">Choose an Individual plan</Link>
          </Button>
        ) : undefined
      }
    >
      <StatTiles>
        <StatTile
          label="Monthly plan cost"
          value={formatMonthlyPlanCost(summary.plan)}
          meta={summary.plan.interval === "year" ? "Billed yearly" : undefined}
        />
        <StatTile
          label="Next due date"
          value={
            summary.plan.renewsAt
              ? formatDate(summary.plan.renewsAt)
              : summary.plan.offerKind === "contract"
                ? "Set by agreement"
                : "Not scheduled"
          }
        />
        {showParallelRunLimit ? (
          <StatTile
            label="Plan capacity"
            value={
              parallelRunLimit === null
                ? "Parallel agent runs set by agreement"
                : `${parallelRunLimit} parallel agent runs`
            }
            meta={
              summary.concurrency.included !== null &&
              summary.concurrency.addOn > 0
                ? `${summary.concurrency.included} with plan, ${summary.concurrency.addOn} add-on`
                : undefined
            }
          />
        ) : null}
        <StatTile
          label="Inference available"
          value={formatUsd(summary.hostedUsage.spendableCents)}
          meta={
            grossHostedRemaining !== summary.hostedUsage.spendableCents
              ? `${formatUsd(grossHostedRemaining)} total credit`
              : "Included and purchased credit"
          }
        />
      </StatTiles>
    </SettingsSection>
  );
}
