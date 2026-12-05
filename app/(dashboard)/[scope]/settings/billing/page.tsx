import type { Metadata } from "next";
import { Page, PageHead } from "@/components/kit/page-head";
import { BillingSection } from "@/components/settings/billing-section";
import { getScopeContext } from "@/lib/scope-context";
import { isSelfHostedMode } from "@/lib/self-hosted";

export const metadata: Metadata = {
  title: "Billing | Mogplex",
  description: "Manage your Mogplex plan, capacity, and inference.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function BillingSettingsPage() {
  await getScopeContext();
  return (
    <Page narrow className="app-set-page">
      {isSelfHostedMode() ? (
        <>
          <PageHead title="Billing" description="Manage your Mogplex plan, capacity, and inference." />
          <p className="app-set-foot" data-testid="self-hosted-billing-notice">
            Billing is turned off on this self-hosted deployment. The deployment
            operator provides model and sandbox access.
          </p>
        </>
      ) : (
        <BillingSection />
      )}
    </Page>
  );
}
