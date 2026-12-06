"use client";

import Link from "next/link";
import { OpenNewWindow } from "iconoir-react";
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

type BillingPlanActionProps = {
  summary: CapacityBillingSummaryV2;
  pendingAction: string | null;
  onOpenPortal: (action: string) => void;
};

function monthlyPlanCents(plan: CapacityBillingSummaryV2["plan"]): number | null {
  if (plan.recurringAmountCents === null) return null;
  return plan.interval === "year"
    ? plan.recurringAmountCents / 12
    : plan.recurringAmountCents;
}

function formatCardBrand(brand: string): string {
  return brand.length === 0 ? "Card" : brand[0]!.toUpperCase() + brand.slice(1);
}

/** "Dana Okafor · billed monthly"; contracts carry no interval. */
function planSubtitle(summary: CapacityBillingSummaryV2): string {
  const { interval } = summary.plan;
  if (interval === "contract") return summary.account.displayName;
  return `${summary.account.displayName} · billed ${interval === "year" ? "yearly" : "monthly"}`;
}

/**
 * The plan's one action: the Stripe portal (secondary, opens Stripe), or
 * the pricing page for a legacy plan. The board puts it in the page head;
 * below 1024px the page head hides its actions, so the plan section shows
 * it instead.
 */
export function BillingPlanAction({
  summary,
  pendingAction,
  onOpenPortal,
}: BillingPlanActionProps) {
  const canManage = summary.account.canManageBilling;
  if (
    canManage &&
    summary.account.hasBillingHistory &&
    summary.plan.offerKind !== "contract"
  ) {
    return (
      <Button
        variant="secondary"
        size="sm"
        disabled={pendingAction !== null}
        onClick={() => onOpenPortal("portal")}
      >
        {pendingAction === "portal"
          ? "Opening…"
          : summary.account.hasSubscription
            ? "Manage plan"
            : "Manage billing"}
        <OpenNewWindow aria-hidden className="size-3.5" />
      </Button>
    );
  }
  if (summary.plan.offerKind === "legacy" && canManage) {
    return (
      <Button asChild variant="secondary" size="sm">
        <Link href="/pricing">Choose an Individual plan</Link>
      </Button>
    );
  }
  return null;
}

/** The plan heading, its status, and the four figures that describe it. */
export function BillingSubscriptionDetails(props: BillingPlanActionProps) {
  const { summary } = props;
  const parallelRunLimit = summary.concurrency.limit;
  const showParallelRunLimit =
    summary.plan.offerKind === "contract" ||
    (parallelRunLimit !== null && parallelRunLimit > 0);
  const monthlyCents = monthlyPlanCents(summary.plan);
  const paymentMethod = summary.billingDetails?.paymentMethod ?? null;
  const purchasedCents = summary.hostedUsage.purchasedRemainingCents;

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
      description={planSubtitle(summary)}
      actions={
        <span className="contents lg:hidden">
          <BillingPlanAction {...props} />
        </span>
      }
    >
      <StatTiles>
        <StatTile
          label="Monthly plan cost"
          value={monthlyCents === null ? "Custom" : formatUsd(monthlyCents)}
          meta={
            monthlyCents === null
              ? undefined
              : summary.plan.interval === "year"
                ? "per month, billed yearly"
                : "per month"
          }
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
          meta={
            paymentMethod
              ? `${formatCardBrand(paymentMethod.brand)} ending in ${paymentMethod.last4}`
              : undefined
          }
        />
        {showParallelRunLimit ? (
          <StatTile
            label="Plan capacity"
            value={
              parallelRunLimit === null
                ? "Set by agreement"
                : `${parallelRunLimit} ${parallelRunLimit === 1 ? "run" : "runs"}`
            }
            meta={
              summary.concurrency.included !== null &&
              summary.concurrency.addOn > 0
                ? `${summary.concurrency.included} with plan, ${summary.concurrency.addOn} add-on`
                : "parallel agent runs"
            }
          />
        ) : null}
        <StatTile
          label="Inference available"
          value={formatUsd(summary.hostedUsage.spendableCents)}
          meta={
            purchasedCents > 0
              ? `${formatUsd(purchasedCents)} purchased credit`
              : "Included credit"
          }
        />
      </StatTiles>
    </SettingsSection>
  );
}
