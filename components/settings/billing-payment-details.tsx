"use client";

import { Chip } from "@/components/kit/controls";
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import {
  formatCurrency,
  formatDate,
} from "@/components/settings/capacity-billing-format";
import { Button } from "@/components/ui/button";
import type { CapacityBillingSummaryV2 } from "@/lib/billing/capacity-summary-types";

type BillingPaymentDetailsProps = {
  summary: CapacityBillingSummaryV2;
  pendingAction: string | null;
  onOpenPortal: (action: string) => void;
};

const PROTECTED_MESSAGE =
  "Only company owners and admins can view billing details.";

function formatCardBrand(brand: string): string {
  return brand.length === 0 ? "Card" : brand[0]!.toUpperCase() + brand.slice(1);
}

/** The card on file and the latest invoices, with the Stripe portal links. */
export function BillingPaymentDetails({
  summary,
  pendingAction,
  onOpenPortal,
}: BillingPaymentDetailsProps) {
  const canManage = summary.account.canManageBilling;
  const billingDetails = summary.billingDetails;
  const paymentMethod = billingDetails?.paymentMethod ?? null;

  return (
    <>
      <SettingsSection title="Payment method">
        <SettingsCard>
          <SettingsRow
            stack
            lead={<SettingsStatus tone={paymentMethod ? "ok" : "empty"} />}
            label={
              paymentMethod
                ? `${formatCardBrand(paymentMethod.brand)} ending in ${paymentMethod.last4}`
                : !canManage
                  ? PROTECTED_MESSAGE
                  : summary.account.hasBillingHistory
                    ? "Card details are unavailable. Open Stripe to review them."
                    : "No payment method yet."
            }
            description={
              paymentMethod
                ? `Expires ${paymentMethod.expMonth}/${paymentMethod.expYear}`
                : undefined
            }
            end={
              canManage && summary.account.hasBillingHistory ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pendingAction !== null}
                  onClick={() => onOpenPortal("payment-method")}
                >
                  {pendingAction === "payment-method"
                    ? "Opening…"
                    : "Update payment method"}
                </Button>
              ) : undefined
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title="Invoices"
        actions={
          canManage && billingDetails?.hasMoreInvoices ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={pendingAction !== null}
              onClick={() => onOpenPortal("invoice-history")}
            >
              {pendingAction === "invoice-history"
                ? "Opening…"
                : "View all invoices"}
            </Button>
          ) : undefined
        }
      >
        <SettingsCard as="ul" aria-label="Invoices">
          {billingDetails?.invoices.length ? (
            billingDetails.invoices.map((invoice) => {
              const invoiceUrl =
                invoice.hostedInvoiceUrl || invoice.invoicePdfUrl;
              return (
                <SettingsRow
                  as="li"
                  key={invoice.id}
                  label={invoice.description}
                  description={`${formatDate(invoice.createdAt)}${invoice.status ? ` · ${invoice.status.replaceAll("_", " ")}` : ""}`}
                  meta={formatCurrency(invoice.amountCents, invoice.currency)}
                  end={
                    invoiceUrl ? (
                      <Button asChild variant="ghost" size="sm">
                        <a
                          aria-label={`Invoice ${invoice.number || invoice.id}`}
                          href={invoiceUrl}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          {invoice.number || "View invoice"}
                        </a>
                      </Button>
                    ) : (
                      <Chip>{invoice.status ? invoice.status.replaceAll("_", " ") : "Issued"}</Chip>
                    )
                  }
                />
              );
            })
          ) : (
            <SettingsRow
              as="li"
              label={
                <span className="font-normal text-[var(--text-3)]">
                  {canManage ? "No invoices yet." : PROTECTED_MESSAGE}
                </span>
              }
            />
          )}
        </SettingsCard>
        <p className="app-set-foot">
          Need help with billing? Email{" "}
          <a
            className="text-[var(--text-2)] underline underline-offset-2"
            href="mailto:support@mogplex.com"
          >
            support@mogplex.com
          </a>
          .
        </p>
      </SettingsSection>
    </>
  );
}
