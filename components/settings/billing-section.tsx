"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { Plus } from "iconoir-react";
import {
  fetchWithActiveTeam,
  getActiveTeamRequestHeaders,
  useActiveTeamId,
} from "@/components/active-scope-provider";
import { PageHead } from "@/components/kit/page-head";
import {
  SettingsCard,
  SettingsGroupLabel,
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import { CapacityAddOnDialog } from "@/components/settings/capacity-add-on-dialog";
import { BillingPaymentDetails } from "@/components/settings/billing-payment-details";
import {
  BillingPlanAction,
  BillingSubscriptionDetails,
} from "@/components/settings/billing-subscription-details";
import { formatUsd } from "@/components/settings/capacity-billing-format";
import { useCapacityBillingEvents } from "@/components/settings/use-capacity-billing-events";
import { SkeletonList } from "@/components/skeleton-list";
import { Button } from "@/components/ui/button";
import {
  CAPACITY_ADD_ONS,
  CAPACITY_HOSTED_USAGE_PRESETS,
  type CapacityAddOn,
} from "@/lib/billing/capacity-catalog";
import type { CapacityBillingSummaryV2 } from "@/lib/billing/capacity-summary-types";
import { findTopupPresetByAmount } from "@/lib/billing/catalog";
import { BillingUsage } from "./billing-usage";
import { JumpToFieldButton } from "./jump-to-field-button";

type BillingLoadResult =
  | { enabled: false }
  | { enabled: true; summary: CapacityBillingSummaryV2 };

type PurchaseSurface = "inference" | "capacity";

const ADD_CREDIT_SECTION_ID = "billing-add-credit";

/** The phone chrome's action: Add credit jumps to the credit amounts. */
const ADD_CREDIT_PHONE_ACTION = (
  <JumpToFieldButton targetId={ADD_CREDIT_SECTION_ID}>
    <Plus aria-hidden="true" />
    Add credit
  </JumpToFieldButton>
);

const PAGE_DESCRIPTION = "Manage your Mogplex plan, capacity, and inference.";

const CAPACITY_ADD_ON_GROUPS = [
  {
    id: "concurrency",
    label: "Parallel agent runs",
    items: CAPACITY_ADD_ONS.filter((addOn) => addOn.kind === "concurrency"),
  },
  {
    id: "storage",
    label: "Storage",
    items: CAPACITY_ADD_ONS.filter((addOn) => addOn.kind === "retained_data"),
  },
] as const;

function formatCreditAmount(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

function purchaseUnavailableMessage(
  summary: CapacityBillingSummaryV2,
  surface: PurchaseSurface
): string | null {
  const subject = surface === "inference" ? "Inference" : "Capacity";
  if (!summary.account.canManageBilling) {
    return surface === "inference"
      ? "Ask a company owner or admin to add inference credit."
      : "Ask a company owner or admin to change billing.";
  }
  if (surface === "inference" && summary.hostedUsage.purchasesFrozen) {
    return "Mogplex paused inference purchases for this account. Contact support for help.";
  }
  if (
    summary.plan.offerKind === "legacy" &&
    surface === "inference" &&
    summary.account.hasSubscription
  ) {
    return summary.account.status === "active"
      ? null
      : `Resolve the billing account status before changing ${surface}.`;
  }
  if (!summary.billingOperationsEnabled) {
    return `${subject} purchases are unavailable on this deployment. Ask the deployment administrator to configure billing.`;
  }
  if (summary.plan.offerKind !== "individual") {
    return `${subject} for this account is managed through its company agreement.`;
  }
  if (summary.account.status === "past_due") {
    return `Resolve the past-due balance before changing ${surface}.`;
  }
  if (summary.account.status !== "active") {
    return "Mogplex paused capacity changes for this account. Contact support for help.";
  }
  return null;
}

async function loadBillingSummary([url, activeTeamId]: [
  string,
  string | null,
]): Promise<BillingLoadResult> {
  const response = await fetch(url, {
    headers: getActiveTeamRequestHeaders(undefined, activeTeamId),
  });
  if (response.status === 503) return { enabled: false };
  if (!response.ok) throw new Error("Failed to load billing summary");
  return {
    enabled: true,
    summary: (await response.json()) as CapacityBillingSummaryV2,
  };
}

/**
 * Billing is one page: the plan and its figures, inference credit, capacity
 * add-ons, recent usage and the payment details, in that order.
 */
export function BillingSection() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeTeamId = useActiveTeamId();
  const { data, error, isLoading, mutate } = useSWR<BillingLoadResult>(
    ["/api/billing/capacity", activeTeamId],
    loadBillingSummary
  );
  const [selectedAddOn, setSelectedAddOn] = useState<CapacityAddOn | null>(
    null
  );
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const hostedUsageAttempts = useRef(new Map<string, string>());
  const checkoutResult = searchParams.get("billing");
  const returnPath = pathname;
  const summary = data?.enabled ? data.summary : undefined;
  const refresh = useCallback(() => mutate(), [mutate]);

  useCapacityBillingEvents({
    activeTeamId,
    eventSequence: summary?.account.eventSequence,
    refresh,
  });

  useEffect(() => {
    if (
      checkoutResult === "hosted-usage-submitted" ||
      checkoutResult === "plan-submitted" ||
      checkoutResult === "topup"
    ) {
      hostedUsageAttempts.current.clear();
      void mutate();
    }
  }, [checkoutResult, mutate]);

  function attemptIdFor(lookupKey: string): string {
    const prior = hostedUsageAttempts.current.get(lookupKey);
    if (prior) return prior;
    const created = crypto.randomUUID();
    hostedUsageAttempts.current.set(lookupKey, created);
    return created;
  }

  async function redirectTo(
    action: string,
    url: string,
    body: Record<string, unknown>
  ) {
    setPendingAction(action);
    setActionError(null);
    try {
      const response = await fetchWithActiveTeam(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, returnPath }),
      });
      const payload = (await response.json()) as {
        url?: string;
        error?: string;
      };
      if (!response.ok || !payload.url) {
        throw new Error(payload.error ?? "Request failed");
      }
      window.location.assign(payload.url);
    } catch (redirectError) {
      setActionError(
        redirectError instanceof Error
          ? redirectError.message
          : "Request failed"
      );
      setPendingAction(null);
    }
  }

  const renderHead = (actions?: ReactNode, phoneAction?: ReactNode) => (
    <PageHead
      title="Billing"
      description={PAGE_DESCRIPTION}
      actions={actions}
      phoneAction={phoneAction}
    />
  );
  const head = renderHead();
  if (isLoading) {
    return (
      <>
        {head}
        <SkeletonList label="Loading billing" rows={4} rowClassName="h-11 rounded-lg" className="mt-7" />
      </>
    );
  }
  if (error) {
    return (
      <>
        {head}
        <SettingsNote tone="bad" role="alert" lead={<SettingsStatus tone="bad" />} className="mt-7">
          Billing summary is unavailable right now.
        </SettingsNote>
      </>
    );
  }
  if (!data?.enabled || !summary) {
    return (
      <>
        {head}
        <SettingsNote lead={<SettingsStatus tone="neutral" />} className="mt-7">
          Billing is not enabled on this deployment.
        </SettingsNote>
      </>
    );
  }

  const inferenceUnavailable = purchaseUnavailableMessage(summary, "inference");
  const capacityUnavailable = purchaseUnavailableMessage(summary, "capacity");
  const canBuyInference = inferenceUnavailable === null;
  const canChangeCapacity = capacityUnavailable === null;
  const activeConcurrencyLookupKeys = new Set(
    summary.addOns
      .filter((item) => item.kind === "concurrency")
      .map((item) => item.lookupKey)
  );
  const visibleCapacityGroups = CAPACITY_ADD_ON_GROUPS.map((group) => ({
    ...group,
    items:
      group.id === "concurrency" && !summary.concurrencyPurchasesEnabled
        ? group.items.filter((item) =>
            activeConcurrencyLookupKeys.has(item.lookupKey)
          )
        : group.items,
  })).filter((group) => group.items.length > 0);
  const hasGrandfatheredConcurrency =
    !summary.concurrencyPurchasesEnabled &&
    activeConcurrencyLookupKeys.size > 0;
  const selectedQuantity = selectedAddOn
    ? (summary.addOns.find((item) => item.lookupKey === selectedAddOn.lookupKey)
        ?.quantity ?? 0)
    : 0;
  const submitted =
    checkoutResult === "hosted-usage-submitted" ||
    checkoutResult === "plan-submitted" ||
    checkoutResult === "topup";
  const submittedMessage =
    checkoutResult === "plan-submitted"
      ? "Payment submitted. Capacity updates after Stripe confirms the event."
      : "Payment submitted. Stripe will add the full credit amount.";
  const legacyInference = summary.plan.offerKind === "legacy";
  const showCapacityAddOns = summary.plan.offerKind === "individual";

  const openPortal = (action: string) =>
    redirectTo(action, "/api/stripe/portal", {});

  return (
    <>
      {renderHead(
        <BillingPlanAction
          onOpenPortal={openPortal}
          pendingAction={pendingAction}
          summary={summary}
        />,
        canBuyInference ? ADD_CREDIT_PHONE_ACTION : undefined
      )}
      {submitted ? (
        <SettingsNote role="status" lead={<SettingsStatus tone="ok" />} className="mt-4">
          {submittedMessage}
        </SettingsNote>
      ) : null}
      {actionError ? (
        <SettingsNote role="alert" tone="bad" lead={<SettingsStatus tone="bad" />} className="mt-4">
          {actionError}
        </SettingsNote>
      ) : null}

      <BillingSubscriptionDetails
        onOpenPortal={openPortal}
        pendingAction={pendingAction}
        summary={summary}
      />

      <SettingsSection
        id={ADD_CREDIT_SECTION_ID}
        title="Add inference credit"
        description="Pay $1. Get $1 of inference credit. Purchased credit never expires."
        meta={`${formatUsd(summary.hostedUsage.spendableCents)} available`}
      >
        {canBuyInference ? (
          <div
            aria-label="Choose credit amount"
            className="app-set-presets"
            role="group"
          >
            {CAPACITY_HOSTED_USAGE_PRESETS.map((preset) => {
              const amount = formatCreditAmount(preset.creditCents);
              const legacyPreset = findTopupPresetByAmount(preset.creditCents);
              return (
                <button
                  type="button"
                  aria-label={`Pay ${amount}, get ${amount} credit`}
                  className="app-set-preset"
                  disabled={pendingAction !== null}
                  key={preset.lookupKey}
                  onClick={() =>
                    redirectTo(
                      preset.lookupKey,
                      legacyInference
                        ? "/api/stripe/checkout"
                        : "/api/billing/hosted-usage/checkout",
                      legacyInference
                        ? {
                            kind: "topup",
                            ...(legacyPreset
                              ? { preset: legacyPreset.lookupKey }
                              : { amountCents: preset.creditCents }),
                            attemptId: attemptIdFor(preset.lookupKey),
                          }
                        : {
                            preset: preset.lookupKey,
                            attemptId: attemptIdFor(preset.lookupKey),
                          }
                    )
                  }
                >
                  <b>
                    {pendingAction === preset.lookupKey
                      ? "Opening…"
                      : `Pay ${amount}`}
                  </b>
                  <span aria-hidden="true">Get {amount} credit</span>
                </button>
              );
            })}
          </div>
        ) : (
          <SettingsNote lead={<SettingsStatus tone="neutral" />}>
            {inferenceUnavailable}
          </SettingsNote>
        )}
      </SettingsSection>

      {showCapacityAddOns ? (
        <SettingsSection
          title={
            summary.concurrencyPurchasesEnabled || hasGrandfatheredConcurrency
              ? "Capacity add-ons"
              : "Storage add-ons"
          }
          description={
            summary.concurrencyPurchasesEnabled
              ? "Add parallel agent runs or storage without changing your plan."
              : hasGrandfatheredConcurrency
                ? "Manage existing parallel agent runs or add retained storage."
                : "Add retained storage without changing your plan."
          }
        >
          {capacityUnavailable ? (
            <SettingsNote lead={<SettingsStatus tone="neutral" />}>
              {capacityUnavailable}
            </SettingsNote>
          ) : null}
          <SettingsCard>
            {visibleCapacityGroups.map((group) => (
              <div key={group.id} className="contents">
                <SettingsGroupLabel id={`capacity-group-${group.id}`}>
                  {group.label}
                </SettingsGroupLabel>
                {group.items.map((addOn) => {
                  const active = summary.addOns.find(
                    (item) => item.lookupKey === addOn.lookupKey
                  );
                  return (
                    <SettingsRow
                      key={addOn.lookupKey}
                      label={addOn.name}
                      description={`${formatUsd(addOn.amountCents)} per month, per quantity`}
                      meta={active ? `${active.quantity} active` : "Not added"}
                      end={
                        canChangeCapacity ? (
                          <Button
                            aria-label={`${active ? "Manage" : "Add"} ${addOn.name}`}
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedAddOn(addOn)}
                          >
                            {active ? "Manage" : "Add"}
                          </Button>
                        ) : undefined
                      }
                    />
                  );
                })}
              </div>
            ))}
          </SettingsCard>
        </SettingsSection>
      ) : null}

      <BillingUsage summary={summary} />

      <BillingPaymentDetails
        onOpenPortal={openPortal}
        pendingAction={pendingAction}
        summary={summary}
      />

      <CapacityAddOnDialog
        addOn={selectedAddOn}
        allowIncrease={
          selectedAddOn?.kind !== "concurrency" ||
          summary.concurrencyPurchasesEnabled
        }
        currentQuantity={selectedQuantity}
        onChanged={refresh}
        onOpenChange={(open) => {
          if (!open) setSelectedAddOn(null);
        }}
        open={selectedAddOn !== null}
      />
    </>
  );
}
